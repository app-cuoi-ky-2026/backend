import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Auth } from '@/common/decorators/auth.decorator';
import { ReqUser } from '@/common/decorators/user.decorator';
import { RequestQuery } from '@/common/decorators/request-query.decorator';
import { ApiGet } from '@/common/decorators/swagger';
import { QueryOption } from '@/common/pipe/query-option.interface';
import { AuthUser } from '@/common/interfaces/auth-user.interface';
import { TransactionService } from '../services/transaction.service';
import { QueryTransactionDto } from '../dto/query-transaction.dto';
import { RespondCancelDto } from '../dto/respond-cancel.dto';

// API giao dịch (/transaction) (TV4: Nguyễn Tùng Dương)
@ApiTags('transaction')
@Auth()
@Controller('transaction')
export class TransactionController {
  constructor(private readonly txnService: TransactionService) {}

  @ApiGet({
    mode: 'page',
    summary: 'Danh sách giao dịch của tôi',
    description:
      'Giao dịch có tôi là người đăng hoặc đối tác, mới nhất lên trên; lọc theo ?status=',
  })
  list(
    @ReqUser() user: AuthUser,
    @RequestQuery() query: QueryOption,
    @Query() filter: QueryTransactionDto,
  ) {
    return this.txnService.list(user.id, query, filter.status);
  }

  @ApiOperation({
    summary: 'Báo đã đến điểm hẹn',
    description:
      'Một trong hai bên; chỉ khi WAITING_HANDOVER và chưa ai báo. Bắt đầu đồng hồ chờ 30 phút',
  })
  @Post(':id/arrived')
  arrived(@Param('id') id: string, @ReqUser() user: AuthUser) {
    return this.txnService.arrived(id, user.id);
  }

  @ApiOperation({
    summary: 'Xác nhận đã bàn giao, hoàn thành',
    description:
      'Bên đầu tiên chuyển sang WAITING_CONFIRM; bên còn lại xác nhận thì COMPLETED',
  })
  @Post(':id/confirm')
  confirm(@Param('id') id: string, @ReqUser() user: AuthUser) {
    return this.txnService.confirm(id, user.id);
  }

  @ApiOperation({
    summary: 'Gửi yêu cầu hủy giao dịch',
    description:
      'Chỉ người nhận (B); chỉ khi WAITING_HANDOVER. A không phản hồi trong 24 giờ thì tự chấp nhận',
  })
  @Post(':id/cancel-request')
  cancelRequest(@Param('id') id: string, @ReqUser() user: AuthUser) {
    return this.txnService.requestCancel(id, user.id);
  }

  @ApiOperation({
    summary: 'Phản hồi yêu cầu hủy',
    description:
      'Chỉ người đăng (A); accept=true thì hủy giao dịch và mở khóa món đồ',
  })
  @Post(':id/cancel-respond')
  cancelRespond(
    @Param('id') id: string,
    @Body() dto: RespondCancelDto,
    @ReqUser() user: AuthUser,
  ) {
    return this.txnService.respondCancel(id, user.id, dto.accept);
  }

  @ApiOperation({
    summary: 'Hủy trực tiếp vì đối phương không đến',
    description:
      'Chỉ người đăng (A), khi chính A đã báo đến và đã chờ đủ 30 phút',
  })
  @Post(':id/cancel-direct')
  cancelDirect(@Param('id') id: string, @ReqUser() user: AuthUser) {
    return this.txnService.cancelDirect(id, user.id);
  }

  @ApiOperation({
    summary: 'Chi tiết giao dịch',
    description:
      'Chỉ hai bên của giao dịch; kèm món đồ, số điện thoại đối phương, cờ nút bấm (actions) và hạn kế tiếp (deadlineAt)',
  })
  @Get(':id')
  detail(@Param('id') id: string, @ReqUser() user: AuthUser) {
    return this.txnService.getDetail(id, user.id);
  }
}
