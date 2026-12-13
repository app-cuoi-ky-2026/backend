import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/sequelize';
import { Op, QueryTypes, Transaction, WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BaseRepository } from '@Base/base.repository';
import { UserModel } from '@/modules/user/models/user.model';
import { Item } from '../entities/item.entity';
import { ItemModel } from '../models/item.model';
import { ItemPhotoModel } from '../models/item-photo.model';

export interface PendingCount {
  pendingRequestCount: number;
  pendingOfferCount: number;
}

/** Yêu cầu/đề xuất mà người đang xem đã gửi cho bài (đang PENDING hoặc ACCEPTED), null nếu chưa gửi */
export interface MySent {
  myRequestId: string | null;
  myOfferId: string | null;
}

// Truy vấn bảng item và item_photo
@Injectable()
export class ItemRepository extends BaseRepository<Item> {
  constructor(@InjectConnection() private readonly sequelize: Sequelize) {
    super(ItemModel);
  }

  /** Công thức Haversine (km) giữa vị trí (lat, lng) và cột lat, lng của bài */
  distanceSql(lat: number, lng: number): string {
    const la = Number(lat);
    const ln = Number(lng);
    return `(6371 * 2 * ASIN(SQRT(
      POWER(SIN(RADIANS("ItemModel"."lat" - ${la}) / 2), 2) +
      COS(RADIANS(${la})) * COS(RADIANS("ItemModel"."lat")) *
      POWER(SIN(RADIANS("ItemModel"."lng" - ${ln}) / 2), 2)
    )))`;
  }

  /** Lấy một trang _id bài theo điều kiện, có thể kèm khoảng cách */
  async findPageIds(opts: {
    where: WhereOptions;
    lat?: number;
    lng?: number;
    radiusKm?: number;
    limit: number;
    offset: number;
  }): Promise<{ rows: { _id: string; distanceKm?: number }[]; count: number }> {
    const hasPos = opts.lat !== undefined && opts.lng !== undefined;
    const dist = hasPos ? this.distanceSql(opts.lat, opts.lng) : null;
    const where: any = { ...opts.where };
    if (dist && opts.radiusKm !== undefined) {
      where[Op.and] = [Sequelize.where(Sequelize.literal(dist), { [Op.lte]: opts.radiusKm })];
    }
    const { rows, count } = await ItemModel.findAndCountAll({
      where,
      attributes: ['_id', ...(dist ? [[Sequelize.literal(dist), 'distanceKm'] as any] : [])],
      order: dist
        ? [[Sequelize.literal('"distanceKm"'), 'ASC'], ['createdAt', 'DESC']]
        : [['createdAt', 'DESC']],
      limit: opts.limit,
      offset: opts.offset,
    });
    return {
      rows: rows.map((r) => {
        const j = r.toJSON() as any;
        return {
          _id: j._id,
          distanceKm: j.distanceKm !== undefined ? Number(j.distanceKm) : undefined,
        };
      }),
      count,
    };
  }

  /** Lấy đầy đủ bài (kèm ảnh và tên chủ bài) theo danh sách _id, giữ đúng thứ tự */
  async findFullByIds(ids: string[], t?: Transaction): Promise<Item[]> {
    if (!ids.length) return [];
    const rows = await ItemModel.findAll({
      where: { _id: ids },
      include: [
        { model: ItemPhotoModel, attributes: ['_id', 'url', 'sortOrder'] },
        { model: UserModel, attributes: ['_id', 'fullname', 'avatar'] },
      ],
      order: [[{ model: ItemPhotoModel, as: 'photos' }, 'sortOrder', 'ASC']] as any,
      transaction: t,
    });
    const map = new Map(rows.map((r) => [r._id, r.toJSON() as Item]));
    return ids.map((id) => map.get(id)).filter(Boolean);
  }

  /** Khóa dòng bài để sửa/xóa an toàn khi có người khác thao tác cùng lúc */
  async lockById(id: string, t: Transaction): Promise<ItemModel | null> {
    return ItemModel.findOne({ where: { _id: id }, lock: t.LOCK.UPDATE, transaction: t });
  }

  /** Thay toàn bộ ảnh của bài */
  async replacePhotos(itemId: string, urls: string[], t: Transaction): Promise<void> {
    await ItemPhotoModel.destroy({ where: { itemId }, transaction: t });
    if (urls.length) {
      await ItemPhotoModel.bulkCreate(
        urls.map((url, i) => ({ itemId, url, sortOrder: i })),
        { transaction: t },
      );
    }
  }

