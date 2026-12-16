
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
    import { TransactionService } from '@/modules/transaction/services/transaction.service';
  import { Txn } from '@/modules/transaction/entities/transaction.entity';
  import { GiftRequestModel } from '../models/gift-request.model';

   export interface AcceptRequestResult {
    request: GiftRequest;
    transaction: Txn;
  }

  // Nghiệp vụ yêu cầu nhận đồ: gửi, xem, (B4: chấp nhận, từ chối, rút)
  @Injectable()
  export class GiftRequestService extends BaseService<GiftRequest> {
    constructor(
      private readonly giftRequestRepository: GiftRequestRepository,
      private readonly itemService: ItemService,
      private readonly itemLockService: ItemLockService,
      private readonly transactionService: TransactionService,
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

    /** Chủ bài chấp nhận một yêu cầu: khóa món đồ, từ chối các yêu cầu còn lại, tạo giao dịch, gửi thông báo */
    async acceptRequest(requestId: string, userId: string): Promise<AcceptRequestResult> {
      const transaction = await this.sequelize.transaction(async (t) => {
        // Đọc nhanh yêu cầu để lấy itemId trước khi khóa theo thứ tự chuẩn (món đồ rồi mới tới yêu cầu)
        const snapshot = await GiftRequestModel.findByPk(requestId, { transaction: t });
        if (!snapshot) {
          throw ApiError.NotFound('Không tìm thấy yêu cầu', ErrorCode.NOT_FOUND);
        }
        const itemCheck = await this.itemService.getItemOrFail(snapshot.itemId, t);
        if (itemCheck.ownerId !== userId) {
          throw ApiError.Forbidden(
            'Chỉ chủ bài đăng mới có quyền chấp nhận yêu cầu',
            ErrorCode.FORBIDDEN,
          );
        }
        if (snapshot.status !== RequestStatus.PENDING) {
          throw ApiError.Conflict(
            'Yêu cầu không ở trạng thái đang chờ',
            ErrorCode.INVALID_STATE,
          );
        }

        // Bước khóa 1: khóa dòng món đồ và yêu cầu còn AVAILABLE
        const [item] = await this.itemLockService.lockAndRequireAvailable(t, [snapshot.itemId]);

        // Bước khóa 2: khóa dòng yêu cầu, kiểm tra lại phòng người gửi vừa rút
        const row = await this.giftRequestRepository.lockById(requestId, t);
        if (!row || row.status !== RequestStatus.PENDING) {
          throw ApiError.Conflict(
            'Yêu cầu không còn ở trạng thái đang chờ',
            ErrorCode.INVALID_STATE,
          );
        }

        // Khóa món đồ và đánh dấu yêu cầu được chọn
        await this.itemLockService.markLocked(t, [item._id]);
        await row.update({ status: RequestStatus.ACCEPTED }, { transaction: t });

        // Từ chối tự động các yêu cầu còn đang chờ của cùng món
        const others = await this.giftRequestRepository.findPendingByItem(item._id, row._id, t);
        await this.giftRequestRepository.updateStatusByIds(
          others.map((o) => o._id),
          RequestStatus.REJECTED,
          t,
        );

        // Tạo giao dịch ở trạng thái Chờ bàn giao (qua dịch vụ dùng chung của TV4)
        const createdTxn = await this.transactionService.createInTransaction(t, {
          type: ItemType.GIVEAWAY,
          sourceId: row._id,
          ownerId: item.ownerId,
          counterpartId: row.requesterId,
          itemIds: [item._id],
        });

        // Thông báo cho người được chọn
        await this.notificationService.send(
          t,
          row.requesterId,
          NotificationType.REQUEST_ACCEPTED,
          'Yêu cầu được chấp nhận',
          `Yêu cầu nhận "${item.title}" đã được chấp nhận`,
          RefType.REQUEST,
          row._id,
        );

        // Thông báo cho những người bị từ chối tự động
        for (const other of others) {
          await this.notificationService.send(
            t,
            other.requesterId,
            NotificationType.REQUEST_REJECTED,
            'Yêu cầu bị từ chối',
            `Yêu cầu nhận "${item.title}" đã bị từ chối`,
            RefType.REQUEST,
            other._id,
          );
        }

        return createdTxn;
      });

      const request = await this.giftRequestRepository.findDetailById(requestId);
      return { request, transaction };
    }

    /** Chủ bài từ chối một yêu cầu đang PENDING */
    async rejectRequest(requestId: string, userId: string): Promise<GiftRequest> {
      await this.sequelize.transaction(async (t) => {
        const row = await this.giftRequestRepository.lockById(requestId, t);
        if (!row) {
          throw ApiError.NotFound('Không tìm thấy yêu cầu', ErrorCode.NOT_FOUND);
        }
        const item = await this.itemService.getItemOrFail(row.itemId, t);
        if (item.ownerId !== userId) {
          throw ApiError.Forbidden(
            'Chỉ chủ bài đăng mới có quyền từ chối yêu cầu',
            ErrorCode.FORBIDDEN,
          );
        }
        if (row.status !== RequestStatus.PENDING) {
          throw ApiError.Conflict(
            'Yêu cầu không ở trạng thái đang chờ',
            ErrorCode.INVALID_STATE,
          );
        }

        await row.update({ status: RequestStatus.REJECTED }, { transaction: t });
        await this.notificationService.send(
          t,
          row.requesterId,
          NotificationType.REQUEST_REJECTED,
          'Yêu cầu bị từ chối',
          `Yêu cầu nhận "${item.title}" đã bị từ chối`,
          RefType.REQUEST,
          row._id,
        );
      });

      return this.giftRequestRepository.findDetailById(requestId);
    }

    /** Người gửi tự rút yêu cầu đang PENDING của mình */
    async withdrawRequest(requestId: string, userId: string): Promise<GiftRequest> {
      await this.sequelize.transaction(async (t) => {
        const row = await this.giftRequestRepository.lockById(requestId, t);
        if (!row) {
          throw ApiError.NotFound('Không tìm thấy yêu cầu', ErrorCode.NOT_FOUND);
        }
        if (row.requesterId !== userId) {
          throw ApiError.Forbidden(
            'Chỉ người gửi mới có quyền rút yêu cầu',
            ErrorCode.FORBIDDEN,
          );
        }
        if (row.status !== RequestStatus.PENDING) {
          throw ApiError.Conflict(
            'Yêu cầu không ở trạng thái đang chờ',
            ErrorCode.INVALID_STATE,
          );
        }

        await row.update({ status: RequestStatus.WITHDRAWN }, { transaction: t });
        const item = await this.itemService.getItemOrFail(row.itemId, t);
        const requester = await this.userRepository.getById(userId);
        await this.notificationService.send(
          t,
          item.ownerId,
          NotificationType.REQUEST_WITHDRAWN,
          'Người nhận đã rút yêu cầu',
          `${requester?.fullname ?? 'Một người dùng'} rút yêu cầu nhận "${item.title}"`,
          RefType.REQUEST,
          row._id,
        );
      });

      return this.giftRequestRepository.findDetailById(requestId);
    }
  }