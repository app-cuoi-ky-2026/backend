import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ItemLockService } from '@/modules/item-lock/services/item-lock.service';
import { Op, Transaction, WhereOptions } from 'sequelize';
import { ApiError } from '@Common/exceptions/api-error';
import { PageableDto } from '@Common/dto/pageable.dto';
import { QueryOption } from '@Common/pipe/query-option.interface';
import { ErrorCode } from '@/modules/item/common/constant';
import { generateObjectId } from '@Common/constants/base.constant';
import { NotificationService } from '@/modules/notification/services/notification.service';
import {
  NotificationType,
  RefType,
} from '@/modules/notification/common/constant';
import {
  CreateTxnParams,
  Txn,
  TxnActions,
} from '../entities/transaction.entity';
import { txnConfig } from '../common/txn-config';
import {
  CancelStatus,
  TxnItemRole,
  TxnLogAction,
  TxnStatus,
} from '../common/constant';
import { TransactionModel } from '../models/transaction.model';
import { TransactionItemModel } from '../models/transaction-item.model';
import { TransactionLogModel } from '../models/transaction-log.model';
import { TransactionRepository } from '../repositories/transaction.repository';

/**
 * Dịch vụ giao dịch (tài liệu chuẩn chung mục 8.1), Thành viên 4 phụ trách.
 * Mọi thay đổi trạng thái chạy trong transaction Sequelize và khóa dòng giao dịch bằng FOR UPDATE.
 */
@Injectable()
export class TransactionService {
  private readonly logger = new Logger(TransactionService.name);

  constructor(
    private readonly repo: TransactionRepository,
    private readonly notifications: NotificationService,
    private readonly itemLock: ItemLockService,
    @InjectConnection() private readonly sequelize: Sequelize,
  ) {}

  /** Khóa dòng giao dịch, trả 404 nếu không có và 403 nếu người gọi không phải A hay B */
  private async loadForUpdate(
    t: Transaction,
    id: string,
    userId: string,
  ): Promise<TransactionModel> {
    const txn = await this.repo.lockById(id, t);
    if (!txn)
      throw ApiError.NotFound('Không tìm thấy giao dịch', ErrorCode.NOT_FOUND);
    if (txn.ownerId !== userId && txn.counterpartId !== userId) {
      throw ApiError.Forbidden(
        'Bạn không thuộc giao dịch này',
        ErrorCode.FORBIDDEN,
      );
    }
    return txn;
  }

  private async itemIdsOf(t: Transaction, txnId: string): Promise<string[]> {
    const rows = await TransactionItemModel.findAll({
      where: { transactionId: txnId },
      transaction: t,
    });
    return rows.map((r) => r.itemId);
  }

  private async notifyBoth(
    t: Transaction,
    txn: TransactionModel,
    type: NotificationType,
    title: string,
    content: string,
  ): Promise<void> {
    for (const userId of [txn.ownerId, txn.counterpartId]) {
      await this.notifications.send(
        t,
        userId,
        type,
        title,
        content,
        RefType.TXN,
        txn._id,
      );
    }
  }

  /** Hoàn thành giao dịch; người dùng và cron dùng chung */
  private async completeInTransaction(
    t: Transaction,
    txn: TransactionModel,
    actorId: string | null,
  ): Promise<void> {
    const from = txn.status;
    await txn.update(
      {
        status: TxnStatus.COMPLETED,
        completedAt: new Date(),
        cancelStatus: CancelStatus.NONE,
      },
      { transaction: t },
    );
    await this.itemLock.markCompleted(t, await this.itemIdsOf(t, txn._id));
    await this.writeLog(
      t,
      txn._id,
      from,
      TxnStatus.COMPLETED,
      actorId,
      TxnLogAction.COMPLETED,
    );
    await this.notifyBoth(
      t,
      txn,
      NotificationType.TXN_COMPLETED,
      'Giao dịch hoàn thành',
      'Giao dịch đã hoàn thành, bài đăng liên quan đã được gỡ khỏi danh sách.',
    );
  }

