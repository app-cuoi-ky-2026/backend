/**
 * Kịch bản kiểm thử module Giao dịch (Nguyễn Tùng Dương).
 * Chạy: npx ts-node -r tsconfig-paths/register src/modules/transaction/scripts/test-txn.ts
 * Yêu cầu: PostgreSQL và Redis đang chạy, đã chạy npm run seed (có minh@, lan@, dung@test.com).
 * Mỗi kịch bản tự tạo bài đăng tạm; dữ liệu tạm bị xóa sạch ở cuối.
 */
import { NestFactory } from '@nestjs/core';
import { Sequelize } from 'sequelize-typescript';
import { Op } from 'sequelize';
import { AppModule } from '@/app.module';
import { UserRepository } from '@/modules/user/repositories/user.repository';
import { ItemModel } from '@/modules/item/models/item.model';
import { ItemStatus, ItemType } from '@/modules/item/common/constant';
import { NotificationModel } from '@/modules/notification/models/notification.model';
import { NotificationType } from '@/modules/notification/common/constant';
import { ItemLockService } from '@/modules/item-lock/services/item-lock.service';
import { TransactionService } from '../services/transaction.service';
import { TransactionModel } from '../models/transaction.model';
import { TransactionItemModel } from '../models/transaction-item.model';
import { TransactionLogModel } from '../models/transaction-log.model';
import { ErrorCode } from '@/modules/item/common/constant';
import {
  CancelStatus,
  TxnItemRole,
  TxnLogAction,
  TxnStatus,
} from '../common/constant';

export function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(`THẤT BẠI: ${message}`);
}

export function errCode(err: any): string {
  return err?.getResponse?.()?.error || err?.response?.error || err?.message;
}

/** Chạy fn và kiểm tra nó ném lỗi có đúng mã */
export async function expectErr(
  fn: () => Promise<unknown>,
  code: string,
  what: string,
): Promise<void> {
  try {
    await fn();
  } catch (e) {
    assert(
      errCode(e) === code,
      `${what}: mã lỗi kỳ vọng ${code}, nhận ${errCode(e)}`,
    );
    return;
  }
  throw new Error(`THẤT BẠI: ${what}: phải ném lỗi ${code} nhưng không có lỗi`);
}

type Ctx = {
  svc: TransactionService;
  lock: ItemLockService;
  sequelize: Sequelize;
  minh: { _id: string; phone?: string };
  lan: { _id: string; phone?: string };
  dung: { _id: string; phone?: string };
  itemIds: string[];
  txnIds: string[];
  /** Tạo bài tạm của chủ bài, ở trạng thái đã khóa (LOCKED) như sau khi chấp nhận */
  makeItem: (
    ownerId: string,
    type: ItemType,
    locked?: boolean,
  ) => Promise<ItemModel>;
  /** Tạo giao dịch như TV2/TV3 làm khi chấp nhận: A = owner, B = counterpart */
  makeTxn: (
    ownerId: string,
    counterpartId: string,
    items: ItemModel[],
  ) => Promise<TransactionModel>;
};

const scenarios: [string, (c: Ctx) => Promise<void>][] = [];

scenarios.push([
  'Tạo giao dịch Tặng (1 món)',
  async (c) => {
    const x = await c.makeItem(c.minh._id, ItemType.GIVEAWAY);
    const txn = await c.makeTxn(c.minh._id, c.lan._id, [x]);
    const row = await TransactionModel.findByPk(txn._id);
    assert(
      row.status === TxnStatus.WAITING_HANDOVER,
      'status phải là WAITING_HANDOVER',
    );
    assert(row.cancelStatus === CancelStatus.NONE, 'cancelStatus phải là NONE');
    const items = await TransactionItemModel.findAll({
      where: { transactionId: txn._id },
    });
    assert(
      items.length === 1 && items[0].role === TxnItemRole.OWNER_ITEM,
      'Tặng phải có 1 dòng OWNER_ITEM',
    );
    const logs = await TransactionLogModel.findAll({
      where: { transactionId: txn._id },
    });
    assert(
      logs.length === 1 && logs[0].action === TxnLogAction.CREATED,
      'Phải có 1 log CREATED',
    );
    const notes = await NotificationModel.findAll({
      where: { 'metadata.refId': txn._id, type: NotificationType.TXN_CREATED },
    });
    const receivers = notes.flatMap((n) => n.userIds).sort();
    assert(
      JSON.stringify(receivers) ===
        JSON.stringify([c.minh._id, c.lan._id].sort()),
      'Cả A và B phải nhận TXN_CREATED',
    );
  },
]);

