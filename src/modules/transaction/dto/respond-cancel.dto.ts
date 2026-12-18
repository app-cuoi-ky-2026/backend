import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

// Thân yêu cầu phản hồi yêu cầu hủy: true là chấp nhận hủy, false là từ chối
export class RespondCancelDto {
  @ApiProperty({ description: 'true: chấp nhận hủy; false: từ chối' })
  @IsBoolean()
  accept: boolean;
}