  /** Hủy giao dịch và mở khóa món đồ; người dùng và cron dùng chung */
  private async cancelInTransaction(
    t: Transaction,
    txn: TransactionModel,
    actorId: string | null,
  ): Promise<void> {
    const from = txn.status;
    await txn.update(
      { status: TxnStatus.CANCELLED, cancelledAt: new Date() },
      { transaction: t },
    );
    await this.itemLock.markUnlocked(t, await this.itemIdsOf(t, txn._id));
    await this.writeLog(
      t,
      txn._id,
      from,
      TxnStatus.CANCELLED,
      actorId,
      TxnLogAction.CANCELLED,
    );
    await this.notifyBoth(
      t,
      txn,
      NotificationType.TXN_CANCELLED,
      'Giao dịch đã hủy',
      'Giao dịch đã hủy, các món đồ liên quan được mở khóa.',
    );
  }

  /** B gửi yêu cầu hủy trước khi bàn giao; A có 24 giờ để phản hồi */
  async requestCancel(id: string, userId: string): Promise<Txn> {
    await this.sequelize.transaction(async (t) => {
      const txn = await this.loadForUpdate(t, id, userId);
      if (txn.counterpartId !== userId)
        throw ApiError.Forbidden(
          'Chỉ người nhận mới được xin hủy',
          ErrorCode.FORBIDDEN,
        );
      if (
        txn.status !== TxnStatus.WAITING_HANDOVER ||
        txn.cancelStatus === CancelStatus.REQUESTED
      ) {
        throw ApiError.Conflict(
          'Không thể gửi yêu cầu hủy lúc này',
          ErrorCode.INVALID_STATE,
        );
      }
      await txn.update(
        {
          cancelStatus: CancelStatus.REQUESTED,
          cancelRequestedBy: userId,
          cancelRequestedAt: new Date(),
        },
        { transaction: t },
      );
      await this.writeLog(
        t,
        txn._id,
        txn.status,
        txn.status,
        userId,
        TxnLogAction.CANCEL_REQUESTED,
      );
      await this.notifications.send(
        t,
        txn.ownerId,
        NotificationType.CANCEL_REQUESTED,
        'Có yêu cầu hủy giao dịch',
        'Đối phương muốn hủy giao dịch. Bạn có 24 giờ để phản hồi, quá hạn hệ thống tự chấp nhận.',
        RefType.TXN,
        txn._id,
      );
    });
    return this.getDetail(id, userId);
  }

  /** A chấp nhận (hủy giao dịch) hoặc từ chối yêu cầu hủy của B */
  async respondCancel(
    id: string,
    userId: string,
    accept: boolean,
  ): Promise<Txn> {
    await this.sequelize.transaction(async (t) => {
      const txn = await this.loadForUpdate(t, id, userId);
      if (txn.ownerId !== userId)
        throw ApiError.Forbidden(
          'Chỉ người đăng mới được phản hồi yêu cầu hủy',
          ErrorCode.FORBIDDEN,
        );
      if (
        txn.status !== TxnStatus.WAITING_HANDOVER ||
        txn.cancelStatus !== CancelStatus.REQUESTED
      ) {
        throw ApiError.Conflict(
          'Không có yêu cầu hủy để phản hồi',
          ErrorCode.INVALID_STATE,
        );
      }
      if (accept) {
        await this.cancelInTransaction(t, txn, userId);
        await this.notifications.send(
          t,
          txn.counterpartId,
          NotificationType.CANCEL_ACCEPTED,
          'Yêu cầu hủy được chấp nhận',
          'Người đăng đã chấp nhận hủy giao dịch.',
          RefType.TXN,
          txn._id,
        );
      } else {
        await txn.update(
          { cancelStatus: CancelStatus.REJECTED },
          { transaction: t },
        );
        await this.writeLog(
          t,
          txn._id,
          txn.status,
          txn.status,
          userId,
          TxnLogAction.CANCEL_REJECTED,
        );
        await this.notifications.send(
          t,
          txn.counterpartId,
          NotificationType.CANCEL_REJECTED,
          'Yêu cầu hủy bị từ chối',
          'Người đăng đã từ chối hủy giao dịch.',
          RefType.TXN,
          txn._id,
        );
      }
    });
    return this.getDetail(id, userId);
  }

