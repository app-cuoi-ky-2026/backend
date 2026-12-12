/**
 * Chạy migration (thay đổi CSDL có ghi lại, chạy một lần cho mỗi CSDL).
 *   npm run migrate            chạy các migration chưa chạy
 *   npm run migrate -- down    hoàn tác migration gần nhất
 *   npm run migrate -- status  xem migration nào đã chạy / chưa chạy
 * Đọc kết nối CSDL từ .env (DB_HOST, DB_PORT, DB_USERNAME, DB_PASSWORD, DB_NAME).
 * Danh sách đã chạy lưu ở bảng "SequelizeMeta". Cách viết migration mới: xem docs/huong-dan-chay.md.
 */
import 'dotenv/config';
import { Sequelize } from 'sequelize';
import { SequelizeStorage, Umzug } from 'umzug';
import { migrations } from './migrations';

async function main() {
  const sequelize = new Sequelize({
    dialect: 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    logging: false,
  });

  const umzug = new Umzug({
    migrations,
    context: sequelize,
    storage: new SequelizeStorage({ sequelize }),
    logger: console,
  });

  const cmd = process.argv[2] ?? 'up';
  if (cmd === 'up') {
    const done = await umzug.up();
    console.log(done.length ? `Đã chạy ${done.length} migration.` : 'Không có migration mới.');
  } else if (cmd === 'down') {
    const done = await umzug.down();
    console.log(done.length ? `Đã hoàn tác ${done[0].name}.` : 'Không có migration nào để hoàn tác.');
  } else if (cmd === 'status') {
    for (const m of await umzug.executed()) console.log(`[x] ${m.name}`);
    for (const m of await umzug.pending()) console.log(`[ ] ${m.name}`);
  } else {
    throw new Error(`Lệnh không hợp lệ: ${cmd} (dùng up, down hoặc status)`);
  }
  await sequelize.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
