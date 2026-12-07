import { Injectable } from '@nestjs/common';
import { Op, Transaction } from 'sequelize';
import { ApiError } from '@Common/exceptions/api-error';
import { ItemModel } from '@/modules/item/models/item.model';
import { Item } from '@/modules/item/entities/item.entity';
import { ErrorCode, ItemStatus } from '@/modules/item/common/constant';

/**
 * Cơ chế khóa vật phẩm dùng chung (tài liệu chuẩn chung mục 8.1).
 * Bản do Thành viên 1 tạo sẵn đúng chữ ký và đã chạy được; Thành viên 3 phụ trách hoàn thiện.
 * Mọi hàm phải được gọi bên trong this.sequelize.transaction(async (t) => ...).
 */
@Injectable()
export class ItemLockService {
  /** Khóa dòng các món (SELECT ... FOR UPDATE, theo thứ tự _id để tránh khóa chéo) và yêu cầu tất cả còn AVAILABLE */
  async lockAndRequireAvailable(t: Transaction, itemIds: string[]): Promise<Item[]> {
    const ids = [...new Set(itemIds)].sort();
    const rows = await ItemModel.findAll({
      where: { _id: { [Op.in]: ids } },
      order: [['_id', 'ASC']],
      lock: t.LOCK.UPDATE,
      transaction: t,
    });
    if (rows.length !== ids.length || rows.some((r) => r.status !== ItemStatus.AVAILABLE)) {
      throw ApiError.Conflict('Món đồ không còn khả dụng', ErrorCode.ITEM_NOT_AVAILABLE);
    }
    return rows.map((r) => r.toJSON() as Item);
  }

  /** Chuyển các món sang LOCKED (khi chấp nhận yêu cầu/đề xuất) */
  async markLocked(t: Transaction, itemIds: string[]): Promise<void> {
    await ItemModel.update({ status: ItemStatus.LOCKED }, { where: { _id: itemIds }, transaction: t });
  }

  /** Mở khóa các món về AVAILABLE (khi giao dịch bị hủy) */
  async markUnlocked(t: Transaction, itemIds: string[]): Promise<void> {
    await ItemModel.update({ status: ItemStatus.AVAILABLE }, { where: { _id: itemIds }, transaction: t });
  }

  /** Đánh dấu các món đã trao xong (khi giao dịch hoàn thành) */
  async markCompleted(t: Transaction, itemIds: string[]): Promise<void> {
    await ItemModel.update({ status: ItemStatus.COMPLETED }, { where: { _id: itemIds }, transaction: t });
  }
}
