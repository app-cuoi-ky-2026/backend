/**
 * Kịch bản kiểm thử đồng thời (Concurrency Test) cho module Tặng đồ (Lê Đức Mạnh).
 * Chạy: npx ts-node -r tsconfig-paths/register src/modules/gift-request/scripts/test-concurrency.ts
 * Yêu cầu: PostgreSQL và Redis đang chạy, đã chạy npm run seed (có minh@, lan@, dung@test.com).
 * Script tự tạo bài đăng tạm và tự xóa sau khi chạy.
 */
import { NestFactory } from '@nestjs/core';
import { Op } from 'sequelize';
import { AppModule } from '@/app.module';
import { UserRepository } from '@/modules/user/repositories/user.repository';
import { ItemModel } from '@/modules/item/models/item.model';
import { ErrorCode, ItemStatus, ItemType } from '@/modules/item/common/constant';
import { NotificationModel } from '@/modules/notification/models/notification.model';
import { GiftRequestModel } from '../models/gift-request.model';
import { GiftRequestService } from '../services/gift-request.service';
import { RequestStatus } from '../common/constant';

const TEST_TAG = '[TEST Đồng thời]';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`THẤT BẠI: ${message}`);
  }
}

// Lấy mã lỗi nghiệp vụ từ ApiError
function getErrorCode(err: any): string {
  return err?.getResponse?.()?.error || err?.response?.error || err?.message;
}

