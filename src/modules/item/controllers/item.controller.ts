import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Auth } from '@/common/decorators/auth.decorator';
import { ReqUser } from '@/common/decorators/user.decorator';
import { RequestQuery } from '@/common/decorators/request-query.decorator';
import { QueryOption } from '@/common/pipe/query-option.interface';
import { AuthUser } from '@/common/interfaces/auth-user.interface';
import { ApiGet } from '@/common/decorators/swagger';
import { ItemService } from '../services/item.service';
import { CreateItemDto } from '../dto/create-item.dto';
import { UpdateItemDto } from '../dto/update-item.dto';
import { QueryItemDto } from '../dto/query-item.dto';

// API bài đăng (Thành viên 1). Mọi API cần đăng nhập.
@ApiTags('item')
@Auth()
@Controller('item')
export class ItemController {
  constructor(private readonly itemService: ItemService) {}

  @ApiOperation({ summary: 'Tạo bài đăng (F1.3)' })
  @Post()
  create(@ReqUser() user: AuthUser, @Body() dto: CreateItemDto) {
    return this.itemService.createItem(user.id, dto);
  }

  @ApiOperation({
    summary: 'Danh sách bài khả dụng cho trang chủ (F1.1)',
    description:
      'Có lat và lng thì mỗi bài có thêm distanceKm và danh sách sắp theo khoảng cách tăng dần. ' +
      'Mỗi bài kèm myRequestId, myOfferId: yêu cầu/đề xuất người đang đăng nhập đã gửi (PENDING hoặc ACCEPTED), null nếu chưa gửi',
  })
  @Get()
  list(@ReqUser() user: AuthUser, @Query() query: QueryItemDto) {
    return this.itemService.listAvailable(query, user.id);
  }

  @ApiGet({ mode: 'page', path: 'mine', summary: 'Bài đăng của tôi (F1.5), kèm pendingRequestCount, pendingOfferCount' })
  mine(@ReqUser() user: AuthUser, @RequestQuery() query: QueryOption) {
    return this.itemService.listMine(user.id, query);
  }

  @ApiOperation({ summary: 'Chi tiết bài đăng (F1.6, F2.1, F3.1), kèm ảnh và chủ bài; người xem không phải chủ bài có thêm myRequestId, myOfferId' })
  @Get(':id')
  detail(@ReqUser() user: AuthUser, @Param('id') id: string) {
    return this.itemService.getDetail(id, user.id);
  }

  @ApiOperation({ summary: 'Sửa bài đăng (F1.7). 409 INVALID_STATE nếu đã có yêu cầu/đề xuất đang chờ' })
  @Patch(':id')
  update(@ReqUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateItemDto) {
    return this.itemService.updateItem(id, user.id, dto);
  }

  @ApiOperation({ summary: 'Xóa bài đăng (F1.8). 409 INVALID_STATE nếu đã có yêu cầu/đề xuất đang chờ' })
  @Delete(':id')
  remove(@ReqUser() user: AuthUser, @Param('id') id: string) {
    return this.itemService.deleteItem(id, user.id);
  }
}
