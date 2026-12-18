import { ItemType } from '@/modules/item/common/constant';
import { Item } from '@/modules/item/entities/item.entity';
import {
  CancelStatus,
  TxnItemRole,
  TxnLogAction,
  TxnStatus,
} from '../common/constant';

// Dữ liệu vào để tạo giao dịch từ yêu cầu (Tặng) hoặc đề xuất (Trao đổi) đã được chấp nhận
export interface CreateTxnParams {
  type: ItemType;
  sourceId: string; // id yêu cầu hoặc đề xuất
  ownerId: string; // người đăng (A)
  counterpartId: string; // người nhận hoặc người đề xuất (B)
  itemIds: string[]; // [X] hoặc [X, Y]
}

// Các nút người xem được phép bấm, do server tính để app chỉ việc hiển thị
export interface TxnActions {
  canArrive: boolean;
  canConfirm: boolean;
  canRequestCancel: boolean;
  canRespondCancel: boolean;
  canCancelDirect: boolean;
  myConfirmed: boolean;
}

export interface TxnItem {
  transactionId: string;
  itemId: string;
  role: TxnItemRole;
  item?: Item;
}

// Giao dịch (bảng transaction)
export interface Txn {
  _id: string;
  type: ItemType;
  sourceId: string;
  ownerId: string;
  counterpartId: string;
  status: TxnStatus;
  arrivedAt?: Date | null;
  arrivedUserId?: string | null;
  cancelStatus: CancelStatus;
  cancelRequestedBy?: string | null;
  cancelRequestedAt?: Date | null;
  ownerConfirmedAt?: Date | null;
  counterpartConfirmedAt?: Date | null;
  firstConfirmedAt?: Date | null;
  completedAt?: Date | null;
  cancelledAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
  items?: TxnItem[];
  owner?: { _id: string; fullname: string; phone?: string };
  counterpart?: { _id: string; fullname: string; phone?: string };
  actions?: TxnActions;
  deadlineAt?: Date | null;
}

// Một dòng lịch sử chuyển trạng thái (bảng transaction_log)
export interface TxnLog {
  _id: string;
  transactionId: string;
  fromStatus?: string | null;
  toStatus: string;
  actorId?: string | null; // null nếu do hệ thống (cron)
  action: TxnLogAction;
  createdAt?: Date;
}
