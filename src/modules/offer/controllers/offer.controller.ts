import { Controller, Get, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Auth } from '@/common/decorators/auth.decorator';
import { ReqUser } from '@/common/decorators/user.decorator';
import { RequestQuery } from '@/common/decorators/request-query.decorator';
import { ApiGet } from '@/common/decorators/swagger';
import { QueryOption } from '@/common/pipe/query-option.interface';
import { AuthUser } from '@/common/interfaces/auth-user.interface';
import { OfferService } from '../services/offer.service';

// API quản lý đề xuất trao đổi (/offer) (TV3: Phạm Minh Đức)
@ApiTags('offer')
@Auth()
@Controller('offer')
export class OfferController {
  constructor(private readonly offerService: OfferService) {}

  @ApiGet({
    mode: 'page',
    path: 'mine',
    summary: 'Danh sách đề xuất trao đổi của tôi',
    description: 'Các đề xuất do người dùng hiện tại gửi đi, mới nhất lên trên',
  })
  mine(@ReqUser() user: AuthUser, @RequestQuery() query: QueryOption) {
    return this.offerService.listMine(user.id, query);
  }

  @ApiOperation({
    summary: 'Chi tiết đề xuất trao đổi',
    description:
      'Chỉ chủ bài đăng X hoặc người gửi đề xuất được xem; kèm thông tin món X, món Y và người đề xuất',
  })
  @Get(':id')
  detail(@Param('id') id: string, @ReqUser() user: AuthUser) {
    return this.offerService.getDetail(id, user.id);
  }

  @ApiOperation({
    summary: 'Chấp nhận đề xuất trao đổi',
    description:
      'Chỉ chủ bài đăng X; khóa đồng thời cả món X và Y, chuyển đề xuất trùng sang INVALID và tạo giao dịch',
  })
  @Post(':id/accept')
  accept(@Param('id') id: string, @ReqUser() user: AuthUser) {
    return this.offerService.acceptOffer(id, user.id);
  }

  @ApiOperation({
    summary: 'Từ chối đề xuất trao đổi',
    description: 'Chỉ chủ bài đăng X; chỉ thực hiện được khi đề xuất đang PENDING',
  })
  @Post(':id/reject')
  reject(@Param('id') id: string, @ReqUser() user: AuthUser) {
    return this.offerService.rejectOffer(id, user.id);
  }

  @ApiOperation({
    summary: 'Rút lại đề xuất trao đổi',
    description: 'Chỉ người gửi đề xuất; chỉ thực hiện được khi đề xuất đang PENDING',
  })
  @Post(':id/withdraw')
  withdraw(@Param('id') id: string, @ReqUser() user: AuthUser) {
    return this.offerService.withdrawOffer(id, user.id);
  }
}