scenarios.push([
  'Tạo giao dịch Trao đổi (2 món)',
  async (c) => {
    const x = await c.makeItem(c.minh._id, ItemType.TRADE);
    const y = await c.makeItem(c.lan._id, ItemType.TRADE);
    const txn = await c.makeTxn(c.minh._id, c.lan._id, [x, y]);
    const items = await TransactionItemModel.findAll({
      where: { transactionId: txn._id },
    });
    assert(items.length === 2, 'Trao đổi phải có 2 dòng transaction_item');
    assert(
      items.find((i) => i.itemId === x._id)?.role === TxnItemRole.OWNER_ITEM,
      'X phải là OWNER_ITEM',
    );
    assert(
      items.find((i) => i.itemId === y._id)?.role ===
        TxnItemRole.COUNTERPART_ITEM,
      'Y phải là COUNTERPART_ITEM',
    );
  },
]);

scenarios.push([
  'Danh sách và chi tiết giao dịch',
  async (c) => {
    const x = await c.makeItem(c.minh._id, ItemType.GIVEAWAY);
    const txn = await c.makeTxn(c.minh._id, c.lan._id, [x]);
    const q = { page: 1, limit: 100 };
    const mineA = await c.svc.list(c.minh._id, q);
    assert(
      mineA.result.some((r) => r._id === txn._id),
      'A phải thấy giao dịch trong danh sách',
    );
    const mineB = await c.svc.list(c.lan._id, q);
    assert(
      mineB.result.some((r) => r._id === txn._id),
      'B phải thấy giao dịch trong danh sách',
    );
    const other = await c.svc.list(c.dung._id, q);
    assert(
      !other.result.some((r) => r._id === txn._id),
      'Người ngoài không được thấy giao dịch',
    );
    const completed = await c.svc.list(c.minh._id, q, TxnStatus.COMPLETED);
    assert(
      !completed.result.some((r) => r._id === txn._id),
      'Lọc COMPLETED không được có giao dịch này',
    );

    const d = await c.svc.getDetail(txn._id, c.minh._id);
    assert(
      d.items?.length === 1 && d.items[0].item?._id === x._id,
      'Chi tiết phải kèm món đồ',
    );
    assert(
      d.counterpart?.phone === c.lan.phone && d.owner?.phone === c.minh.phone,
      'Chi tiết phải có số điện thoại hai bên',
    );
    await expectErr(
      () => c.svc.getDetail(txn._id, c.dung._id),
      ErrorCode.FORBIDDEN,
      'Người ngoài xem chi tiết',
    );
    await expectErr(
      () => c.svc.getDetail('khong-ton-tai', c.minh._id),
      ErrorCode.NOT_FOUND,
      'Giao dịch không tồn tại',
    );

    const aA = c.svc.buildActions(d, c.minh._id);
    assert(
      aA.canArrive &&
        aA.canConfirm &&
        !aA.canRequestCancel &&
        !aA.canRespondCancel &&
        !aA.canCancelDirect &&
        !aA.myConfirmed,
      'Cờ của A khi mới tạo',
    );
    const aB = c.svc.buildActions(d, c.lan._id);
    assert(
      aB.canArrive &&
        aB.canConfirm &&
        aB.canRequestCancel &&
        !aB.canRespondCancel,
      'Cờ của B khi mới tạo',
    );
  },
]);

