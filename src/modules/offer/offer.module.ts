import { Module } from '@nestjs/common';
import { ItemModule } from '@/modules/item/item.module';
import { ItemLockModule } from '@/modules/item-lock/item-lock.module';
import { TransactionModule } from '@/modules/transaction/transaction.module';
import { NotificationModule } from '@/modules/notification/notification.module';
import { ItemOfferController } from './controllers/item-offer.controller';
import { OfferController } from './controllers/offer.controller';
import { OfferService } from './services/offer.service';
import { OfferRepository } from './repositories/offer.repository';

// Module đề xuất trao đổi (Phạm Minh Đức).
@Module({
  imports: [ItemModule, ItemLockModule, TransactionModule, NotificationModule],
  controllers: [ItemOfferController, OfferController],
  providers: [OfferService, OfferRepository],
  exports: [OfferService, OfferRepository],
})
export class OfferModule {}