  /** A hủy ngay khi chính A đã báo đến và đã chờ đủ thời gian mà B chưa xuất hiện */
  async cancelDirect(id: string, userId: string): Promise<Txn> {
    await this.sequelize.transaction(async (t) => {
      const txn = await this.loadForUpdate(t, id, userId);
      if (txn.ownerId !== userId)
        throw ApiError.Forbidden(
          'Chỉ người đăng mới được hủy trực tiếp',
          ErrorCode.FORBIDDEN,
        );
      if (txn.arrivedUserId && txn.arrivedUserId !== userId) {
        throw ApiError.Forbidden(
          'Đối phương mới là người báo đã đến',
          ErrorCode.FORBIDDEN,
        );
      }
      const dueAt = txn.arrivedAt
        ? new Date(txn.arrivedAt).getTime() + txnConfig().arriveWaitMs
        : Infinity;
      if (txn.status !== TxnStatus.WAITING_HANDOVER || Date.now() < dueAt) {
        throw ApiError.Conflict(
          'Chưa thể hủy trực tiếp lúc này',
          ErrorCode.INVALID_STATE,
        );
      }
      await this.cancelInTransaction(t, txn, userId);
    });
    return this.getDetail(id, userId);
  }

  /** Mỗi giao dịch quá hạn chạy trong transaction riêng: một giao dịch lỗi chỉ ghi log, không chặn các giao dịch khác */
  private async expireEach(
    ids: string[],
    apply: (t: Transaction, txn: TransactionModel) => Promise<boolean>,
  ): Promise<number> {
    let done = 0;
    for (const id of ids) {
      try {
        const ok = await this.sequelize.transaction(async (t) => {
          const txn = await this.repo.lockById(id, t);
          return txn ? apply(t, txn) : false;
        });
        if (ok) done++;
      } catch (err) {
        this.logger.error(
          `Xử lý hết hạn giao dịch ${id} thất bại: ${err instanceof Error ? err.message : err}`,
        );
      }
    }
    return done;
  }

  /** Xử lý giao dịch quá hạn (cron gọi mỗi phút); kiểm tra lại điều kiện sau khi khóa dòng vì người dùng có thể vừa thao tác */
  async runExpiry(
    now: Date = new Date(),
  ): Promise<{
    cancelAccepted: number;
    noShowCancelled: number;
    autoCompleted: number;
  }> {
    const cfg = txnConfig();
    const before = (ms: number) => new Date(now.getTime() - ms);
    const ids = async (where: WhereOptions) =>
      (await TransactionModel.findAll({ where, attributes: ['_id'] })).map(
        (r) => r._id,
      );

    // 1. A không phản hồi yêu cầu hủy trong hạn: tự chấp nhận hủy
    const cancelAccepted = await this.expireEach(
      await ids({
        status: TxnStatus.WAITING_HANDOVER,
        cancelStatus: CancelStatus.REQUESTED,
        cancelRequestedAt: { [Op.lte]: before(cfg.cancelAutoMs) },
      }),
      async (t, txn) => {
        const due =
          txn.cancelRequestedAt &&
          txn.cancelRequestedAt.getTime() <= before(cfg.cancelAutoMs).getTime();
        if (
          txn.status !== TxnStatus.WAITING_HANDOVER ||
          txn.cancelStatus !== CancelStatus.REQUESTED ||
          !due
        )
          return false;
        await this.cancelInTransaction(t, txn, null);
        await this.notifications.send(
          t,
          txn.counterpartId,
          NotificationType.CANCEL_ACCEPTED,
          'Yêu cầu hủy được chấp nhận',
          'Người đăng không phản hồi trong hạn nên hệ thống tự chấp nhận hủy giao dịch.',
          RefType.TXN,
          txn._id,
        );
        return true;
      },
    );

    // 2. Có người báo đã đến nhưng bên kia không xuất hiện quá thời gian chờ: tự hủy
    const noShowCancelled = await this.expireEach(
      await ids({
        status: TxnStatus.WAITING_HANDOVER,
        cancelStatus: { [Op.ne]: CancelStatus.REQUESTED },
        arrivedAt: { [Op.lte]: before(cfg.arriveWaitMs) },
      }),
      async (t, txn) => {
        const due =
          txn.arrivedAt &&
          txn.arrivedAt.getTime() <= before(cfg.arriveWaitMs).getTime();
        if (
          txn.status !== TxnStatus.WAITING_HANDOVER ||
          txn.cancelStatus === CancelStatus.REQUESTED ||
          !due
        )
          return false;
        await this.cancelInTransaction(t, txn, null);
        return true;
      },
    );

    // 3. Một bên đã xác nhận mà bên kia im lặng quá hạn: tự hoàn thành
    const autoCompleted = await this.expireEach(
      await ids({
        status: TxnStatus.WAITING_CONFIRM,
        firstConfirmedAt: { [Op.lte]: before(cfg.confirmAutoMs) },
      }),
      async (t, txn) => {
        const due =
          txn.firstConfirmedAt &&
          txn.firstConfirmedAt.getTime() <= before(cfg.confirmAutoMs).getTime();
        if (txn.status !== TxnStatus.WAITING_CONFIRM || !due) return false;
        await this.completeInTransaction(t, txn, null);
        return true;
      },
    );
    return { cancelAccepted, noShowCancelled, autoCompleted };
  }

