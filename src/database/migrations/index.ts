// Danh sách migration theo thứ tự chạy. Thêm migration mới: tạo file <YYYYMMDD>-<tên>.ts rồi thêm vào cuối mảng.
import type { Sequelize } from 'sequelize';
import type { RunnableMigration } from 'umzug';
import * as itemConditionText from './20261212-item-condition-text';

type Migration = { up: (ctx: Sequelize) => Promise<void>; down: (ctx: Sequelize) => Promise<void> };

const list: [string, Migration][] = [
  ['20261212-item-condition-text', itemConditionText],
];

export const migrations: RunnableMigration<Sequelize>[] = list.map(([name, m]) => ({
  name,
  up: ({ context }) => m.up(context),
  down: ({ context }) => m.down(context),
}));
