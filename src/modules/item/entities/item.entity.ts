import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { BaseEntity } from '@Common/interfaces/base-entity.interface';
import { ItemStatus, ItemType, MAX_CONDITION_LENGTH } from '../common/constant';
import { ItemPhoto } from './item-photo.entity';

// Bài đăng (món đồ). Các dto tạo/sửa lấy trường từ lớp này.
export class Item implements BaseEntity {
  @ApiProperty()
  _id: string;

  @ApiProperty()
  ownerId: string;

  @ApiProperty({ example: 'Xe đạp trẻ em' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  title: string;

  @ApiPropertyOptional({ example: 'Xe cho bé 4-7 tuổi, phanh còn tốt' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ enum: ItemType })
  @IsEnum(ItemType)
  type: ItemType;

  @ApiProperty({ example: 'Còn tốt, hơi trầy ở yên xe', description: 'Tình trạng do người đăng tự nhập' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_CONDITION_LENGTH)
  condition: string;

  @ApiProperty({ enum: ItemStatus })
  status: ItemStatus;

  @ApiProperty({ example: 21.0285 })
  @IsNumber()
  @IsLatitude()
  lat: number;

  @ApiProperty({ example: 105.8542 })
  @IsNumber()
  @IsLongitude()
  lng: number;

  @ApiProperty({ example: 'Cầu Giấy, Hà Nội' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  addressText: string;

  photos?: ItemPhoto[];
  createdAt?: Date;
  updatedAt?: Date;
}
