import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/sequelize';
import { Op, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BaseService } from '@Base/base.service';
import { ApiError } from '@Common/exceptions/api-error';
import { PageableDto } from '@Common/dto/pageable.dto';
import { QueryOption } from '@Common/pipe/query-option.interface';
import { Item } from '../entities/item.entity';
import { ItemRepository, MySent, PendingCount } from '../repositories/item.repository';
import { CreateItemDto } from '../dto/create-item.dto';
import { UpdateItemDto } from '../dto/update-item.dto';
import { QueryItemDto } from '../dto/query-item.dto';
import { ErrorCode, ItemStatus } from '../common/constant';
import { ItemModel } from '../models/item.model';

export type ItemView = Item & { distanceKm?: number } & Partial<PendingCount> & Partial<MySent>;

// Nghiệp vụ bài đăng: tạo, xem, tìm kiếm, sửa, xóa
@Injectable()
export class ItemService extends BaseService<Item> {
  constructor(
    private readonly itemRepository: ItemRepository,
    @InjectConnection() private readonly sequelize: Sequelize,
  ) {
    super(itemRepository);
  }

  /** Tạo bài mới cùng ảnh trong một transaction */
  async createItem(ownerId: string, dto: CreateItemDto): Promise<ItemView> {
    const { photoUrls = [], ...fields } = dto;
    const id = await this.sequelize.transaction(async (t) => {
      const item = await ItemModel.create(
        { ...fields, ownerId, status: ItemStatus.AVAILABLE },
        { transaction: t },
      );
      await this.itemRepository.replacePhotos(item._id, photoUrls, t);
      return item._id;
    });
    return this.getDetail(id, ownerId);
  }

  /**
   * Trang chủ: bài AVAILABLE, tìm theo tên/địa điểm, lọc hình thức, sắp theo khoảng cách.
   * Có viewerId thì mỗi bài kèm myRequestId, myOfferId (yêu cầu/đề xuất mình đã gửi, null nếu chưa).
   */
  async listAvailable(query: QueryItemDto, viewerId?: string): Promise<PageableDto<ItemView>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;
    const where: any = { status: ItemStatus.AVAILABLE };
    if (query.type) where.type = query.type;
    const q = query.q?.trim();
    if (q) {
      where[Op.or] = [
        { title: { [Op.iLike]: `%${q}%` } },
        { addressText: { [Op.iLike]: `%${q}%` } },
      ];
    }
    const hasPos = query.lat !== undefined && query.lng !== undefined;
    const { rows, count } = await this.itemRepository.findPageIds({
      where,
      lat: hasPos ? query.lat : undefined,
      lng: hasPos ? query.lng : undefined,
      radiusKm: hasPos ? query.radiusKm : undefined,
      limit,
      offset,
    });
    const ids = rows.map((r) => r._id);
    const [items, mine] = await Promise.all([
      this.itemRepository.findFullByIds(ids),
      viewerId ? this.itemRepository.findMySent(ids, viewerId) : null,
    ]);
    const dist = new Map(rows.map((r) => [r._id, r.distanceKm]));
    const result: ItemView[] = items.map((it) => {
      const d = dist.get(it._id);
      const view: ItemView = mine ? { ...it, ...mine.get(it._id) } : { ...it };
      if (d !== undefined) view.distanceKm = Math.round(d * 10) / 10;
      return view;
    });
    return PageableDto.create({ page, limit, offset }, count, result);
  }

  /** Bài đăng của tôi (mọi trạng thái), kèm số yêu cầu/đề xuất đang chờ */
  async listMine(ownerId: string, query: QueryOption): Promise<PageableDto<ItemView>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;
    const { rows, count } = await this.itemRepository.findPageIds({
      where: { ownerId },
      limit,
      offset,
    });
    const ids = rows.map((r) => r._id);
    const [items, pending] = await Promise.all([
      this.itemRepository.findFullByIds(ids),
      this.itemRepository.countPending(ids),
    ]);
    const result = items.map((it) => ({ ...it, ...pending.get(it._id) }));
    return PageableDto.create({ page, limit, offset }, count, result);
  }

  /**
   * Chi tiết một bài (kèm ảnh, tên chủ bài). Chủ bài xem thì có thêm số yêu cầu/đề xuất đang chờ;
   * người khác xem thì có thêm myRequestId, myOfferId.
   */
  async getDetail(id: string, viewerId?: string): Promise<ItemView> {
    const [item] = await this.itemRepository.findFullByIds([id]);
    if (!item) throw ApiError.NotFound('Không tìm thấy bài đăng', ErrorCode.NOT_FOUND);
    if (viewerId && item.ownerId === viewerId) {
      const pending = await this.itemRepository.countPending([id]);
      return { ...item, ...pending.get(id) };
    }
    if (viewerId) {
      const mine = await this.itemRepository.findMySent([id], viewerId);
      return { ...item, ...mine.get(id) };
    }
    return item;
  }

  /** Lấy món theo _id cho các module khác dùng (ném NOT_FOUND nếu không có) */
  async getItemOrFail(id: string, t?: Transaction): Promise<Item> {
    const item = await ItemModel.findByPk(id, { transaction: t });
    if (!item) throw ApiError.NotFound('Không tìm thấy bài đăng', ErrorCode.NOT_FOUND);
    return item.toJSON() as Item;
  }

  /**
   * Kiểm tra quyền sửa/xóa trong transaction đã khóa dòng bài:
   * chỉ chủ bài, chỉ khi AVAILABLE và không có yêu cầu/đề xuất PENDING.
   */
  private async lockEditable(id: string, userId: string, t: Transaction): Promise<ItemModel> {
    const item = await this.itemRepository.lockById(id, t);
    if (!item) throw ApiError.NotFound('Không tìm thấy bài đăng', ErrorCode.NOT_FOUND);
    if (item.ownerId !== userId) {
      throw ApiError.Forbidden('Bạn không phải chủ bài đăng', ErrorCode.FORBIDDEN);
    }
    if (item.status !== ItemStatus.AVAILABLE) {
      throw ApiError.Conflict('Bài đăng không còn khả dụng', ErrorCode.INVALID_STATE);
    }
    const pending = (await this.itemRepository.countPending([id], t)).get(id);
    if (pending.pendingRequestCount > 0 || pending.pendingOfferCount > 0) {
      throw ApiError.Conflict(
        'Không thể sửa hoặc xóa khi đã có yêu cầu đang xử lý',
        ErrorCode.INVALID_STATE,
      );
    }
    return item;
  }

  /** Sửa bài; có photoUrls thì thay toàn bộ ảnh */
  async updateItem(id: string, userId: string, dto: UpdateItemDto): Promise<ItemView> {
    const { photoUrls, ...fields } = dto;
    await this.sequelize.transaction(async (t) => {
      const item = await this.lockEditable(id, userId, t);
      await item.update(fields, { transaction: t });
      if (photoUrls) await this.itemRepository.replacePhotos(id, photoUrls, t);
    });
    return this.getDetail(id, userId);
  }

  /** Xóa bài (xóa mềm, xem ItemModel) */
  async deleteItem(id: string, userId: string): Promise<{ _id: string }> {
    await this.sequelize.transaction(async (t) => {
      const item = await this.lockEditable(id, userId, t);
      await item.destroy({ transaction: t });
    });
    return { _id: id };
  }
}
