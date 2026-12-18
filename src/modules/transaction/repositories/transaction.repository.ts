import { Injectable } from '@nestjs/common';
import { Includeable, Op, Transaction, WhereOptions } from 'sequelize';
import { BaseRepository } from '@Base/base.repository';
import { PageableDto } from '@Common/dto/pageable.dto';
import { QueryOption } from '@Common/pipe/query-option.interface';
import { ItemModel } from '@/modules/item/models/item.model';
import { ItemPhotoModel } from '@/modules/item/models/item-photo.model';
import { UserModel } from '@/modules/user/models/user.model';
import { TransactionItemModel } from '../models/transaction-item.model';
import { Txn } from '../entities/transaction.entity';
import { TransactionModel } from '../models/transaction.model';

// Truy vấn bảng transaction
@Injectable()
export class TransactionRepository extends BaseRepository<Txn> {
  constructor() {
    super(TransactionModel);
  }

  /** JOIN dùng chung: món đồ (kèm ảnh) và hai bên; số điện thoại chỉ lấy khi withPhone */
  private buildIncludes(withPhone: boolean): Includeable[] {
    const userAttrs = withPhone
      ? ['_id', 'fullname', 'phone']
      : ['_id', 'fullname'];
    return [
      {
        model: TransactionItemModel,
        as: 'items',
        include: [
          {
            model: ItemModel,
            as: 'item',
            paranoid: false,
            include: [
              {
                model: ItemPhotoModel,
                attributes: ['_id', 'url', 'sortOrder'],
              },
            ],
          },
        ],
      },
      { model: UserModel, as: 'owner', attributes: userAttrs },
      { model: UserModel, as: 'counterpart', attributes: userAttrs },
    ];
  }

  /** Lấy đầy đủ nhiều giao dịch theo danh sách _id, giữ nguyên thứ tự truyền vào */
  async findFullByIds(ids: string[], withPhone: boolean): Promise<Txn[]> {
    if (!ids.length) return [];
    const rows = await this.getMany({
      where: { _id: { [Op.in]: ids } },
      include: this.buildIncludes(withPhone),
    });
    for (const r of rows) {
      // OWNER_ITEM (X) trước, COUNTERPART_ITEM (Y) sau; ảnh theo sortOrder
      r.items?.sort((a, b) =>
        a.role === b.role ? 0 : a.role === 'OWNER_ITEM' ? -1 : 1,
      );
      r.items?.forEach((i) =>
        i.item?.photos?.sort((a, b) => a.sortOrder - b.sortOrder),
      );
    }
    const map = new Map(rows.map((r) => [r._id, r]));
    return ids.map((id) => map.get(id)).filter(Boolean) as Txn[];
  }

  /** Chi tiết một giao dịch kèm số điện thoại hai bên */
  async findDetailById(id: string): Promise<Txn | null> {
    const [txn] = await this.findFullByIds([id], true);
    return txn ?? null;
  }

  /** Phân trang (đếm _id trước rồi mới JOIN để total không sai khi JOIN ảnh) */
  async findPageWithDetails(
    where: WhereOptions,
    query: QueryOption,
  ): Promise<PageableDto<Txn>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = query.offset ?? (page - 1) * limit;
    const order = query.order?.length
      ? query.order
      : ([['createdAt', 'DESC']] as [string, 'ASC' | 'DESC'][]);
    const { rows, count } = await this.findAndCountAll({
      where,
      attributes: ['_id'],
      order,
      limit,
      offset,
    });
    const result = await this.findFullByIds(
      rows.map((r) => r._id),
      false,
    );
    return PageableDto.create({ page, limit, offset }, count, result);
  }

  /** SELECT ... FOR UPDATE: chặn thao tác đồng thời trên cùng một giao dịch */
  async lockById(id: string, t: Transaction): Promise<TransactionModel | null> {
    return TransactionModel.findOne({
      where: { _id: id },
      lock: t.LOCK.UPDATE,
      transaction: t,
    });
  }
}
