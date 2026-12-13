/**
 * Tình trạng món đồ (item.condition): ENUM(LIKE_NEW, GOOD, USED) -> chữ tự nhập VARCHAR(100).
 * Chạy được cả khi DB_SYNC đã tự đổi cột sang VARCHAR, và bỏ qua nếu bảng item chưa có (CSDL mới).
 */
import type { Sequelize } from 'sequelize';

const ENUM_TYPE = 'enum_item_condition';

async function tableExists(db: Sequelize): Promise<boolean> {
  const [rows] = await db.query(`SELECT to_regclass('public.item') AS t`);
  return (rows as { t: string | null }[])[0].t !== null;
}

export async function up(db: Sequelize): Promise<void> {
  if (!(await tableExists(db))) return;
  await db.transaction(async (transaction) => {
    await db.query(`ALTER TABLE "item" ALTER COLUMN "condition" TYPE VARCHAR(100) USING "condition"::text`, {
      transaction,
    });
    await db.query(
      `UPDATE "item" SET "condition" = CASE "condition"
         WHEN 'LIKE_NEW' THEN 'Như mới'
         WHEN 'GOOD' THEN 'Còn tốt'
         WHEN 'USED' THEN 'Đã dùng nhiều'
       END
       WHERE "condition" IN ('LIKE_NEW', 'GOOD', 'USED')`,
      { transaction },
    );
    await db.query(`DROP TYPE IF EXISTS "${ENUM_TYPE}"`, { transaction });
  });
}

/** Hoàn tác: đổi lại về ENUM. Chữ tự nhập không khớp 3 nhãn cũ sẽ thành GOOD (Còn tốt). */
export async function down(db: Sequelize): Promise<void> {
  if (!(await tableExists(db))) return;
  await db.transaction(async (transaction) => {
    await db.query(
      `DO $$ BEGIN
         CREATE TYPE "${ENUM_TYPE}" AS ENUM ('LIKE_NEW', 'GOOD', 'USED');
       EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
      { transaction },
    );
    await db.query(
      `UPDATE "item" SET "condition" = CASE "condition"
         WHEN 'Như mới' THEN 'LIKE_NEW'
         WHEN 'Đã dùng nhiều' THEN 'USED'
         WHEN 'LIKE_NEW' THEN 'LIKE_NEW'
         WHEN 'USED' THEN 'USED'
         ELSE 'GOOD'
       END`,
      { transaction },
    );
    await db.query(
      `ALTER TABLE "item" ALTER COLUMN "condition" TYPE "${ENUM_TYPE}" USING "condition"::"${ENUM_TYPE}"`,
      { transaction },
    );
  });
}
