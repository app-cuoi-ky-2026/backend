import { Controller, Get, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Auth } from '@/common/decorators/auth.decorator';
import { ReqUser } from '@/common/decorators/user.decorator';
import { RequestQuery } from '@/common/decorators/request-query.decorator';
import { ApiGet } from '@/common/decorators/swagger';
import { QueryOption } from '@/common/pipe/query-option.interface';
import { AuthUser } from '@/common/interfaces/auth-user.interface';
import { GiftRequestService } from '../services/gift-request.service';

// API quản lý yêu cầu nhận đồ (/request) (TV2: Lê Đức Mạnh)
@ApiTags('request')
@Auth()
@Controller('request')
export class GiftRequestController {
  constructor(private readonly giftRequestService: GiftRequestService) {}

  @ApiGet({
    mode: 'page',
    path: 'mine',
    summary: 'Danh sách yêu cầu nhận đồ của tôi',
    description: 'Các yêu cầu do người dùng hiện tại gửi đi, mới nhất lên trên',
  })
  mine(@ReqUser() user: AuthUser, @RequestQuery() query: QueryOption) {
    return this.giftRequestService.listMine(user.id, query);
  }

  @ApiOperation({
    summary: 'Chi tiết yêu cầu nhận đồ',
    description: 'Chỉ chủ bài hoặc người gửi được xem; kèm món đồ và người gửi',
  })
  @Get(':id')
  detail(@Param('id') id: string, @ReqUser() user: AuthUser) {
    return this.giftRequestService.getDetail(id, user.id);
  }

  @ApiOperation({
    summary: 'Chấp nhận yêu cầu nhận đồ',
    description:
      'Chỉ chủ bài; khóa món đồ, tự từ chối các yêu cầu còn lại, tạo giao dịch và gửi thông báo',
  })
  @Post(':id/accept')
  accept(@Param('id') id: string, @ReqUser() user: AuthUser) {
    return this.giftRequestService.acceptRequest(id, user.id);
  }

  @ApiOperation({
    summary: 'Từ chối yêu cầu nhận đồ',
    description: 'Chỉ chủ bài; chỉ thực hiện được khi yêu cầu đang PENDING',
  })
  @Post(':id/reject')
  reject(@Param('id') id: string, @ReqUser() user: AuthUser) {
    return this.giftRequestService.rejectRequest(id, user.id);
  }

  @ApiOperation({
    summary: 'Rút lại yêu cầu nhận đồ',
    description: 'Chỉ người gửi; chỉ thực hiện được khi yêu cầu đang PENDING',
  })
  @Post(':id/withdraw')
  withdraw(@Param('id') id: string, @ReqUser() user: AuthUser) {
    return this.giftRequestService.withdrawRequest(id, user.id);
  }
}