/** Đọc lại trạng thái một món đồ từ CSDL */
const itemStatus = async (id: string) => (await ItemModel.findByPk(id))!.status;
/** Số thông báo loại type của giao dịch gửi cho userId */
const countNotes = async (
  txnId: string,
  type: NotificationType,
  userId: string,
) =>
  (
    await NotificationModel.findAll({
      where: { 'metadata.refId': txnId, type },
    })
  ).filter((n) => n.userIds.includes(userId)).length;

scenarios.push([
  'Báo đã đến điểm hẹn',
  async (c) => {
    const x = await c.makeItem(c.minh._id, ItemType.GIVEAWAY);
    const txn = await c.makeTxn(c.minh._id, c.lan._id, [x]);
    const r = await c.svc.arrived(txn._id, c.lan._id);
    assert(
      r.arrivedUserId === c.lan._id && Boolean(r.arrivedAt),
      'Phải ghi arrivedAt và arrivedUserId = B',
    );
    await expectErr(
      () => c.svc.arrived(txn._id, c.minh._id),
      ErrorCode.INVALID_STATE,
      'A báo đến sau khi B đã báo',
    );
    await expectErr(
      () => c.svc.arrived(txn._id, c.dung._id),
      ErrorCode.FORBIDDEN,
      'Người ngoài báo đến',
    );
    const logs = await TransactionLogModel.count({
      where: { transactionId: txn._id, action: TxnLogAction.ARRIVED },
    });
    assert(logs === 1, 'Phải có 1 log ARRIVED');
  },
]);

scenarios.push([
  'Hai bên xác nhận hoàn thành (Tặng)',
  async (c) => {
    const x = await c.makeItem(c.minh._id, ItemType.GIVEAWAY);
    const txn = await c.makeTxn(c.minh._id, c.lan._id, [x]);
    const first = await c.svc.confirm(txn._id, c.minh._id);
    assert(
      first.status === TxnStatus.WAITING_CONFIRM &&
        Boolean(first.firstConfirmedAt) &&
        Boolean(first.ownerConfirmedAt),
      'A xác nhận trước: WAITING_CONFIRM',
    );
    assert(
      (await countNotes(
        txn._id,
        NotificationType.COMPLETE_CONFIRMED,
        c.lan._id,
      )) === 1,
      'B phải nhận COMPLETE_CONFIRMED',
    );
    await expectErr(
      () => c.svc.confirm(txn._id, c.minh._id),
      ErrorCode.INVALID_STATE,
      'A xác nhận lần hai',
    );
    assert(
      (await TransactionModel.findByPk(txn._id))!.status ===
        TxnStatus.WAITING_CONFIRM,
      'Xác nhận lần hai không được hoàn thành sớm',
    );
    const done = await c.svc.confirm(txn._id, c.lan._id);
    assert(
      done.status === TxnStatus.COMPLETED && Boolean(done.completedAt),
      'B xác nhận: COMPLETED',
    );
    assert(
      (await itemStatus(x._id)) === ItemStatus.COMPLETED,
      'Món đồ phải COMPLETED',
    );
    assert(
      (await countNotes(
        txn._id,
        NotificationType.TXN_COMPLETED,
        c.minh._id,
      )) === 1,
      'A phải nhận TXN_COMPLETED',
    );
    const logs = (
      await TransactionLogModel.findAll({ where: { transactionId: txn._id } })
    ).map((l) => l.action);
    assert(
      logs.includes(TxnLogAction.CONFIRMED) &&
        logs.includes(TxnLogAction.COMPLETED),
      'Log phải có CONFIRMED và COMPLETED',
    );
    await expectErr(
      () => c.svc.confirm(txn._id, c.lan._id),
      ErrorCode.INVALID_STATE,
      'Xác nhận khi đã COMPLETED',
    );
  },
]);

