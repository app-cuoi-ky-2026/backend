
  import { Injectable } from '@nestjs/common';
  import { InjectConnection } from '@nestjs/sequelize';
  import { Sequelize } from 'sequelize-typescript';
  import { BaseService } from '@Base/base.service';
  import { ApiError } from '@Common/exceptions/api-error';
  import { PageableDto } from '@Common/dto/pageable.dto';
  import { QueryOption } from '@Common/pipe/query-option.interface';
  import { ErrorCode, ItemType } from '@/modules/item/common/constant';
  import { ItemService } from '@/modules/item/services/item.service';
  import { ItemLockService } from '@/modules/item-lock/services/item-lock.service';
  import { NotificationService } from '@/modules/notification/services/notification.service';
  import { NotificationType, RefType } from '@/modules/notification/common/constant';
  import { UserRepository } from '@/modules/user/repositories/user.repository';
  import { GiftRequest } from '../entities/gift-request.entity';
  import { GiftRequestRepository } from '../repositories/gift-request.repository';
  import { RequestStatus } from '../common/constant';

  // Nghiệp vụ yêu cầu nhận đồ: gửi, xem, (B4: chấp nhận, từ chối, rút)
  @Injectable()
  export class GiftRequestService extends BaseService<GiftRequest> {
    constructor(
      private readonly giftRequestRepository: GiftRequestRepository,
      private readonly itemService: ItemService,
      private readonly itemLockService: ItemLockService,
      private readonly notificationService: NotificationService,
      private readonly userRepository: UserRepository,
      @InjectConnection() private readonly sequelize: Sequelize,
    ) {
      super(giftRequestRepository);
    }

    /** Gửi yêu cầu nhận món Tặng, chạy trong transaction có khóa dòng món đồ */
    async createRequest(itemId: string, requesterId: string): Promise<GiftRequest> {
      const requestId = await this.sequelize.transaction(async (t) => {
        // Kiểm tra bài tồn tại trước để trả đúng 404 nếu sai mã
        await this.itemService.getItemOrFail(itemId, t);

        // Khóa dòng món đồ và yêu cầu còn AVAILABLE (nhiều người gửi cùng lúc sẽ xếp hàng)
        const [item] = await this.itemLockService.lockAndRequireAvailable(t, [itemId]);

        if (item.ownerId === requesterId) {
          throw ApiError.Conflict(
            'Bạn không thể yêu cầu món đồ của chính mình',
            ErrorCode.OWN_ITEM,
          );
        }
        if (item.type !== ItemType.GIVEAWAY) {
          throw ApiError.Conflict(
            'Chỉ có thể gửi yêu cầu nhận cho món đồ tặng miễn phí',
            ErrorCode.INVALID_STATE,
          );
        }

        // Cặp (itemId, requesterId) là duy nhất: PENDING/ACCEPTED thì chặn, còn lại cho gửi lại
        const existing = await this.giftRequestRepository.findByItemAndRequester(
          itemId,
          requesterId,
          t,
        );
        let savedId: string;
        if (existing) {
          if (
            existing.status === RequestStatus.PENDING ||
            existing.status === RequestStatus.ACCEPTED
          ) {
            throw ApiError.Conflict(
              'Bạn đã gửi yêu cầu cho món đồ này',
              ErrorCode.ALREADY_REQUESTED,
            );
          }
          await this.giftRequestRepository.updateAtomic(
            { status: RequestStatus.PENDING },
            { where: { _id: existing._id }, transaction: t },
          );
          savedId = existing._id;
        } else {
          const created = await this.giftRequestRepository.create(
            { itemId, requesterId, status: RequestStatus.PENDING },
            { transaction: t },
          );
          savedId = created._id;
        }

        // Báo cho chủ bài biết có yêu cầu mới
        const requester = await this.userRepository.getById(requesterId);
        await this.notificationService.send(
          t,
          item.ownerId,
          NotificationType.NEW_REQUEST,
          'Có yêu cầu nhận mới',
          `${requester?.fullname ?? 'Một người dùng'} muốn nhận "${item.title}"`,
          RefType.REQUEST,
          savedId,
        );

        return savedId;
      });

      return this.giftRequestRepository.findDetailById(requestId);
    }

    /** Danh sách yêu cầu của một bài (chỉ chủ bài xem, cũ đến mới) */
    async listByItem(
      itemId: string,
      userId: string,
      query: QueryOption,
    ): Promise<PageableDto<GiftRequest>> {
      const item = await this.itemService.getItemOrFail(itemId);
      if (item.ownerId !== userId) {
        throw ApiError.Forbidden('Bạn không phải chủ bài đăng', ErrorCode.FORBIDDEN);
      }
      return this.giftRequestRepository.findPageWithDetails({ itemId }, query, [
        ['createdAt', 'ASC'],
      ]);
    }

    /** Danh sách yêu cầu do người dùng hiện tại gửi (mới nhất lên trên) */
    async listMine(requesterId: string, query: QueryOption): Promise<PageableDto<GiftRequest>> {
      return this.giftRequestRepository.findPageWithDetails({ requesterId }, query, [
        ['createdAt', 'DESC'],
      ]);
    }

    /** Chi tiết một yêu cầu (chỉ chủ bài hoặc người gửi được xem) */
    async getDetail(id: string, userId: string): Promise<GiftRequest> {
      const request = await this.giftRequestRepository.findDetailById(id);
      if (!request) {
        throw ApiError.NotFound('Không tìm thấy yêu cầu', ErrorCode.NOT_FOUND);
      }
      const isRequester = request.requesterId === userId;
      const isOwner = request.item?.ownerId === userId;
      if (!isRequester && !isOwner) {
        throw ApiError.Forbidden('Bạn không có quyền xem yêu cầu này', ErrorCode.FORBIDDEN);
      }
      return request;
    }
  }