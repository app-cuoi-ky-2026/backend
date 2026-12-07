import { ApiPropertyOptional, PickType } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsOptional, IsString } from 'class-validator';
import { Item } from '../entities/item.entity';
import { MAX_ITEM_PHOTOS } from '../common/constant';

// Thân yêu cầu POST /item
export class CreateItemDto extends PickType(Item, [
  'title',
  'description',
  'type',
  'condition',
  'lat',
  'lng',
  'addressText',
] as const) {
  @ApiPropertyOptional({
    type: [String],
    example: ['/uploads/abc.jpg'],
    description: '0 đến 3 đường dẫn ảnh đã tải lên qua POST /file/image/upload, ảnh đầu là ảnh đại diện',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_ITEM_PHOTOS)
  @IsString({ each: true })
  photoUrls?: string[];
}