scenarios.push([
  'Hoàn thành Trao đổi: cả hai món COMPLETED',
  async (c) => {
    const x = await c.makeItem(c.minh._id, ItemType.TRADE);
    const y = await c.makeItem(c.lan._id, ItemType.TRADE);
    const txn = await c.makeTxn(c.minh._id, c.lan._id, [x, y]);
    await c.svc.confirm(txn._id, c.lan._id);
    await c.svc.confirm(txn._id, c.minh._id);
    assert(
      (await itemStatus(x._id)) === ItemStatus.COMPLETED &&
        (await itemStatus(y._id)) === ItemStatus.COMPLETED,
      'Cả X và Y phải COMPLETED',
    );
  },
]);

scenarios.push([
  'Xác nhận bàn giao thắng yêu cầu hủy đang chờ',
  async (c) => {
    const x = await c.makeItem(c.minh._id, ItemType.GIVEAWAY);
    const txn = await c.makeTxn(c.minh._id, c.lan._id, [x]);
    await TransactionModel.update(
      {
        cancelStatus: CancelStatus.REQUESTED,
        cancelRequestedBy: c.lan._id,
        cancelRequestedAt: new Date(),
      },
      { where: { _id: txn._id } },
    );
    const r = await c.svc.confirm(txn._id, c.minh._id);
    assert(
      r.status === TxnStatus.WAITING_CONFIRM &&
        r.cancelStatus === CancelStatus.NONE,
      'confirm phải xóa yêu cầu hủy và sang WAITING_CONFIRM',
    );
  },
]);

scenarios.push([
  'B xin hủy, A chấp nhận: món mở khóa (Trao đổi)',
  async (c) => {
    const x = await c.makeItem(c.minh._id, ItemType.TRADE);
    const y = await c.makeItem(c.lan._id, ItemType.TRADE);
    const txn = await c.makeTxn(c.minh._id, c.lan._id, [x, y]);
    const r = await c.svc.requestCancel(txn._id, c.lan._id);
    assert(
      r.cancelStatus === CancelStatus.REQUESTED &&
        r.cancelRequestedBy === c.lan._id &&
        Boolean(r.cancelRequestedAt),
      'Phải ghi yêu cầu hủy của B',
    );
    assert(
      (await countNotes(
        txn._id,
        NotificationType.CANCEL_REQUESTED,
        c.minh._id,
      )) === 1,
      'A phải nhận CANCEL_REQUESTED',
    );
    const done = await c.svc.respondCancel(txn._id, c.minh._id, true);
    assert(
      done.status === TxnStatus.CANCELLED && Boolean(done.cancelledAt),
      'Phải CANCELLED',
    );
    assert(
      (await itemStatus(x._id)) === ItemStatus.AVAILABLE &&
        (await itemStatus(y._id)) === ItemStatus.AVAILABLE,
      'Cả hai món phải AVAILABLE',
    );
    assert(
      (await countNotes(
        txn._id,
        NotificationType.CANCEL_ACCEPTED,
        c.lan._id,
      )) === 1,
      'B phải nhận CANCEL_ACCEPTED',
    );
    assert(
      (await countNotes(txn._id, NotificationType.TXN_CANCELLED, c.lan._id)) ===
        1,
      'B phải nhận TXN_CANCELLED',
    );
  },
]);

scenarios.push([
  'A từ chối hủy, B được gửi lại',
  async (c) => {
    const x = await c.makeItem(c.minh._id, ItemType.GIVEAWAY);
    const txn = await c.makeTxn(c.minh._id, c.lan._id, [x]);
    await c.svc.requestCancel(txn._id, c.lan._id);
    const r = await c.svc.respondCancel(txn._id, c.minh._id, false);
    assert(
      r.cancelStatus === CancelStatus.REJECTED &&
        r.status === TxnStatus.WAITING_HANDOVER,
      'Từ chối: REJECTED, vẫn WAITING_HANDOVER',
    );
    assert(
      (await countNotes(
        txn._id,
        NotificationType.CANCEL_REJECTED,
        c.lan._id,
      )) === 1,
      'B phải nhận CANCEL_REJECTED',
    );
    assert((await itemStatus(x._id)) === ItemStatus.LOCKED, 'Món vẫn LOCKED');
    const again = await c.svc.requestCancel(txn._id, c.lan._id);
    assert(
      again.cancelStatus === CancelStatus.REQUESTED,
      'B phải gửi lại được',
    );
  },
]);