  /**
   * Đếm yêu cầu nhận đồ và đề xuất trao đổi đang PENDING của từng bài.
   * Bảng gift_request (TV2) và offer (TV3) có thể chưa tồn tại nên kiểm tra trước bằng to_regclass.
   * Đề xuất tính cả khi bài là món X (được đề xuất) hoặc món Y (đem đi đổi).
   */
  async countPending(itemIds: string[], t?: Transaction): Promise<Map<string, PendingCount>> {
    const result = new Map<string, PendingCount>();
    itemIds.forEach((id) => result.set(id, { pendingRequestCount: 0, pendingOfferCount: 0 }));
    if (!itemIds.length) return result;

    const [exists] = await this.sequelize.query<{ g: boolean; o: boolean }>(
      `SELECT to_regclass('public.gift_request') IS NOT NULL AS g,
              to_regclass('public.offer') IS NOT NULL AS o`,
      { type: QueryTypes.SELECT, transaction: t },
    );

    if (exists?.g) {
      const rows = await this.sequelize.query<{ id: string; c: string }>(
        `SELECT "itemId" AS id, COUNT(*) AS c FROM gift_request
         WHERE "itemId" IN (:ids) AND status = 'PENDING' GROUP BY "itemId"`,
        { type: QueryTypes.SELECT, replacements: { ids: itemIds }, transaction: t },
      );
      rows.forEach((r) => (result.get(r.id).pendingRequestCount = Number(r.c)));
    }
    if (exists?.o) {
      const rows = await this.sequelize.query<{ id: string; c: string }>(
        `SELECT id, COUNT(*) AS c FROM (
           SELECT "itemXId" AS id FROM offer WHERE "itemXId" IN (:ids) AND status = 'PENDING'
           UNION ALL
           SELECT "itemYId" AS id FROM offer WHERE "itemYId" IN (:ids) AND status = 'PENDING'
         ) x GROUP BY id`,
        { type: QueryTypes.SELECT, replacements: { ids: itemIds }, transaction: t },
      );
      rows.forEach((r) => (result.get(r.id).pendingOfferCount = Number(r.c)));
    }
    return result;
  }

  /**
   * Với mỗi bài, tìm yêu cầu nhận đồ (gift_request, TV2) và đề xuất trao đổi (offer, TV3)
   * mà userId đã gửi và còn hiệu lực (PENDING hoặc ACCEPTED, đúng điều kiện trả ALREADY_REQUESTED).
   * Dùng để trang chủ và chi tiết bài báo trước "đã gửi", không phải chờ đến bước gửi mới biết.
   */
  async findMySent(itemIds: string[], userId: string): Promise<Map<string, MySent>> {
    const result = new Map<string, MySent>();
    itemIds.forEach((id) => result.set(id, { myRequestId: null, myOfferId: null }));
    if (!itemIds.length || !userId) return result;

    const [exists] = await this.sequelize.query<{ g: boolean; o: boolean }>(
      `SELECT to_regclass('public.gift_request') IS NOT NULL AS g,
              to_regclass('public.offer') IS NOT NULL AS o`,
      { type: QueryTypes.SELECT },
    );
    const replacements = { ids: itemIds, userId };

    if (exists?.g) {
      const rows = await this.sequelize.query<{ id: string; ref: string }>(
        `SELECT "itemId" AS id, "_id" AS ref FROM gift_request
         WHERE "itemId" IN (:ids) AND "requesterId" = :userId AND status IN ('PENDING', 'ACCEPTED')`,
        { type: QueryTypes.SELECT, replacements },
      );
      rows.forEach((r) => (result.get(r.id).myRequestId = r.ref));
    }
    if (exists?.o) {
      const rows = await this.sequelize.query<{ id: string; ref: string }>(
        `SELECT "itemXId" AS id, "_id" AS ref FROM offer
         WHERE "itemXId" IN (:ids) AND "offererId" = :userId AND status IN ('PENDING', 'ACCEPTED')`,
        { type: QueryTypes.SELECT, replacements },
      );
      rows.forEach((r) => (result.get(r.id).myOfferId = r.ref));
    }
    return result;
  }
}