  /** Một bên báo đã đến điểm hẹn (chỉ ghi nhận người báo trước; bên kia báo sau bị 409) */
  async arrived(id: string, userId: string): Promise<Txn> {
    await this.sequelize.transaction(async (t) => {
      const txn = await this.loadForUpdate(t, id, userId);
      if (txn.status !== TxnStatus.WAITING_HANDOVER || txn.arrivedAt) {
        throw ApiError.Conflict(
          'Không thể báo đã đến lúc này',
          ErrorCode.INVALID_STATE,
        );
      }
      await txn.update(
        { arrivedAt: new Date(), arrivedUserId: userId },
        { transaction: t },
      );
      await this.writeLog(
        t,
        txn._id,
        txn.status,
        txn.status,
        userId,
        TxnLogAction.ARRIVED,
      );
    });
    return this.getDetail(id, userId);
  }

  /** Xác nhận đã bàn giao: bên đầu tiên chuyển sang WAITING_CONFIRM, bên thứ hai hoàn thành giao dịch */
  async confirm(id: string, userId: string): Promise<Txn> {
    await this.sequelize.transaction(async (t) => {
      const txn = await this.loadForUpdate(t, id, userId);
      const isA = txn.ownerId === userId;
      if (
        txn.status !== TxnStatus.WAITING_HANDOVER &&
        txn.status !== TxnStatus.WAITING_CONFIRM
      ) {
        throw ApiError.Conflict(
          'Giao dịch không còn ở trạng thái xác nhận được',
          ErrorCode.INVALID_STATE,
        );
      }
      if (isA ? txn.ownerConfirmedAt : txn.counterpartConfirmedAt) {
        throw ApiError.Conflict('Bạn đã xác nhận rồi', ErrorCode.INVALID_STATE);
      }
      const now = new Date();
      const otherConfirmed = isA
        ? txn.counterpartConfirmedAt
        : txn.ownerConfirmedAt;
      const from = txn.status;
      await txn.update(
        {
          [isA ? 'ownerConfirmedAt' : 'counterpartConfirmedAt']: now,
          // Bàn giao thực tế đã xảy ra nên yêu cầu hủy đang chờ (nếu có) không còn hiệu lực
          ...(txn.cancelStatus === CancelStatus.REQUESTED
            ? { cancelStatus: CancelStatus.NONE }
            : {}),
          ...(otherConfirmed
            ? {}
            : { firstConfirmedAt: now, status: TxnStatus.WAITING_CONFIRM }),
        },
        { transaction: t },
      );
      await this.writeLog(
        t,
        txn._id,
        from,
        otherConfirmed ? from : TxnStatus.WAITING_CONFIRM,
        userId,
        TxnLogAction.CONFIRMED,
      );
      if (otherConfirmed) {
        await this.completeInTransaction(t, txn, userId);
      } else {
        const other = isA ? txn.counterpartId : txn.ownerId;
        await this.notifications.send(
          t,
          other,
          NotificationType.COMPLETE_CONFIRMED,
          'Đối phương đã xác nhận',
          'Đối phương đã xác nhận bàn giao. Hãy xác nhận trong 24 giờ, quá hạn họ được quyền hoàn tất giao dịch.',
          RefType.TXN,
          txn._id,
        );
      }
    });
    return this.getDetail(id, userId);
  }

  private async writeLog(
    t: Transaction,
    transactionId: string,
    fromStatus: string | null,
    toStatus: string,
    actorId: string | null,
    action: TxnLogAction,
  ): Promise<void> {
    await TransactionLogModel.create(
      { transactionId, fromStatus, toStatus, actorId, action },
      { transaction: t },
    );
  }

  /** Danh sách giao dịch có tôi là A hoặc B, mới nhất trước, lọc theo trạng thái nếu có */
  async list(
    userId: string,
    query: QueryOption,
    status?: TxnStatus,
  ): Promise<PageableDto<Txn>> {
    const where = {
      [Op.or]: [{ ownerId: userId }, { counterpartId: userId }],
      ...(status ? { status } : {}),
    };
    return this.repo.findPageWithDetails(where, query);
  }

