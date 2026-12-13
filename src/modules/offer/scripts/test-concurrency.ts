/**
 * Kịch bản kiểm thử đồng thời (Concurrency Test) cho module Trao đổi & Khóa vật phẩm (Phạm Minh Đức).
 * Chạy: npx ts-node -r tsconfig-paths/register src/modules/offer/scripts/test-concurrency.ts
 * Yêu cầu: PostgreSQL và Redis đang chạy, đã chạy npm run seed (có minh@, lan@, dung@test.com).
 */
import { NestFactory } from '@nestjs/core';
import { Sequelize } from 'sequelize-typescript';
import { Op } from 'sequelize';
import { AppModule } from '@/app.module';
import { UserRepository } from '@/modules/user/repositories/user.repository';
import { ItemModel } from '@/modules/item/models/item.model';
import { ErrorCode, ItemStatus, ItemType } from '@/modules/item/common/constant';
import { ItemLockService } from '@/modules/item-lock/services/item-lock.service';
import { NotificationModel } from '@/modules/notification/models/notification.model';
import { OfferModel } from '../models/offer.model';
import { OfferService } from '../services/offer.service';
import { OfferStatus } from '../common/constant';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`THẤT BẠI: ${message}`);
  }
}

function getErrorCode(err: any): string {
  return err?.getResponse?.()?.error || err?.response?.error || err?.message;
}

