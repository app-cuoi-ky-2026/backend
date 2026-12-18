import {
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { EntityTable } from '@Common/constants/entity.constant';
import { StrObjectId } from '@Common/constants/base.constant';
import { TxnLog } from '../entities/transaction.entity';
import { TxnLogAction } from '../common/constant';
import { TransactionModel } from './transaction.model';

// Bảng transaction_log: lịch sử mỗi lần giao dịch đổi trạng thái
@Table({
  tableName: EntityTable.TRANSACTION_LOG,
  indexes: [{ fields: ['transactionId'] }],
})
export class TransactionLogModel extends Model implements TxnLog {
  @StrObjectId()
  _id: string;

  @ForeignKey(() => TransactionModel)
  @Column({ type: DataType.STRING, allowNull: false })
  transactionId: string;

  @Column({ type: DataType.STRING, allowNull: true })
  fromStatus: string | null;

  @Column({ type: DataType.STRING, allowNull: false })
  toStatus: string;

  @Column({ type: DataType.STRING, allowNull: true })
  actorId: string | null;

  @Column({
    type: DataType.ENUM(...Object.values(TxnLogAction)),
    allowNull: false,
  })
  action: TxnLogAction;
}
