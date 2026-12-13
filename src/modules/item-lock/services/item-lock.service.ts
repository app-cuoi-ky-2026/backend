import { Injectable } from '@nestjs/common';
import { Op, Transaction } from 'sequelize';
import { ApiError } from '@Common/exceptions/api-error';
import { ItemModel } from '@/modules/item/models/item.model';
import { Item } from '@/modules/item/entities/item.entity';
import { ErrorCode, ItemStatus } from '@/modules/item/common/constant';

/**
 * Cơ chế khóa vật phẩm dùng chung (tài liệu chuẩn chung mục 8.1).
 * Thành viên 3 phụ trách; TV2, TV3, TV4 đều phải đổi trạng thái món đồ qua dịch vụ này.
 * Mọi hàm bắt buộc gọi bên trong this.sequelize.transaction(async (t) => ...).
 */
@Injectable()
export class ItemLockService {
  /** Kiểm tra transaction hợp lệ, lọc trùng và sắp xếp _id tăng dần để chống deadlock */
  private normalizeIds(t: Transaction, itemIds: string[]): string[] {
    if (!t) {
      throw ApiError.InternalServerError(
        'Thao tác khóa vật phẩm bắt buộc phải chạy trong transaction',
      );
    }
    const ids = [...new Set((itemIds || []).filter(Boolean))].sort();
    if (!ids.length) {
      throw ApiError.BadRequest(
        'Danh sách mã vật phẩm không được để trống',
        ErrorCode.VALIDATION_FAILED,
      );
    }
    return ids;
  }

  /** Khóa dòng các món theo thứ tự _id tăng dần (SELECT ... FOR UPDATE) */
  private async lockRowsByIds(
    t: Transaction,
    ids: string[],
  ): Promise<ItemModel[]> {
    return ItemModel.findAll({
      where: { _id: { [Op.in]: ids } },
      order: [['_id', 'ASC']],
      lock: t.LOCK.UPDATE,
      transaction: t,
    });
  }

  /** Khóa dòng các món (SELECT ... FOR UPDATE, theo thứ tự _id để tránh khóa chéo) và yêu cầu tất cả còn AVAILABLE */
  async lockAndRequireAvailable(
    t: Transaction,
    itemIds: string[],
  ): Promise<Item[]> {
    const ids = this.normalizeIds(t, itemIds);
    const rows = await this.lockRowsByIds(t, ids);
    if (
      rows.length !== ids.length ||
      rows.some((r) => r.status !== ItemStatus.AVAILABLE)
    ) {
      throw ApiError.Conflict(
        'Món đồ không còn khả dụng',
        ErrorCode.ITEM_NOT_AVAILABLE,
      );
    }
    return rows.map((r) => r.toJSON() as Item);
  }

  /** Chuyển các món từ AVAILABLE sang LOCKED (khi chấp nhận yêu cầu/đề xuất) */
  async markLocked(t: Transaction, itemIds: string[]): Promise<void> {
    const ids = this.normalizeIds(t, itemIds);
    const [affectedCount] = await ItemModel.update(
      { status: ItemStatus.LOCKED },
      {
        where: { _id: { [Op.in]: ids }, status: ItemStatus.AVAILABLE },
        transaction: t,
      },
    );
    if (affectedCount !== ids.length) {
      throw ApiError.Conflict(
        'Món đồ không còn khả dụng để khóa',
        ErrorCode.ITEM_NOT_AVAILABLE,
      );
    }
  }

  /** Mở khóa các món từ LOCKED về AVAILABLE (chỉ khi giao dịch bị hủy) */
  async markUnlocked(t: Transaction, itemIds: string[]): Promise<void> {
    const ids = this.normalizeIds(t, itemIds);
    const rows = await this.lockRowsByIds(t, ids);
    if (
      rows.length !== ids.length ||
      rows.some((r) => r.status !== ItemStatus.LOCKED)
    ) {
      throw ApiError.Conflict(
        'Món đồ không ở trạng thái đang khóa để mở khóa',
        ErrorCode.INVALID_STATE,
      );
    }
    await ItemModel.update(
      { status: ItemStatus.AVAILABLE },
      {
        where: { _id: { [Op.in]: ids }, status: ItemStatus.LOCKED },
        transaction: t,
      },
    );
  }

  /** Đánh dấu các món từ LOCKED sang COMPLETED (khi giao dịch hoàn thành) */
  async markCompleted(t: Transaction, itemIds: string[]): Promise<void> {
    const ids = this.normalizeIds(t, itemIds);
    const rows = await this.lockRowsByIds(t, ids);
    if (
      rows.length !== ids.length ||
      rows.some((r) => r.status !== ItemStatus.LOCKED)
    ) {
      throw ApiError.Conflict(
        'Món đồ không ở trạng thái đang khóa để hoàn thành',
        ErrorCode.INVALID_STATE,
      );
    }
    await ItemModel.update(
      { status: ItemStatus.COMPLETED },
      {
        where: { _id: { [Op.in]: ids }, status: ItemStatus.LOCKED },
        transaction: t,
      },
    );
  }
}
