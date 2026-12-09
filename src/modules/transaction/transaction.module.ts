import { Module } from '@nestjs/common';
import { TransactionService } from './services/transaction.service';
import { ItemLockModule } from '../item-lock/item-lock.module';
import { NotificationModule } from '../notification/notification.module';

// Module giao dịch (Thành viên 4). Không import GiftRequest/Offer để tránh vòng phụ thuộc.
@Module({
  imports: [ItemLockModule, NotificationModule],
  providers: [TransactionService],
  exports: [TransactionService],
})
export class TransactionModule {}
