import { Body, Controller, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Auth } from '@/common/decorators/auth.decorator';
import { ReqUser } from '@/common/decorators/user.decorator';
import { RequestQuery } from '@/common/decorators/request-query.decorator';
import { ApiGet } from '@/common/decorators/swagger';
import { QueryOption } from '@/common/pipe/query-option.interface';
import { AuthUser } from '@/common/interfaces/auth-user.interface';
import { OfferService } from '../services/offer.service';
import { CreateOfferDto } from '../dto/create-offer.dto';

// API đề xuất gắn theo bài đăng X (/item/:id/offer) (TV3: Phạm Minh Đức)
@ApiTags('offer')
@Auth()
@Controller('item/:id/offer')
export class ItemOfferController {
  constructor(private readonly offerService: OfferService) {}

  @ApiOperation({
    summary: 'Gửi đề xuất trao đổi cho bài đăng X',
    description:
      'Người gửi chọn món Y (TRADE, AVAILABLE, thuộc sở hữu của mình) để đổi lấy món X (TRADE, AVAILABLE, của người khác)',
  })
  @Post()
  create(
    @Param('id') itemXId: string,
    @ReqUser() user: AuthUser,
    @Body() dto: CreateOfferDto,
  ) {
    return this.offerService.createOffer(itemXId, user.id, dto);
  }

  @ApiGet({
    mode: 'page',
    summary: 'Danh sách đề xuất gửi tới bài đăng X',
    description:
      'Chỉ chủ bài đăng X được xem; mặc định sắp xếp từ cũ đến mới theo thời gian gửi',
  })
  listByItem(
    @Param('id') itemXId: string,
    @ReqUser() user: AuthUser,
    @RequestQuery() query: QueryOption,
  ) {
    return this.offerService.listByItemX(itemXId, user.id, query);
  }
}
