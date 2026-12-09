// Trạng thái giao dịch (tài liệu chuẩn chung mục 4.4). Thành viên 4 phụ trách.
export enum TxnStatus {
  WAITING_HANDOVER = 'WAITING_HANDOVER',
  WAITING_CONFIRM = 'WAITING_CONFIRM',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum CancelStatus {
  NONE = 'NONE',
  REQUESTED = 'REQUESTED',
  REJECTED = 'REJECTED',
}

export enum TxnItemRole {
  OWNER_ITEM = 'OWNER_ITEM',
  COUNTERPART_ITEM = 'COUNTERPART_ITEM',
}
