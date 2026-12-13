import { PickType } from '@nestjs/swagger';
import { Offer } from '../entities/offer.entity';

// Check dữ liệu đầu vào (body) cho API gửi đề xuất trao đổi POST /item/:id/offer (chứa itemYId của món đem đi đổi)
export class CreateOfferDto extends PickType(Offer, ['itemYId'] as const) {}
