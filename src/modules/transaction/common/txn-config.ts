// Các mốc thời gian của giao dịch, đọc từ biến môi trường mỗi lần gọi (để demo đặt nhỏ, script đổi được lúc chạy)
export interface TxnTimeouts {
  arriveWaitMs: number; // chờ sau khi một bên báo đã đến điểm hẹn (mặc định 30 phút)
  cancelAutoMs: number; // A không phản hồi yêu cầu hủy thì tự chấp nhận (mặc định 24 giờ)
  confirmAutoMs: number; // bên kia không xác nhận hoàn thành thì tự hoàn tất (mặc định 24 giờ)
}

const num = (v: string | undefined, def: number): number => {
  const n = Number(v);
  return v !== undefined && v !== '' && Number.isFinite(n) && n >= 0 ? n : def;
};

export function txnConfig(): TxnTimeouts {
  return {
    arriveWaitMs: num(process.env.TXN_ARRIVE_WAIT_MIN, 30) * 60_000,
    cancelAutoMs: num(process.env.TXN_CANCEL_AUTO_HOURS, 24) * 3_600_000,
    confirmAutoMs: num(process.env.TXN_CONFIRM_AUTO_HOURS, 24) * 3_600_000,
  };
}