scenarios.push([
  'Chặn hủy sai vai, sai trạng thái',
  async (c) => {
    const x = await c.makeItem(c.minh._id, ItemType.GIVEAWAY);
    const txn = await c.makeTxn(c.minh._id, c.lan._id, [x]);
    await expectErr(
      () => c.svc.requestCancel(txn._id, c.minh._id),
      ErrorCode.FORBIDDEN,
      'A xin hủy',
    );
    await expectErr(
      () => c.svc.requestCancel(txn._id, c.dung._id),
      ErrorCode.FORBIDDEN,
      'Người ngoài xin hủy',
    );
    await expectErr(
      () => c.svc.respondCancel(txn._id, c.minh._id, true),
      ErrorCode.INVALID_STATE,
      'Phản hồi khi chưa có yêu cầu',
    );
    await c.svc.requestCancel(txn._id, c.lan._id);
    await expectErr(
      () => c.svc.requestCancel(txn._id, c.lan._id),
      ErrorCode.INVALID_STATE,
      'Xin hủy hai lần liên tiếp',
    );
    await expectErr(
      () => c.svc.respondCancel(txn._id, c.lan._id, true),
      ErrorCode.FORBIDDEN,
      'B tự chấp nhận hủy',
    );
    await c.svc.respondCancel(txn._id, c.minh._id, false);
    await c.svc.confirm(txn._id, c.minh._id);
    await expectErr(
      () => c.svc.requestCancel(txn._id, c.lan._id),
      ErrorCode.INVALID_STATE,
      'Xin hủy sau khi đã xác nhận bàn giao',
    );
  },
]);

scenarios.push([
  'A hủy trực tiếp sau 30 phút chờ',
  async (c) => {
    const x = await c.makeItem(c.minh._id, ItemType.GIVEAWAY);
    const txn = await c.makeTxn(c.minh._id, c.lan._id, [x]);
    await expectErr(
      () => c.svc.cancelDirect(txn._id, c.minh._id),
      ErrorCode.INVALID_STATE,
      'Hủy khi chưa ai báo đến',
    );
    await c.svc.arrived(txn._id, c.minh._id);
    await expectErr(
      () => c.svc.cancelDirect(txn._id, c.minh._id),
      ErrorCode.INVALID_STATE,
      'Hủy khi chưa đủ 30 phút',
    );
    await expectErr(
      () => c.svc.cancelDirect(txn._id, c.lan._id),
      ErrorCode.FORBIDDEN,
      'B hủy trực tiếp',
    );
    await TransactionModel.update(
      { arrivedAt: new Date(Date.now() - 31 * 60_000) },
      { where: { _id: txn._id } },
    );
    const d = await c.svc.getDetail(txn._id, c.minh._id);
    assert(d.actions!.canCancelDirect, 'Sau 30 phút A phải có canCancelDirect');
    const r = await c.svc.cancelDirect(txn._id, c.minh._id);
    assert(
      r.status === TxnStatus.CANCELLED &&
        (await itemStatus(x._id)) === ItemStatus.AVAILABLE,
      'Phải CANCELLED và món AVAILABLE',
    );

    // Trường hợp B là người báo đến trước: A không có quyền hủy trực tiếp
    const x2 = await c.makeItem(c.minh._id, ItemType.GIVEAWAY);
    const txn2 = await c.makeTxn(c.minh._id, c.lan._id, [x2]);
    await c.svc.arrived(txn2._id, c.lan._id);
    await TransactionModel.update(
      { arrivedAt: new Date(Date.now() - 31 * 60_000) },
      { where: { _id: txn2._id } },
    );
    await expectErr(
      () => c.svc.cancelDirect(txn2._id, c.minh._id),
      ErrorCode.FORBIDDEN,
      'A hủy trực tiếp khi B là người báo đến',
    );
  },
]);

