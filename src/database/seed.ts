/**
 * Tạo dữ liệu mẫu: 3 tài khoản thử và vài bài đăng quanh Cầu Giấy, Hà Nội.
 * Chạy: npm run seed (cần PostgreSQL, Redis đang chạy và .env đã điền). Chạy lại nhiều lần không bị trùng.
 */
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { AuthService } from '../modules/auth/services/auth.service';
import { UserRepository } from '../modules/user/repositories/user.repository';
import { ItemModel } from '../modules/item/models/item.model';
import { ItemCondition, ItemType } from '../modules/item/common/constant';

const PASSWORD = '12345678';

const USERS = [
  { fullname: 'Trần Minh', email: 'minh@test.com', phone: '0900000001' },
  { fullname: 'Nguyễn Lan', email: 'lan@test.com', phone: '0900000002' },
  { fullname: 'Phạm Dũng', email: 'dung@test.com', phone: '0900000003' },
];

// [chủ bài (chỉ số trong USERS), tên, mô tả, hình thức, tình trạng, lat, lng, địa chỉ]
const ITEMS: [number, string, string, ItemType, ItemCondition, number, number, string][] = [
  [0, 'Xe đạp trẻ em', 'Xe cho bé 4-7 tuổi, phanh và xích còn tốt, yên hơi trầy.', ItemType.GIVEAWAY, ItemCondition.GOOD, 21.0368, 105.7905, 'Dịch Vọng, Cầu Giấy, Hà Nội'],
  [0, 'Bộ sách Harry Potter', 'Đủ 7 tập bản tiếng Việt, gáy sách còn đẹp.', ItemType.TRADE, ItemCondition.LIKE_NEW, 21.0301, 105.8012, 'Láng Thượng, Đống Đa, Hà Nội'],
  [1, 'Đèn bàn học', 'Đèn LED, 3 mức sáng, còn hoạt động tốt.', ItemType.GIVEAWAY, ItemCondition.USED, 21.0455, 105.7838, 'Mai Dịch, Cầu Giấy, Hà Nội'],
  [1, 'Máy chơi game cầm tay', 'Chạy tốt, kèm sạc, muốn đổi lấy sách hoặc đồ thể thao.', ItemType.TRADE, ItemCondition.GOOD, 21.0285, 105.8542, 'Hoàn Kiếm, Hà Nội'],
  [2, 'Bàn học gỗ', 'Bàn 1m2, chân hơi lung lay, tự đến lấy.', ItemType.GIVEAWAY, ItemCondition.USED, 21.0122, 105.8250, 'Thanh Xuân, Hà Nội'],
  [2, 'Giày thể thao size 42', 'Mới đi vài lần, không vừa chân.', ItemType.TRADE, ItemCondition.LIKE_NEW, 21.0400, 105.7700, 'Mỹ Đình, Nam Từ Liêm, Hà Nội'],
];

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const auth = app.get(AuthService);
  const users = app.get(UserRepository);

  const ids: string[] = [];
  for (const u of USERS) {
    let user = await users.findByEmail(u.email);
    if (!user) {
      await auth.register({ ...u, password: PASSWORD });
      user = await users.findByEmail(u.email);
      console.log(`+ Tài khoản ${u.email} / ${PASSWORD}`);
    } else {
      console.log(`= Đã có ${u.email}`);
    }
    ids.push(user._id);
  }

  for (const [owner, title, description, type, condition, lat, lng, addressText] of ITEMS) {
    const ownerId = ids[owner];
    const exists = await ItemModel.findOne({ where: { ownerId, title } });
    if (exists) continue;
    await ItemModel.create({ ownerId, title, description, type, condition, lat, lng, addressText });
    console.log(`+ Bài "${title}" của ${USERS[owner].email}`);
  }

  await app.close();
  console.log('Xong dữ liệu mẫu.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
