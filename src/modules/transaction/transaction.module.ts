import { Module } from '@nestjs/common';
import { TransactionService } from './services/transaction.service';
import { ItemLockModule } from '../item-lock/item-lock.module';
import { NotificationModule } from '../notification/notification.module';
import { TransactionController } from './controllers/transaction.controller';
import { TransactionCron } from './services/transaction.cron';
import { TransactionRepository } from './repositories/transaction.repository';

// Module giao dịch (Thành viên 4). Không import GiftRequest/Offer để tránh vòng phụ thuộc.
@Module({
  imports: [ItemLockModule, NotificationModule],
  controllers: [TransactionController],
  providers: [TransactionService, TransactionRepository, TransactionCron],
  exports: [TransactionService],
})
export class TransactionModule {}
