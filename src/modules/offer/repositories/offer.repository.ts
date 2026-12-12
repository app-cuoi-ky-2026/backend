import { Injectable } from '@nestjs/common';
import { Includeable, Op, Transaction, WhereOptions } from 'sequelize';
import { BaseRepository } from '@Base/base.repository';
import { PageableDto } from '@Common/dto/pageable.dto';
import { QueryOption } from '@Common/pipe/query-option.interface';
import { ItemModel } from '@/modules/item/models/item.model';
import { ItemPhotoModel } from '@/modules/item/models/item-photo.model';
import { UserModel } from '@/modules/user/models/user.model';
import { Offer } from '../entities/offer.entity';
import { OfferModel } from '../models/offer.model';
import { OfferStatus } from '../common/constant';

// Truy vấn bảng offer (đề xuất trao đổi)
@Injectable()
export class OfferRepository extends BaseRepository<Offer> {
  constructor() {
    super(OfferModel);
  }

  /** Cấu hình JOIN dùng chung để lấy kèm món X (và chủ bài), món Y (kèm ảnh) và người đề xuất */
  private buildDetailIncludes(): Includeable[] {
    return [
      {
        model: ItemModel,
        as: 'itemX',
        paranoid: false,
        include: [
          { model: ItemPhotoModel, attributes: ['_id', 'url', 'sortOrder'] },
          { model: UserModel, attributes: ['_id', 'fullname', 'avatar'] },
        ],
      },
      {
        model: ItemModel,
        as: 'itemY',
        paranoid: false,
        include: [
          { model: ItemPhotoModel, attributes: ['_id', 'url', 'sortOrder'] },
        ],
      },
      {
        model: UserModel,
        as: 'offerer',
        attributes: ['_id', 'fullname', 'avatar'],
      },
    ];
  }

  /** Sắp xếp mảng ảnh của món X và món Y theo thứ tự sortOrder tăng dần */
  private sortOfferPhotos(offer: Offer): Offer {
    offer.itemX?.photos?.sort((a, b) => a.sortOrder - b.sortOrder);
    offer.itemY?.photos?.sort((a, b) => a.sortOrder - b.sortOrder);
    return offer;
  }

  /** Tìm đề xuất theo cặp duy nhất (itemXId, offererId) */
  async findByItemXAndOfferer(
    itemXId: string,
    offererId: string,
    t?: Transaction,
  ): Promise<Offer | null> {
    return this.getOne({
      where: { itemXId, offererId },
      transaction: t,
    });
  }

  /** Khóa dòng đề xuất (SELECT ... FOR UPDATE) để đổi trạng thái an toàn khi nhiều người thao tác cùng lúc */
  async lockById(id: string, t: Transaction): Promise<OfferModel | null> {
    return OfferModel.findOne({
      where: { _id: id },
      lock: t.LOCK.UPDATE,
      transaction: t,
    });
  }

  /** Lấy đầy đủ thông tin nhiều đề xuất theo danh sách _id, giữ nguyên thứ tự truyền vào */
  async findFullByIds(ids: string[], t?: Transaction): Promise<Offer[]> {
    if (!ids.length) return [];
    const rows = await this.getMany({
      where: { _id: { [Op.in]: ids } },
      include: this.buildDetailIncludes(),
      transaction: t,
    });
    const map = new Map(rows.map((r) => [r._id, this.sortOfferPhotos(r)]));
    return ids.map((id) => map.get(id)).filter(Boolean);
  }

  /** Lấy chi tiết một đề xuất kèm món X, món Y và người đề xuất */
  async findDetailById(id: string, t?: Transaction): Promise<Offer | null> {
    const [offer] = await this.findFullByIds([id], t);
    return offer ?? null;
  }

  /** Phân trang danh sách đề xuất kèm chi tiết (tách đếm _id trước để không bị sai total khi JOIN ảnh) */
  async findPageWithDetails(
    where: WhereOptions,
    query: QueryOption,
    defaultOrder: [string, 'ASC' | 'DESC'][] = [['createdAt', 'DESC']],
  ): Promise<PageableDto<Offer>> {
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

  /** Tìm các đề xuất khác đang PENDING có liên quan đến bất kỳ món nào trong itemIds */
  async findPendingByItems(
    itemIds: string[],
    excludeOfferId: string,
    t: Transaction,
  ): Promise<Offer[]> {
    return this.getMany({
      where: {
        _id: { [Op.ne]: excludeOfferId },
        status: OfferStatus.PENDING,
        [Op.or]: [
          { itemXId: { [Op.in]: itemIds } },
          { itemYId: { [Op.in]: itemIds } },
        ],
      },
      transaction: t,
    });
  }

  /** Cập nhật trạng thái hàng loạt cho danh sách đề xuất trong transaction */
  async updateStatusByIds(
    ids: string[],
    status: OfferStatus,
    t: Transaction,
  ): Promise<number> {
    if (!ids.length) return 0;
    return this.updateAtomic(
      { status },
      { where: { _id: { [Op.in]: ids } }, transaction: t },
    );
  }
}
