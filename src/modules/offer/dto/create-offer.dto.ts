import { PickType } from '@nestjs/swagger';
import { Offer } from '../entities/offer.entity';

// Thân yêu cầu POST /item/:id/offer: gửi mã món đồ Y đem đi đổi
export class CreateOfferDto extends PickType(Offer, ['itemYId'] as const) {}
