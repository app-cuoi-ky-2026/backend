import { Injectable, Logger } from '@nestjs/common';
import { Transaction } from 'sequelize';
import { generateObjectId } from '@Common/constants/base.constant';
import { CreateTxnParams, Txn } from '../entities/transaction.entity';
import { CancelStatus, TxnStatus } from '../common/constant';

/**
 * Dịch vụ giao dịch (tài liệu chuẩn chung mục 8.1).
 * BẢN KHUNG do Thành viên 1 tạo đúng chữ ký để Thành viên 2, 3 gọi được ngay;
 * hiện chưa ghi CSDL. Thành viên 4 thay bằng bản thật (bảng transaction, transaction_item).
 */
@Injectable()
export class TransactionService {
  private readonly logger = new Logger(TransactionService.name);

  /** Tạo giao dịch trạng thái WAITING_HANDOVER trong transaction đang mở */
  async createInTransaction(t: Transaction, p: CreateTxnParams): Promise<Txn> {
    this.logger.warn(`[stub] createInTransaction ${JSON.stringify(p)} - chưa lưu CSDL`);
    return {
      _id: generateObjectId(),
      type: p.type,
      sourceId: p.sourceId,
      ownerId: p.ownerId,
      counterpartId: p.counterpartId,
      status: TxnStatus.WAITING_HANDOVER,
      cancelStatus: CancelStatus.NONE,
      createdAt: new Date(),
    };
  }
}
