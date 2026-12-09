import { PartialType } from '@nestjs/swagger';
import { CreateItemDto } from './create-item.dto';

// Thân yêu cầu PATCH /item/:id: gửi trường nào sửa trường đó; có photoUrls thì thay toàn bộ ảnh
export class UpdateItemDto extends PartialType(CreateItemDto) {}
