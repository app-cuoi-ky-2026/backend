import { Controller, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Auth } from '@/common/decorators/auth.decorator';
import { ReqUser } from '@/common/decorators/user.decorator';
import { RequestQuery } from '@/common/decorators/request-query.decorator';
import { ApiGet } from '@/common/decorators/swagger';
import { QueryOption } from '@/common/pipe/query-option.interface';
import { AuthUser } from '@/common/interfaces/auth-user.interface';
import { GiftRequestService } from '../services/gift-request.service';

// API yêu cầu nhận đồ gắn theo bài đăng (/item/:id/request) (TV2: Lê Đức Mạnh)
@ApiTags('request')
@Auth()
@Controller('item/:id/request')
export class ItemRequestController {
  constructor(private readonly giftRequestService: GiftRequestService) {}

  @ApiOperation({
    summary: 'Gửi yêu cầu nhận đồ cho bài đăng',
    description:
      'Chỉ bài Tặng miễn phí còn khả dụng và không phải của mình; mỗi người một yêu cầu cho mỗi bài',
  })
  @Post()
  create(@Param('id') itemId: string, @ReqUser() user: AuthUser) {
    return this.giftRequestService.createRequest(itemId, user.id);
  }

  @ApiGet({
    mode: 'page',
    summary: 'Danh sách yêu cầu nhận đồ của một bài đăng',
    description: 'Chỉ chủ bài được xem; sắp xếp từ cũ đến mới theo thời gian gửi',
  })
  listByItem(
    @Param('id') itemId: string,
    @ReqUser() user: AuthUser,
    @RequestQuery() query: QueryOption,
  ) {
    return this.giftRequestService.listByItem(itemId, user.id, query);
  }
}
