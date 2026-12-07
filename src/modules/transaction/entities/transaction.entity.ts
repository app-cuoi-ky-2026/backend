import { ItemType } from '@/modules/item/common/constant';
import { CancelStatus, TxnStatus } from '../common/constant';

// Dữ liệu vào để tạo giao dịch từ yêu cầu (Tặng) hoặc đề xuất (Trao đổi) đã được chấp nhận
export interface CreateTxnParams {
  type: ItemType;
  sourceId: string; // id yêu cầu hoặc đề xuất
  ownerId: string; // người đăng (A)
  counterpartId: string; // người nhận hoặc người đề xuất (B)
  itemIds: string[]; // [X] hoặc [X, Y]
}

// Giao dịch (bản rút gọn; Thành viên 4 bổ sung đủ cột theo mục 5.1)
export interface Txn {
  _id: string;
  type: ItemType;
  sourceId: string;
  ownerId: string;
  counterpartId: string;
  status: TxnStatus;
  cancelStatus?: CancelStatus;
  createdAt?: Date;
}