async function createTempTradeItem(
  ownerId: string,
  title: string,
  createdItemIds: string[],
): Promise<ItemModel> {
  const item = await ItemModel.create({
    ownerId,
    title: `[TEST Đồng thời] ${title}`,
    description: 'Bài đăng tạm dùng để kiểm thử xử lý đồng thời, tự xóa sau khi chạy',
    type: ItemType.TRADE,
    condition: 'Còn tốt',
    lat: 21.03,
    lng: 105.79,
    addressText: 'Cầu Giấy, Hà Nội',
  });
  createdItemIds.push(item._id);
  return item;
}

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error'],
  });
  const users = app.get(UserRepository);
  const offerService = app.get(OfferService);
  const itemLockService = app.get(ItemLockService);
  const sequelize = app.get(Sequelize);

  const createdItemIds: string[] = [];

  try {
    const minh = await users.findByEmail('minh@test.com');
    const lan = await users.findByEmail('lan@test.com');
    const dung = await users.findByEmail('dung@test.com');
    assert(
      Boolean(minh && lan && dung),
      'Chưa có 3 tài khoản mẫu (hãy chạy npm run seed trước)',
    );

    
    // CASE 1: 2 chủ bài (Minh & Dũng) cùng bấm CHẤP NHẬN đồng thời 2 đề xuất tranh nhau món Y của Lan
    console.log('\n[1/4] Chạy kịch bản 1: Hai chủ bài chấp nhận đồng thời tranh nhau cùng món Y...');
    const itemX1 = await createTempTradeItem(minh._id, 'Món X1 của Minh', createdItemIds);
    const itemX2 = await createTempTradeItem(dung._id, 'Món X2 của Dũng', createdItemIds);
    const itemY = await createTempTradeItem(lan._id, 'Món Y của Lan', createdItemIds);

    const offer1 = await offerService.createOffer(itemX1._id, lan._id, { itemYId: itemY._id });
    const offer2 = await offerService.createOffer(itemX2._id, lan._id, { itemYId: itemY._id });

    const res1 = await Promise.allSettled([
      offerService.acceptOffer(offer1._id, minh._id),
      offerService.acceptOffer(offer2._id, dung._id),
    ]);

    const won1 = res1.filter((r) => r.status === 'fulfilled');
    const lost1 = res1.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    assert(won1.length === 1 && lost1.length === 1, 'Phải có đúng 1 người thắng và 1 người bị chặn');
    const lostCode1 = getErrorCode(lost1[0].reason);
    assert(
      lostCode1 === ErrorCode.ITEM_NOT_AVAILABLE || lostCode1 === ErrorCode.INVALID_STATE,
      `Mã lỗi kỳ vọng ITEM_NOT_AVAILABLE/INVALID_STATE, nhận được: ${lostCode1}`,
    );

    const freshOffer1 = await OfferModel.findByPk(offer1._id);
    const freshOffer2 = await OfferModel.findByPk(offer2._id);
    const statuses1 = [freshOffer1.status, freshOffer2.status].sort();
    assert(
      statuses1[0] === OfferStatus.ACCEPTED && statuses1[1] === OfferStatus.INVALID,
      `Trạng thái 2 đề xuất phải là ACCEPTED + INVALID, thực tế: ${statuses1.join(', ')}`,
    );
    console.log(`  ✓ ĐẠT: 1 giao dịch thắng, 1 giao dịch bị chặn (${lostCode1}), đề xuất còn lại chuyển INVALID.`);

    // CASE 2: Chống Deadlock khi khóa chéo (Minh đổi A lấy B, Lan đổi B lấy A) cùng 1 mili-giây
    console.log('\n[2/4] Chạy kịch bản 2: Chống Deadlock khóa chéo (A <-> B) đồng thời...');
    const itemA = await createTempTradeItem(minh._id, 'Món A của Minh', createdItemIds);
    const itemB = await createTempTradeItem(lan._id, 'Món B của Lan', createdItemIds);

    const offerAB = await offerService.createOffer(itemB._id, minh._id, { itemYId: itemA._id });
    const offerBA = await offerService.createOffer(itemA._id, lan._id, { itemYId: itemB._id });

    const res2 = await Promise.allSettled([
      offerService.acceptOffer(offerAB._id, lan._id),
      offerService.acceptOffer(offerBA._id, minh._id),
    ]);

    const won2 = res2.filter((r) => r.status === 'fulfilled');
    const lost2 = res2.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    assert(won2.length === 1 && lost2.length === 1, 'Khóa chéo phải có đúng 1 bên thắng, không được deadlock');
    const lostCode2 = getErrorCode(lost2[0].reason);
    assert(
      lostCode2 === ErrorCode.ITEM_NOT_AVAILABLE || lostCode2 === ErrorCode.INVALID_STATE,
      `Mã lỗi kỳ vọng ITEM_NOT_AVAILABLE/INVALID_STATE, nhận được: ${lostCode2}`,
    );
    console.log(`  ✓ ĐẠT: Không deadlock, đúng 1 bên thắng, bên còn lại nhận ${lostCode2}.`);

    // CASE 3: Chủ bài bấm CHẤP NHẬN đồng thời lúc người gửi bấm RÚT đề xuất
    console.log('\n[3/4] Chạy kịch bản 3: Tranh chấp accept vs withdraw cùng lúc...');
    const itemC = await createTempTradeItem(minh._id, 'Món C của Minh', createdItemIds);
    const itemD = await createTempTradeItem(lan._id, 'Món D của Lan', createdItemIds);
    const offerCD = await offerService.createOffer(itemC._id, lan._id, { itemYId: itemD._id });

    const res3 = await Promise.allSettled([
      offerService.acceptOffer(offerCD._id, minh._id),
      offerService.withdrawOffer(offerCD._id, lan._id),
    ]);

    const won3 = res3.filter((r) => r.status === 'fulfilled');
    const lost3 = res3.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    assert(won3.length === 1 && lost3.length === 1, 'Chỉ 1 trong 2 thao tác accept/withdraw được thành công');
    const freshC = await ItemModel.findByPk(itemC._id);
    const freshCD = await OfferModel.findByPk(offerCD._id);
    const consistent =
      (freshCD.status === OfferStatus.ACCEPTED && freshC.status === ItemStatus.LOCKED) ||
      (freshCD.status === OfferStatus.WITHDRAWN && freshC.status === ItemStatus.AVAILABLE);
    assert(consistent, `Trạng thái không nhất quán: offer=${freshCD.status}, itemC=${freshC.status}`);
    console.log(`  ✓ ĐẠT: Dữ liệu nhất quán tuyệt đối (offer=${freshCD.status}, itemC=${freshC.status}).`);

    // CASE 4: Chốt chặn chuyển trạng thái sai trong ItemLockService (COMPLETED không được mở khóa)
    console.log('\n[4/4] Chạy kịch bản 4: Kiểm tra chốt chặn chuyển trạng thái của ItemLockService...');
    const itemE = await createTempTradeItem(minh._id, 'Món E kiểm tra vòng đời khóa', createdItemIds);
    await sequelize.transaction(async (t) => {
      await itemLockService.lockAndRequireAvailable(t, [itemE._id]);
      await itemLockService.markLocked(t, [itemE._id]);
      await itemLockService.markCompleted(t, [itemE._id]);
    });

    let blockedUnlock = false;
    try {
      await sequelize.transaction(async (t) => {
        await itemLockService.markUnlocked(t, [itemE._id]);
      });
    } catch (err) {
      blockedUnlock = getErrorCode(err) === ErrorCode.INVALID_STATE;
    }
    assert(blockedUnlock, 'Phải chặn mở khóa món đã COMPLETED với mã INVALID_STATE');
    console.log('  ✓ ĐẠT: Đã chặn thành công thao tác mở khóa ngược món COMPLETED (INVALID_STATE).');

    console.log('\n==> TẤT CẢ 4 KỊCH BẢN KIỂM THỬ ĐỒNG THỜI ĐỀU ĐẠT!\n');
  } finally {
    // Clear toàn bộ đề xuất, thông báo và bài đăng tạm tạo ra trong lúc test
    if (createdItemIds.length) {
      const testOffers = await OfferModel.findAll({
        where: {
          [Op.or]: [
            { itemXId: { [Op.in]: createdItemIds } },
            { itemYId: { [Op.in]: createdItemIds } },
          ],
        },
        attributes: ['_id'],
      });
      const testOfferIds = testOffers.map((o) => o._id);

      await NotificationModel.destroy({
        where: {
          [Op.or]: [
            { content: { [Op.iLike]: '%[TEST Đồng thời]%' } },
            ...(testOfferIds.length
              ? [{ 'metadata.refId': { [Op.in]: testOfferIds } }]
              : []),
          ],
        },
      });
      await OfferModel.destroy({
        where: {
          [Op.or]: [
            { itemXId: { [Op.in]: createdItemIds } },
            { itemYId: { [Op.in]: createdItemIds } },
          ],
        },
      });
      await ItemModel.destroy({
        where: { _id: { [Op.in]: createdItemIds } },
        force: true,
      });
    }
    await app.close();
  }
}

main().catch((err) => {
  console.error('\nKiểm thử thất bại:', err);
  process.exit(1);
});