  /** Chi tiết giao dịch (chỉ hai bên), kèm số điện thoại đối phương, cờ nút bấm và hạn kế tiếp */
  async getDetail(id: string, userId: string): Promise<Txn> {
    const txn = await this.repo.findDetailById(id);
    if (!txn)
      throw ApiError.NotFound('Không tìm thấy giao dịch', ErrorCode.NOT_FOUND);
    if (txn.ownerId !== userId && txn.counterpartId !== userId) {
      throw ApiError.Forbidden(
        'Bạn không thuộc giao dịch này',
        ErrorCode.FORBIDDEN,
      );
    }
    txn.actions = this.buildActions(txn, userId);
    txn.deadlineAt = this.computeDeadline(txn);
    return txn;
  }

  /** Tính các nút người xem được bấm (A = chủ bài, B = người nhận hoặc người đề xuất) */
  buildActions(txn: Txn, userId: string, now: Date = new Date()): TxnActions {
    const isA = txn.ownerId === userId;
    const isB = txn.counterpartId === userId;
    const handover = txn.status === TxnStatus.WAITING_HANDOVER;
    const open = handover || txn.status === TxnStatus.WAITING_CONFIRM;
    const myConfirmed = Boolean(
      isA ? txn.ownerConfirmedAt : isB ? txn.counterpartConfirmedAt : null,
    );
    const waited = txn.arrivedAt
      ? now.getTime() >=
        new Date(txn.arrivedAt).getTime() + txnConfig().arriveWaitMs
      : false;
    return {
      canArrive: handover && !txn.arrivedAt,
      canConfirm: open && !myConfirmed,
      canRequestCancel:
        isB && handover && txn.cancelStatus !== CancelStatus.REQUESTED,
      canRespondCancel:
        isA && handover && txn.cancelStatus === CancelStatus.REQUESTED,
      canCancelDirect:
        isA && handover && txn.arrivedUserId === userId && waited,
      myConfirmed,
    };
  }

  /** Hạn tự động kế tiếp (hủy, xác nhận, chờ đối phương đến), null nếu không có */
  computeDeadline(txn: Txn): Date | null {
    const cfg = txnConfig();
    const at = (d: Date | string | null | undefined, ms: number) =>
      d ? new Date(new Date(d).getTime() + ms) : null;
    if (txn.status === TxnStatus.WAITING_CONFIRM)
      return at(txn.firstConfirmedAt, cfg.confirmAutoMs);
    if (txn.status === TxnStatus.WAITING_HANDOVER) {
      if (txn.cancelStatus === CancelStatus.REQUESTED)
        return at(txn.cancelRequestedAt, cfg.cancelAutoMs);
      return at(txn.arrivedAt, cfg.arriveWaitMs);
    }
    return null;
  }

  /** Tạo giao dịch trạng thái WAITING_HANDOVER trong transaction đang mở (TV2, TV3 gọi khi chấp nhận) */
  async createInTransaction(t: Transaction, p: CreateTxnParams): Promise<Txn> {
    const row = await TransactionModel.create(
      {
        _id: generateObjectId(),
        type: p.type,
        sourceId: p.sourceId,
        ownerId: p.ownerId,
        counterpartId: p.counterpartId,
        status: TxnStatus.WAITING_HANDOVER,
        cancelStatus: CancelStatus.NONE,
      },
      { transaction: t },
    );
    // Phần tử đầu là món của A (X), phần tử sau là món của B (Y)
    for (const [i, itemId] of p.itemIds.entries()) {
      await TransactionItemModel.create(
        {
          transactionId: row._id,
          itemId,
          role: i === 0 ? TxnItemRole.OWNER_ITEM : TxnItemRole.COUNTERPART_ITEM,
        },
        { transaction: t },
      );
    }
    await this.writeLog(
      t,
      row._id,
      null,
      TxnStatus.WAITING_HANDOVER,
      p.ownerId,
      TxnLogAction.CREATED,
    );
    for (const userId of [p.ownerId, p.counterpartId]) {
      await this.notifications.send(
        t,
        userId,
        NotificationType.TXN_CREATED,
        'Giao dịch mới',
        'Giao dịch đã được tạo, hãy liên hệ nhau để thống nhất thời gian và địa điểm bàn giao.',
        RefType.TXN,
        row._id,
      );
    }
    return row.toJSON() as Txn;
  }
}
