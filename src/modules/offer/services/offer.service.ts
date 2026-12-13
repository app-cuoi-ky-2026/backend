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
import { TransactionService } from '@/modules/transaction/services/transaction.service';
import { Txn } from '@/modules/transaction/entities/transaction.entity';
import { NotificationService } from '@/modules/notification/services/notification.service';
import { NotificationType, RefType } from '@/modules/notification/common/constant';
import { Offer } from '../entities/offer.entity';
import { OfferModel } from '../models/offer.model';
import { OfferRepository } from '../repositories/offer.repository';
import { CreateOfferDto } from '../dto/create-offer.dto';
import { OfferStatus } from '../common/constant';

export interface AcceptOfferResult {
  offer: Offer;
  transaction: Txn;
}

// Nghiệp vụ đề xuất trao đổi: gửi, xem, chấp nhận khóa 2 món X-Y, từ chối và rút đề xuất
@Injectable()
export class OfferService extends BaseService<Offer> {
  constructor(
    private readonly offerRepository: OfferRepository,
    private readonly itemService: ItemService,
    private readonly itemLockService: ItemLockService,
    private readonly transactionService: TransactionService,
    private readonly notificationService: NotificationService,
    @InjectConnection() private readonly sequelize: Sequelize,
  ) {
    super(offerRepository);
  }

  /** Gửi đề xuất đổi món Y (của mình) lấy món X (của người khác) trong transaction có khóa dòng */
  async createOffer(
    itemXId: string,
    offererId: string,
    dto: CreateOfferDto,
  ): Promise<Offer> {
    const { itemYId } = dto;
    const offerId = await this.sequelize.transaction(async (t) => {
      // Kiểm tra 2 bài đăng có tồn tại trước để trả đúng 404 nếu sai mã
      await this.itemService.getItemOrFail(itemXId, t);
      await this.itemService.getItemOrFail(itemYId, t);

      // Khóa dòng đồng thời X và Y theo thứ tự _id (chống deadlock) và yêu cầu cả hai còn AVAILABLE
      const lockedItems = await this.itemLockService.lockAndRequireAvailable(t, [
        itemXId,
        itemYId,
      ]);
      const itemX = lockedItems.find((it) => it._id === itemXId);
      const itemY = lockedItems.find((it) => it._id === itemYId);

      // Kiểm tra quyền sở hữu: X phải của người khác, Y phải của chính người đề xuất
      if (itemX.ownerId === offererId) {
        throw ApiError.Conflict(
          'Bạn không thể đề xuất trao đổi món đồ của chính mình',
          ErrorCode.OWN_ITEM,
        );
      }
      if (itemY.ownerId !== offererId) {
        throw ApiError.Forbidden(
          'Món đồ đem đi đổi phải thuộc quyền sở hữu của bạn',
          ErrorCode.FORBIDDEN,
        );
      }

      // Cả món X và món Y đều bắt buộc là bài đăng hình thức TRADE
      if (itemX.type !== ItemType.TRADE || itemY.type !== ItemType.TRADE) {
        throw ApiError.Conflict(
          'Chỉ có thể trao đổi giữa hai món đồ ở hình thức trao đổi',
          ErrorCode.INVALID_STATE,
        );
      }

      // Kiểm tra cặp duy nhất (itemXId, offererId): đang PENDING/ACCEPTED thì chặn, còn lại cho gửi lại
      const existing = await this.offerRepository.findByItemXAndOfferer(
        itemXId,
        offererId,
        t,
      );
      let savedOfferId: string;
      if (existing) {
        if (
          existing.status === OfferStatus.PENDING ||
          existing.status === OfferStatus.ACCEPTED
        ) {
          throw ApiError.Conflict(
            'Bạn đã gửi đề xuất cho món đồ này',
            ErrorCode.ALREADY_REQUESTED,
          );
        }
        await this.offerRepository.updateAtomic(
          { itemYId, status: OfferStatus.PENDING },
          { where: { _id: existing._id }, transaction: t },
        );
        savedOfferId = existing._id;
      } else {
        const created = await this.offerRepository.create(
          { itemXId, itemYId, offererId, status: OfferStatus.PENDING },
          { transaction: t },
        );
        savedOfferId = created._id;
      }

      // Gửi thông báo cho chủ bài đăng X
      await this.notificationService.send(
        t,
        itemX.ownerId,
        NotificationType.NEW_OFFER,
        'Đề xuất trao đổi mới',
        `Bạn nhận được đề xuất đổi "${itemY.title}" lấy "${itemX.title}"`,
        RefType.OFFER,
        savedOfferId,
      );

      return savedOfferId;
    });

    return this.offerRepository.findDetailById(offerId);
  }