// Tạo một bài Tặng tạm của ownerId để thử
async function createTempGiveaway(
  ownerId: string,
  title: string,
  createdItemIds: string[],
): Promise<ItemModel> {
  const item = await ItemModel.create({
    ownerId,
    title: `${TEST_TAG} ${title}`,
    description: 'Bài đăng tạm dùng để kiểm thử xử lý đồng thời, tự xóa sau khi chạy',
    type: ItemType.GIVEAWAY,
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
  const service = app.get(GiftRequestService);

  const createdItemIds: string[] = [];

  try {
    const minh = await users.findByEmail('minh@test.com');
    const lan = await users.findByEmail('lan@test.com');
    const dung = await users.findByEmail('dung@test.com');
    assert(
      Boolean(minh && lan && dung),
      'Chưa có 3 tài khoản mẫu (hãy chạy npm run seed trước)',
    );

    // CASE 1: Một người bấm Gửi yêu cầu hai lần cùng lúc cho cùng một bài
    console.log('\n[1/4] Chạy kịch bản 1: Một người gửi hai yêu cầu cùng lúc cho cùng một bài...');
    const item1 = await createTempGiveaway(minh._id, 'Món 1 của Minh', createdItemIds);
    const res1 = await Promise.allSettled([
      service.createRequest(item1._id, lan._id),
      service.createRequest(item1._id, lan._id),
    ]);
    const won1 = res1.filter((r) => r.status === 'fulfilled');
    const lost1 = res1.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    assert(won1.length === 1 && lost1.length === 1, 'Phải có đúng 1 yêu cầu được tạo và 1 yêu cầu bị chặn');
    const lostCode1 = getErrorCode(lost1[0].reason);
    assert(
      lostCode1 === ErrorCode.ALREADY_REQUESTED,
      `Mã lỗi kỳ vọng ALREADY_REQUESTED, nhận được: ${lostCode1}`,
    );
    const count1 = await GiftRequestModel.count({ where: { itemId: item1._id, requesterId: lan._id } });
    assert(count1 === 1, `Chỉ được có 1 bản ghi cho cặp (bài, người gửi), thực tế: ${count1}`);
    console.log(`  ✓ ĐẠT: 1 yêu cầu được tạo, lần còn lại bị chặn (${lostCode1}), chỉ có 1 bản ghi.`);

    // CASE 2: Chủ bài bấm CHẤP NHẬN hai yêu cầu của hai người cùng lúc
    console.log('\n[2/4] Chạy kịch bản 2: Chấp nhận đồng thời hai yêu cầu của cùng một bài...');
    const item2 = await createTempGiveaway(minh._id, 'Món 2 của Minh', createdItemIds);
    const reqLan = await service.createRequest(item2._id, lan._id);
    const reqDung = await service.createRequest(item2._id, dung._id);
    const res2 = await Promise.allSettled([
      service.acceptRequest(reqLan._id, minh._id),
      service.acceptRequest(reqDung._id, minh._id),
    ]);
    const won2 = res2.filter((r) => r.status === 'fulfilled');
    const lost2 = res2.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    assert(won2.length === 1 && lost2.length === 1, 'Phải có đúng 1 người thắng và 1 người bị chặn');
    const lostCode2 = getErrorCode(lost2[0].reason);
    assert(
      lostCode2 === ErrorCode.ITEM_NOT_AVAILABLE || lostCode2 === ErrorCode.INVALID_STATE,
      `Mã lỗi kỳ vọng ITEM_NOT_AVAILABLE/INVALID_STATE, nhận được: ${lostCode2}`,
    );
    const freshItem2 = await ItemModel.findByPk(item2._id);
    const statuses2 = [
      (await GiftRequestModel.findByPk(reqLan._id)).status,
      (await GiftRequestModel.findByPk(reqDung._id)).status,
    ].sort();
    assert(
      statuses2[0] === RequestStatus.ACCEPTED && statuses2[1] === RequestStatus.REJECTED,
      `Trạng thái 2 yêu cầu phải là ACCEPTED + REJECTED, thực tế: ${statuses2.join(', ')}`,
    );
    assert(freshItem2.status === ItemStatus.LOCKED, `Món đồ phải LOCKED, thực tế: ${freshItem2.status}`);
    console.log(`  ✓ ĐẠT: 1 yêu cầu ACCEPTED, 1 REJECTED, món đồ LOCKED, bên thua nhận ${lostCode2}.`);

    // CASE 3: Chủ bài bấm CHẤP NHẬN đồng thời lúc người gửi bấm RÚT
    console.log('\n[3/4] Chạy kịch bản 3: Tranh chấp chấp nhận và rút cùng lúc...');
    const item3 = await createTempGiveaway(minh._id, 'Món 3 của Minh', createdItemIds);
    const req3 = await service.createRequest(item3._id, lan._id);
    const res3 = await Promise.allSettled([
      service.acceptRequest(req3._id, minh._id),
      service.withdrawRequest(req3._id, lan._id),
    ]);
    const won3 = res3.filter((r) => r.status === 'fulfilled');
    const lost3 = res3.filter((r) => r.status === 'rejected');
    assert(won3.length === 1 && lost3.length === 1, 'Chỉ 1 trong 2 thao tác chấp nhận hoặc rút được thành công');
    const freshItem3 = await ItemModel.findByPk(item3._id);
    const freshReq3 = await GiftRequestModel.findByPk(req3._id);
    const consistent =
      (freshReq3.status === RequestStatus.ACCEPTED && freshItem3.status === ItemStatus.LOCKED) ||
      (freshReq3.status === RequestStatus.WITHDRAWN && freshItem3.status === ItemStatus.AVAILABLE);
    assert(consistent, `Trạng thái không nhất quán: yêu cầu=${freshReq3.status}, món đồ=${freshItem3.status}`);
    console.log(`  ✓ ĐẠT: Dữ liệu nhất quán (yêu cầu=${freshReq3.status}, món đồ=${freshItem3.status}).`);

    // CASE 4: Rút yêu cầu rồi gửi lại thì dùng lại bản ghi cũ
    console.log('\n[4/4] Chạy kịch bản 4: Rút rồi gửi lại yêu cầu...');
    const item4 = await createTempGiveaway(minh._id, 'Món 4 của Minh', createdItemIds);
    const first = await service.createRequest(item4._id, lan._id);
    await service.withdrawRequest(first._id, lan._id);
    const again = await service.createRequest(item4._id, lan._id);
    assert(again._id === first._id, 'Gửi lại phải dùng lại bản ghi cũ (cùng _id)');
    assert(again.status === RequestStatus.PENDING, `Gửi lại phải về PENDING, thực tế: ${again.status}`);
    console.log('  ✓ ĐẠT: Gửi lại dùng lại bản ghi cũ và quay về PENDING.');

    console.log('\n==> TẤT CẢ 4 KỊCH BẢN KIỂM THỬ ĐỒNG THỜI ĐỀU ĐẠT!\n');
  } finally {
    // Xóa yêu cầu, thông báo và bài đăng tạm tạo ra trong lúc thử
    if (createdItemIds.length) {
      await GiftRequestModel.destroy({ where: { itemId: { [Op.in]: createdItemIds } } });
      await NotificationModel.destroy({
        where: { content: { [Op.iLike]: `%${TEST_TAG}%` } },
      });
      await ItemModel.destroy({ where: { _id: { [Op.in]: createdItemIds } }, force: true });
    }
    await app.close();
  }
}

main().catch((err) => {
  console.error('\nKiểm thử thất bại:', err);
  process.exit(1);
});
