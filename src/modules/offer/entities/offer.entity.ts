import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';
import { BaseEntity } from '@Common/interfaces/base-entity.interface';
import { Item } from '@/modules/item/entities/item.entity';
import { User } from '@/modules/user/entities/user.entity';
import { OfferStatus } from '../common/constant';

// Đề xuất trao đổi (đem món Y của người đề xuất đổi lấy món X của chủ post).
export class Offer implements BaseEntity {
  @ApiProperty()
  _id: string;

  @ApiProperty({ description: 'Mã món đồ X (món đồ thuộc loại trao đổi)' })
  @IsString()
  @IsNotEmpty()
  itemXId: string;

  @ApiProperty({ description: 'Mã món đồ Y (món của người đề xuất)' })
  @IsString()
  @IsNotEmpty()
  itemYId: string;

  @ApiProperty({ description: 'Mã người đề xuất trao đổi' })
  offererId: string;

  @ApiProperty({ enum: OfferStatus })
  status: OfferStatus;

  itemX?: Item;
  itemY?: Item;
  offerer?: Partial<User>;
  createdAt?: Date;
  updatedAt?: Date;
}