scenarios.push([
  'Đồng thời: A chấp nhận hủy và B xác nhận, chỉ một bên thắng',
  async (c) => {
    for (let i = 0; i < 5; i++) {
      const x = await c.makeItem(c.minh._id, ItemType.GIVEAWAY);
      const txn = await c.makeTxn(c.minh._id, c.lan._id, [x]);
      await TransactionModel.update(
        {
          cancelStatus: CancelStatus.REQUESTED,
          cancelRequestedBy: c.lan._id,
          cancelRequestedAt: new Date(),
        },
        { where: { _id: txn._id } },
      );
      const res = await Promise.allSettled([
        c.svc.respondCancel(txn._id, c.minh._id, true),
        c.svc.confirm(txn._id, c.lan._id),
      ]);
      assert(
        res.filter((r) => r.status === 'fulfilled').length === 1,
        `Vòng ${i + 1}: phải có đúng 1 thao tác thành công`,
      );
      const row = (await TransactionModel.findByPk(txn._id))!;
      const st = await itemStatus(x._id);
      assert(
        (row.status === TxnStatus.CANCELLED && st === ItemStatus.AVAILABLE) ||
          (row.status === TxnStatus.WAITING_CONFIRM &&
            st === ItemStatus.LOCKED),
        `Vòng ${i + 1}: trạng thái không nhất quán (${row.status} / ${st})`,
      );
    }
  },
]);

const ago = (ms: number) => new Date(Date.now() - ms);

scenarios.push([
  'Cron: tự chấp nhận hủy, tự hủy khi không đến, tự hoàn thành',
  async (c) => {
    const x1 = await c.makeItem(c.minh._id, ItemType.GIVEAWAY);
    const t1 = await c.makeTxn(c.minh._id, c.lan._id, [x1]); // yêu cầu hủy quá 24 giờ
    const x2 = await c.makeItem(c.minh._id, ItemType.GIVEAWAY);
    const t2 = await c.makeTxn(c.minh._id, c.lan._id, [x2]); // báo đến quá 30 phút
    const x3 = await c.makeItem(c.minh._id, ItemType.TRADE);
    const y3 = await c.makeItem(c.lan._id, ItemType.TRADE);
    const t3 = await c.makeTxn(c.minh._id, c.lan._id, [x3, y3]); // một bên xác nhận quá 24 giờ
    const x4 = await c.makeItem(c.minh._id, ItemType.GIVEAWAY);
    const t4 = await c.makeTxn(c.minh._id, c.lan._id, [x4]); // chưa quá hạn

    await TransactionModel.update(
      {
        cancelStatus: CancelStatus.REQUESTED,
        cancelRequestedBy: c.lan._id,
        cancelRequestedAt: ago(25 * 3_600_000),
      },
      { where: { _id: t1._id } },
    );
    await TransactionModel.update(
      { arrivedAt: ago(31 * 60_000), arrivedUserId: c.lan._id },
      { where: { _id: t2._id } },
    );
    await TransactionModel.update(
      {
        status: TxnStatus.WAITING_CONFIRM,
        ownerConfirmedAt: ago(25 * 3_600_000),
        firstConfirmedAt: ago(25 * 3_600_000),
      },
      { where: { _id: t3._id } },
    );
    await TransactionModel.update(
      {
        cancelStatus: CancelStatus.REQUESTED,
        cancelRequestedBy: c.lan._id,
        cancelRequestedAt: ago(3_600_000),
        arrivedAt: ago(10 * 60_000),
        arrivedUserId: c.lan._id,
      },
      { where: { _id: t4._id } },
    );

    const res = await c.svc.runExpiry();
    assert(
      res.cancelAccepted >= 1 &&
        res.noShowCancelled >= 1 &&
        res.autoCompleted >= 1,
      `runExpiry phải xử lý cả 3 nhóm: ${JSON.stringify(res)}`,
    );
    const st = async (id: string) =>
      (await TransactionModel.findByPk(id))!.status;
    assert(
      (await st(t1._id)) === TxnStatus.CANCELLED &&
        (await itemStatus(x1._id)) === ItemStatus.AVAILABLE,
      'Yêu cầu hủy quá hạn: tự CANCELLED, món AVAILABLE',
    );
    assert(
      (await countNotes(
        t1._id,
        NotificationType.CANCEL_ACCEPTED,
        c.lan._id,
      )) === 1,
      'B phải nhận CANCEL_ACCEPTED khi tự chấp nhận',
    );
    assert(
      (await st(t2._id)) === TxnStatus.CANCELLED &&
        (await itemStatus(x2._id)) === ItemStatus.AVAILABLE,
      'Không đến quá 30 phút: tự CANCELLED',
    );
    assert(
      (await st(t3._id)) === TxnStatus.COMPLETED &&
        (await itemStatus(x3._id)) === ItemStatus.COMPLETED &&
        (await itemStatus(y3._id)) === ItemStatus.COMPLETED,
      'Quá 24 giờ chờ xác nhận: tự COMPLETED, cả hai món COMPLETED',
    );
    assert(
      (await st(t4._id)) === TxnStatus.WAITING_HANDOVER &&
        (await itemStatus(x4._id)) === ItemStatus.LOCKED,
      'Giao dịch chưa quá hạn không bị đụng',
    );
    const cancelLogs = await TransactionLogModel.findAll({
      where: { transactionId: t1._id, action: TxnLogAction.CANCELLED },
    });
    assert(
      cancelLogs.length === 1 && cancelLogs[0].actorId === null,
      'Log CANCELLED do hệ thống (actorId null)',
    );
    const again = await c.svc.runExpiry();
    assert(
      (await st(t1._id)) === TxnStatus.CANCELLED &&
        (await TransactionLogModel.count({
          where: { transactionId: t1._id, action: TxnLogAction.CANCELLED },
        })) === 1,
      'Chạy lại không được hủy hai lần ' + JSON.stringify(again),
    );
  },
]);

