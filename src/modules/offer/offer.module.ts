import { Module } from '@nestjs/common';
import { ItemModule } from '@/modules/item/item.module';
import { ItemLockModule } from '@/modules/item-lock/item-lock.module';
import { TransactionModule } from '@/modules/transaction/transaction.module';
import { NotificationModule } from '@/modules/notification/notification.module';

// Module đề xuất trao đổi (Phạm Minh Đức).
@Module({
  imports: [ItemModule, ItemLockModule, TransactionModule, NotificationModule],
  controllers: [],
  providers: [],
})
export class OfferModule {}
