import { Module } from '@nestjs/common';
import { ItemLockService } from './services/item-lock.service';

// Module khóa vật phẩm (Thành viên 3). Không import GiftRequest/Offer để tránh vòng phụ thuộc.
@Module({
  providers: [ItemLockService],
  exports: [ItemLockService],
})
export class ItemLockModule {}