scenarios.push([
  'Cron: một giao dịch lỗi không chặn các giao dịch khác',
  async (c) => {
    const bad = await c.makeItem(c.minh._id, ItemType.GIVEAWAY, false); // món AVAILABLE nên markUnlocked sẽ lỗi
    const tBad = await c.makeTxn(c.minh._id, c.lan._id, [bad]);
    const good = await c.makeItem(c.minh._id, ItemType.GIVEAWAY);
    const tGood = await c.makeTxn(c.minh._id, c.lan._id, [good]);
    await TransactionModel.update(
      { arrivedAt: ago(31 * 60_000), arrivedUserId: c.lan._id },
      { where: { _id: { [Op.in]: [tBad._id, tGood._id] } } },
    );
    await c.svc.runExpiry();
    assert(
      (await TransactionModel.findByPk(tGood._id))!.status ===
        TxnStatus.CANCELLED,
      'Giao dịch tốt vẫn phải được hủy',
    );
    assert(
      (await TransactionModel.findByPk(tBad._id))!.status ===
        TxnStatus.WAITING_HANDOVER,
      'Giao dịch lỗi phải rollback, giữ nguyên trạng thái',
    );
  },
]);

scenarios.push([
  'Đồng thời: cron và A chấp nhận hủy cùng lúc, chỉ hủy một lần',
  async (c) => {
    for (let i = 0; i < 3; i++) {
      const x = await c.makeItem(c.minh._id, ItemType.GIVEAWAY);
      const txn = await c.makeTxn(c.minh._id, c.lan._id, [x]);
      await TransactionModel.update(
        {
          cancelStatus: CancelStatus.REQUESTED,
          cancelRequestedBy: c.lan._id,
          cancelRequestedAt: ago(25 * 3_600_000),
        },
        { where: { _id: txn._id } },
      );
      await Promise.allSettled([
        c.svc.runExpiry(),
        c.svc.respondCancel(txn._id, c.minh._id, true),
      ]);
      const logs = await TransactionLogModel.count({
        where: { transactionId: txn._id, action: TxnLogAction.CANCELLED },
      });
      assert(logs === 1, `Vòng ${i + 1}: phải hủy đúng 1 lần, thực tế ${logs}`);
      assert(
        (await itemStatus(x._id)) === ItemStatus.AVAILABLE,
        `Vòng ${i + 1}: món phải AVAILABLE`,
      );
    }
  },
]);

