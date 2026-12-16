import { Module } from '@nestjs/common';
import { ItemModule } from '@/modules/item/item.module';
import { ItemLockModule } from '@/modules/item-lock/item-lock.module';
import { TransactionModule } from '@/modules/transaction/transaction.module';
import { NotificationModule } from '@/modules/notification/notification.module';
import { UsersModule } from '@/modules/user/user.module';
import { ItemRequestController } from './controllers/item-request.controller';
import { GiftRequestController } from './controllers/gift-request.controller';
import { GiftRequestService } from './services/gift-request.service';
import { GiftRequestRepository } from './repositories/gift-request.repository';

// Module yêu cầu nhận đồ (Lê Đức Mạnh). Ba module ItemLock, Transaction, Notification không import ngược lại module này.
@Module({
  imports: [ItemModule, ItemLockModule, TransactionModule, NotificationModule, UsersModule],
  controllers: [ItemRequestController, GiftRequestController],
  providers: [GiftRequestService, GiftRequestRepository],
  exports: [GiftRequestService, GiftRequestRepository],
})
export class GiftRequestModule {}
