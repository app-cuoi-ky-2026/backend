import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { EntityTable } from '@Common/constants/entity.constant';
import { StrObjectId } from '@Common/constants/base.constant';
import { ItemType } from '@/modules/item/common/constant';
import { UserModel } from '@/modules/user/models/user.model';
import { Txn } from '../entities/transaction.entity';
import { CancelStatus, TxnStatus } from '../common/constant';
import { TransactionItemModel } from './transaction-item.model';

// Bảng transaction: giao dịch sau khi yêu cầu hoặc đề xuất được chấp nhận
@Table({
  tableName: EntityTable.TRANSACTION,
  indexes: [
    { fields: ['ownerId'] },
    { fields: ['counterpartId'] },
    { fields: ['status'] },
  ],
})
export class TransactionModel extends Model implements Txn {
  @StrObjectId()
  _id: string;

  @Column({ type: DataType.ENUM(...Object.values(ItemType)), allowNull: false })
  type: ItemType;

  @Column({ type: DataType.STRING, allowNull: false })
  sourceId: string;

  @ForeignKey(() => UserModel)
  @Column({ type: DataType.STRING, allowNull: false })
  ownerId: string;

  @ForeignKey(() => UserModel)
  @Column({ type: DataType.STRING, allowNull: false })
  counterpartId: string;

  @Column({
    type: DataType.ENUM(...Object.values(TxnStatus)),
    allowNull: false,
    defaultValue: TxnStatus.WAITING_HANDOVER,
  })
  status: TxnStatus;

  @Column({ type: DataType.DATE, allowNull: true })
  arrivedAt: Date | null;

  @Column({ type: DataType.STRING, allowNull: true })
  arrivedUserId: string | null;

  @Column({
    type: DataType.ENUM(...Object.values(CancelStatus)),
    allowNull: false,
    defaultValue: CancelStatus.NONE,
  })
  cancelStatus: CancelStatus;

  @Column({ type: DataType.STRING, allowNull: true })
  cancelRequestedBy: string | null;

  @Column({ type: DataType.DATE, allowNull: true })
  cancelRequestedAt: Date | null;

  @Column({ type: DataType.DATE, allowNull: true })
  ownerConfirmedAt: Date | null;

  @Column({ type: DataType.DATE, allowNull: true })
  counterpartConfirmedAt: Date | null;

  @Column({ type: DataType.DATE, allowNull: true })
  firstConfirmedAt: Date | null;

  @Column({ type: DataType.DATE, allowNull: true })
  completedAt: Date | null;

  @Column({ type: DataType.DATE, allowNull: true })
  cancelledAt: Date | null;

  @BelongsTo(() => UserModel, 'ownerId')
  owner?: UserModel;

  @BelongsTo(() => UserModel, 'counterpartId')
  counterpart?: UserModel;

  @HasMany(() => TransactionItemModel, 'transactionId')
  items?: TransactionItemModel[];
}