// SCENARIOS_END

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error'],
  });
  const users = app.get(UserRepository);
  const sequelize = app.get(Sequelize);
  const svc = app.get(TransactionService);
  const lock = app.get(ItemLockService);

  const itemIds: string[] = [];
  const txnIds: string[] = [];
  let failed = 0;

  try {
    const minh = await users.findByEmail('minh@test.com');
    const lan = await users.findByEmail('lan@test.com');
    const dung = await users.findByEmail('dung@test.com');
    assert(
      Boolean(minh && lan && dung),
      'Chưa có 3 tài khoản mẫu (hãy chạy npm run seed trước)',
    );

    const makeItem: Ctx['makeItem'] = async (ownerId, type, locked = true) => {
      const item = await ItemModel.create({
        ownerId,
        title: '[TEST Giao dịch] Món tạm',
        description: 'Bài đăng tạm cho kiểm thử giao dịch, tự xóa sau khi chạy',
        type,
        condition: 'Còn tốt',
        lat: 21.03,
        lng: 105.79,
        addressText: 'Cầu Giấy, Hà Nội',
        status: locked ? ItemStatus.LOCKED : ItemStatus.AVAILABLE,
      });
      itemIds.push(item._id);
      return item;
    };
    const makeTxn: Ctx['makeTxn'] = async (ownerId, counterpartId, items) => {
      const txn = await sequelize.transaction((t) =>
        svc.createInTransaction(t, {
          type: items.length === 2 ? ItemType.TRADE : ItemType.GIVEAWAY,
          sourceId: 'test-source',
          ownerId,
          counterpartId,
          itemIds: items.map((i) => i._id),
        }),
      );
      txnIds.push(txn._id);
      return (await TransactionModel.findByPk(txn._id))!;
    };
    const ctx: Ctx = {
      svc,
      lock,
      sequelize,
      minh,
      lan,
      dung,
      itemIds,
      txnIds,
      makeItem,
      makeTxn,
    };

    let n = 0;
    for (const [name, fn] of scenarios) {
      n++;
      try {
        await fn(ctx);
        console.log(`  ✓ [${n}/${scenarios.length}] ĐẠT: ${name}`);
      } catch (e) {
        failed++;
        console.log(
          `  ✗ [${n}/${scenarios.length}] ${name}: ${e instanceof Error ? e.message : e}`,
        );
      }
    }
    console.log(
      failed
        ? `\n==> CÓ ${failed} KỊCH BẢN THẤT BẠI\n`
        : `\n==> TẤT CẢ ${scenarios.length} KỊCH BẢN ĐẠT\n`,
    );
  } finally {
    if (txnIds.length) {
      await TransactionLogModel.destroy({
        where: { transactionId: { [Op.in]: txnIds } },
      });
      await TransactionItemModel.destroy({
        where: { transactionId: { [Op.in]: txnIds } },
      });
      await NotificationModel.destroy({
        where: { 'metadata.refId': { [Op.in]: txnIds } },
      });
      await TransactionModel.destroy({ where: { _id: { [Op.in]: txnIds } } });
    }
    if (itemIds.length)
      await ItemModel.destroy({
        where: { _id: { [Op.in]: itemIds } },
        force: true,
      });
    await app.close();
    process.exit(failed ? 1 : 0);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
