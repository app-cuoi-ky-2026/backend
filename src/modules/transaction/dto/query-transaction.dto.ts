import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { TxnStatus } from '../common/constant';

// Tham số lọc danh sách giao dịch
export class QueryTransactionDto {
  @ApiPropertyOptional({
    enum: TxnStatus,
    description: 'Lọc theo trạng thái giao dịch',
  })
  @IsOptional()
  @IsEnum(TxnStatus)
  status?: TxnStatus;
}