  /** Danh sách đề xuất gửi tới bài đăng X (chỉ chủ bài X xem, sắp từ cũ đến mới) */
  async listByItemX(
    itemXId: string,
    userId: string,
    query: QueryOption,
  ): Promise<PageableDto<Offer>> {
    const itemX = await this.itemService.getItemOrFail(itemXId);
    if (itemX.ownerId !== userId) {
      throw ApiError.Forbidden(
        'Bạn không phải chủ bài đăng',
        ErrorCode.FORBIDDEN,
      );
    }
    return this.offerRepository.findPageWithDetails(
      { itemXId },
      query,
      [['createdAt', 'ASC']],
    );
  }

  /** Danh sách đề xuất do người dùng hiện tại gửi đi (mới nhất lên trên) */
  async listMine(
    offererId: string,
    query: QueryOption,
  ): Promise<PageableDto<Offer>> {
    return this.offerRepository.findPageWithDetails(
      { offererId },
      query,
      [['createdAt', 'DESC']],
    );
  }

  /** Chi tiết một đề xuất (chỉ chủ bài X hoặc người gửi đề xuất được xem) */
  async getDetail(offerId: string, userId: string): Promise<Offer> {
    const offer = await this.offerRepository.findDetailById(offerId);
    if (!offer) {
      throw ApiError.NotFound(
        'Không tìm thấy đề xuất trao đổi',
        ErrorCode.NOT_FOUND,
      );
    }
    const isOfferer = offer.offererId === userId;
    const isOwnerX = offer.itemX?.ownerId === userId;
    if (!isOfferer && !isOwnerX) {
      throw ApiError.Forbidden(
        'Bạn không có quyền xem đề xuất này',
        ErrorCode.FORBIDDEN,
      );
    }
    return offer;
  }

  /** Chấp nhận đề xuất: khóa đồng thời X và Y, vô hiệu đề xuất trùng, tạo giao dịch và gửi thông báo */
  async acceptOffer(offerId: string, userId: string): Promise<AcceptOfferResult> {
    const transaction = await this.sequelize.transaction(async (t) => {
      // Đọc nhanh đề xuất để lấy itemXId, itemYId trước khi khóa theo thứ tự chuẩn (item -> offer)
      const snapshot = await OfferModel.findByPk(offerId, { transaction: t });
      if (!snapshot) {
        throw ApiError.NotFound(
          'Không tìm thấy đề xuất trao đổi',
          ErrorCode.NOT_FOUND,
        );
      }

      // Kiểm tra đúng chủ bài X trước khi khóa vật phẩm
      const itemXCheck = await this.itemService.getItemOrFail(
        snapshot.itemXId,
        t,
      );
      if (itemXCheck.ownerId !== userId) {
        throw ApiError.Forbidden(
          'Chỉ chủ bài đăng mới có quyền chấp nhận đề xuất',
          ErrorCode.FORBIDDEN,
        );
      }
      if (snapshot.status !== OfferStatus.PENDING) {
        throw ApiError.Conflict(
          'Đề xuất không ở trạng thái đang chờ',
          ErrorCode.INVALID_STATE,
        );
      }

      // Bước khóa 1: luôn khóa 2 món X và Y theo thứ tự _id trước để tránh deadlock giữa các lệnh accept đồng thời
      const lockedItems = await this.itemLockService.lockAndRequireAvailable(t, [
        snapshot.itemXId,
        snapshot.itemYId,
      ]);
      const itemX = lockedItems.find((it) => it._id === snapshot.itemXId);
      const itemY = lockedItems.find((it) => it._id === snapshot.itemYId);

      // Bước khóa 2: khóa dòng đề xuất và kiểm tra lại trạng thái phòng trường hợp người gửi vừa rút
      const offerRow = await this.offerRepository.lockById(offerId, t);
      if (!offerRow || offerRow.status !== OfferStatus.PENDING) {
        throw ApiError.Conflict(
          'Đề xuất không còn ở trạng thái đang chờ',
          ErrorCode.INVALID_STATE,
        );
      }

      // Chuyển cả hai món X và Y sang LOCKED và đánh dấu đề xuất là ACCEPTED
      await this.itemLockService.markLocked(t, [itemX._id, itemY._id]);
      await offerRow.update({ status: OfferStatus.ACCEPTED }, { transaction: t });

      // Chuyển toàn bộ đề xuất PENDING khác dính tới X hoặc Y sang INVALID
      const competingOffers = await this.offerRepository.findPendingByItems(
        [itemX._id, itemY._id],
        offerRow._id,
        t,
      );
      await this.offerRepository.updateStatusByIds(
        competingOffers.map((o) => o._id),
        OfferStatus.INVALID,
        t,
      );

      // Gọi dịch vụ dùng chung của Tùng Dương để tạo giao dịch ở trạng thái WAITING_HANDOVER
      const createdTxn = await this.transactionService.createInTransaction(t, {
        type: ItemType.TRADE,
        sourceId: offerRow._id,
        ownerId: itemX.ownerId,
        counterpartId: offerRow.offererId,
        itemIds: [itemX._id, itemY._id],
      });

      // Thông báo cho người có đề xuất được chấp nhận
      await this.notificationService.send(
        t,
        offerRow.offererId,
        NotificationType.OFFER_ACCEPTED,
        'Đề xuất trao đổi được chấp nhận',
        `Đề xuất đổi "${itemY.title}" lấy "${itemX.title}" đã được chấp nhận`,
        RefType.TXN,
        createdTxn._id,
      );

      // Thông báo cho những người có đề xuất khác bị chuyển sang INVALID
      for (const comp of competingOffers) {
        await this.notificationService.send(
          t,
          comp.offererId,
          NotificationType.OFFER_REJECTED,
          'Đề xuất không còn hiệu lực',
          'Món đồ trong đề xuất trao đổi của bạn đã được chấp nhận ở giao dịch khác',
          RefType.OFFER,
          comp._id,
        );
      }

      return createdTxn;
    });

    const offer = await this.offerRepository.findDetailById(offerId);
    return { offer, transaction };
  }

