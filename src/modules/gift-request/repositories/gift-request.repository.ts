
  import { Injectable } from '@nestjs/common';
  import { Includeable, Op, Transaction, WhereOptions } from 'sequelize';
  import { BaseRepository } from '@Base/base.repository';
  import { PageableDto } from '@Common/dto/pageable.dto';
  import { QueryOption } from '@Common/pipe/query-option.interface';
  import { ItemModel } from '@/modules/item/models/item.model';
  import { ItemPhotoModel } from '@/modules/item/models/item-photo.model';
  import { UserModel } from '@/modules/user/models/user.model';
  import { GiftRequest } from '../entities/gift-request.entity';
  import { GiftRequestModel } from '../models/gift-request.model';
  import { RequestStatus } from '../common/constant';

  // Truy vấn bảng gift_request
  @Injectable()
  export class GiftRequestRepository extends BaseRepository<GiftRequest> {
    constructor() {
      super(GiftRequestModel);
    }

    /** Cấu hình JOIN dùng chung: món đồ (kèm ảnh và chủ bài) và người gửi yêu cầu */
    private buildDetailIncludes(): Includeable[] {
      return [
        {
          model: ItemModel,
          as: 'item',
          paranoid: false,
          include: [
            { model: ItemPhotoModel, attributes: ['_id', 'url', 'sortOrder'] },
            { model: UserModel, attributes: ['_id', 'fullname', 'avatar'] },
          ],
        },
        {
          model: UserModel,
          as: 'requester',
          attributes: ['_id', 'fullname', 'avatar'],
        },
      ];
    }

    /** Sắp xếp ảnh của món đồ theo thứ tự tăng dần */
    private sortPhotos(req: GiftRequest): GiftRequest {
      req.item?.photos?.sort((a, b) => a.sortOrder - b.sortOrder);
      return req;
    }

    /** Tìm yêu cầu theo cặp duy nhất (itemId, requesterId) */
    async findByItemAndRequester(
      itemId: string,
      requesterId: string,
      t?: Transaction,
    ): Promise<GiftRequest | null> {
      return this.getOne({ where: { itemId, requesterId }, transaction: t });
    }

    /** Khóa dòng yêu cầu (SELECT ... FOR UPDATE) để đổi trạng thái an toàn khi nhiều người thao tác cùng lúc */
    async lockById(id: string, t: Transaction): Promise<GiftRequestModel | null> {
      return GiftRequestModel.findOne({
        where: { _id: id },
        lock: t.LOCK.UPDATE,
        transaction: t,
      });
    }

    /** Lấy đầy đủ thông tin nhiều yêu cầu theo danh sách _id, giữ nguyên thứ tự truyền vào */
    async findFullByIds(ids: string[], t?: Transaction): Promise<GiftRequest[]> {
      if (!ids.length) return [];
      const rows = await this.getMany({
        where: { _id: { [Op.in]: ids } },
        include: this.buildDetailIncludes(),
        transaction: t,
      });
      const map = new Map(rows.map((r) => [r._id, this.sortPhotos(r)]));
      return ids.map((id) => map.get(id)).filter(Boolean);
    }

    /** Lấy chi tiết một yêu cầu kèm món đồ và người gửi */
    async findDetailById(id: string, t?: Transaction): Promise<GiftRequest | null> {
      const [req] = await this.findFullByIds([id], t);
      return req ?? null;
    }

    /** Phân trang danh sách yêu cầu kèm chi tiết (đếm _id trước để total không bị sai khi JOIN ảnh) */
    async findPageWithDetails(
      where: WhereOptions,
      query: QueryOption,
      defaultOrder: [string, 'ASC' | 'DESC'][] = [['createdAt', 'DESC']],
    ): Promise<PageableDto<GiftRequest>> {
      const page = query.page ?? 1;
      const limit = query.limit ?? 20;
      const offset = query.offset ?? (page - 1) * limit;
      const order = query.order?.length ? query.order : defaultOrder;

      const { rows, count } = await this.findAndCountAll({
        where,
        attributes: ['_id'],
        order,
        limit,
        offset,
      });
      const result = await this.findFullByIds(rows.map((r) => r._id));
      return PageableDto.create({ page, limit, offset }, count, result);
    }

    /** Tìm các yêu cầu khác của cùng món đang PENDING (để tự từ chối khi chấp nhận một người) */
    async findPendingByItem(
      itemId: string,
      excludeId: string,
      t: Transaction,
    ): Promise<GiftRequest[]> {
      return this.getMany({
        where: {
          itemId,
          _id: { [Op.ne]: excludeId },
          status: RequestStatus.PENDING,
        },
        transaction: t,
      });
    }

    /** Cập nhật trạng thái hàng loạt cho danh sách yêu cầu trong transaction */
    async updateStatusByIds(
      ids: string[],
      status: RequestStatus,
      t: Transaction,
    ): Promise<number> {
      if (!ids.length) return 0;
      return this.updateAtomic(
        { status },
        { where: { _id: { [Op.in]: ids } }, transaction: t },
      );
    }
  }
