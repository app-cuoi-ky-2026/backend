// Các enum dùng chung của bài đăng (tài liệu chuẩn chung mục 4.4). Thành viên 1 giữ.

// Hình thức đăng
export enum ItemType {
  GIVEAWAY = 'GIVEAWAY', // Tặng miễn phí
  TRADE = 'TRADE', // Trao đổi
}

// Trạng thái bài đăng
export enum ItemStatus {
  AVAILABLE = 'AVAILABLE', // Khả dụng
  LOCKED = 'LOCKED', // Đã khóa (đang có giao dịch)
  COMPLETED = 'COMPLETED', // Hoàn thành
}

export const MAX_ITEM_PHOTOS = 3;

// Tình trạng món đồ là chữ người đăng tự nhập (không còn là enum)
export const MAX_CONDITION_LENGTH = 100;

// Mã lỗi nghiệp vụ (tài liệu chuẩn chung mục 7.2)
export const ErrorCode = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  ITEM_NOT_AVAILABLE: 'ITEM_NOT_AVAILABLE',
  ALREADY_REQUESTED: 'ALREADY_REQUESTED',
  OWN_ITEM: 'OWN_ITEM',
  INVALID_STATE: 'INVALID_STATE',
} as const;