  /** Chủ bài X từ chối một đề xuất đang PENDING */
  async rejectOffer(offerId: string, userId: string): Promise<Offer> {
    await this.sequelize.transaction(async (t) => {
      const offerRow = await this.offerRepository.lockById(offerId, t);
      if (!offerRow) {
        throw ApiError.NotFound(
          'Không tìm thấy đề xuất trao đổi',
          ErrorCode.NOT_FOUND,
        );
      }
      const itemX = await this.itemService.getItemOrFail(offerRow.itemXId, t);
      if (itemX.ownerId !== userId) {
        throw ApiError.Forbidden(
          'Chỉ chủ bài đăng mới có quyền từ chối đề xuất',
          ErrorCode.FORBIDDEN,
        );
      }
      if (offerRow.status !== OfferStatus.PENDING) {
        throw ApiError.Conflict(
          'Đề xuất không ở trạng thái đang chờ',
          ErrorCode.INVALID_STATE,
        );
      }

      await offerRow.update({ status: OfferStatus.REJECTED }, { transaction: t });
      await this.notificationService.send(
        t,
        offerRow.offererId,
        NotificationType.OFFER_REJECTED,
        'Đề xuất trao đổi bị từ chối',
        `Đề xuất trao đổi cho "${itemX.title}" đã bị từ chối`,
        RefType.OFFER,
        offerRow._id,
      );
    });

    return this.offerRepository.findDetailById(offerId);
  }

  /** Người gửi tự rút đề xuất đang PENDING của mình */
  async withdrawOffer(offerId: string, userId: string): Promise<Offer> {
    await this.sequelize.transaction(async (t) => {
      const offerRow = await this.offerRepository.lockById(offerId, t);
      if (!offerRow) {
        throw ApiError.NotFound(
          'Không tìm thấy đề xuất trao đổi',
          ErrorCode.NOT_FOUND,
        );
      }
      if (offerRow.offererId !== userId) {
        throw ApiError.Forbidden(
          'Chỉ người gửi mới có quyền rút đề xuất',
          ErrorCode.FORBIDDEN,
        );
      }
      if (offerRow.status !== OfferStatus.PENDING) {
        throw ApiError.Conflict(
          'Đề xuất không ở trạng thái đang chờ',
          ErrorCode.INVALID_STATE,
        );
      }

      await offerRow.update(
        { status: OfferStatus.WITHDRAWN },
        { transaction: t },
      );
      const itemX = await this.itemService.getItemOrFail(offerRow.itemXId, t);
      await this.notificationService.send(
        t,
        itemX.ownerId,
        NotificationType.OFFER_WITHDRAWN,
        'Đề xuất trao đổi đã được rút',
        `Một đề xuất trao đổi cho "${itemX.title}" đã được người gửi rút lại`,
        RefType.OFFER,
        offerRow._id,
      );
    });

    return this.offerRepository.findDetailById(offerId);
  }
}
