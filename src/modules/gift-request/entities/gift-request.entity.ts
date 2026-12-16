
  import { ApiProperty } from '@nestjs/swagger';
  import { BaseEntity } from '@Common/interfaces/base-entity.interface';
  import { Item } from '@/modules/item/entities/item.entity';
  import { User } from '@/modules/user/entities/user.entity';
  import { RequestStatus } from '../common/constant';

  // Yêu cầu nhận đồ: người nhận (requester) xin món Tặng của chủ bài
  export class GiftRequest implements BaseEntity {
    @ApiProperty()
    _id: string;

    @ApiProperty({ description: 'Mã món đồ được xin' })
    itemId: string;

    @ApiProperty({ description: 'Mã người gửi yêu cầu' })
    requesterId: string;

    @ApiProperty({ enum: RequestStatus })
    status: RequestStatus;

    item?: Item;
    requester?: Partial<User>;
    createdAt?: Date;
    updatedAt?: Date;
  }