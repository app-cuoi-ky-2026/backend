import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { EntityTable } from '@Common/constants/entity.constant';
import { ItemModel } from '@/modules/item/models/item.model';
import { TxnItem } from '../entities/transaction.entity';
import { TxnItemRole } from '../common/constant';
import { TransactionModel } from './transaction.model';

// Bảng transaction_item: các món đồ của giao dịch (Tặng 1 dòng, Trao đổi 2 dòng)
@Table({ tableName: EntityTable.TRANSACTION_ITEM })
export class TransactionItemModel extends Model implements TxnItem {
  @ForeignKey(() => TransactionModel)
  @Column({ type: DataType.STRING, allowNull: false, primaryKey: true })
  transactionId: string;

  @ForeignKey(() => ItemModel)
  @Column({ type: DataType.STRING, allowNull: false, primaryKey: true })
  itemId: string;

  @Column({
    type: DataType.ENUM(...Object.values(TxnItemRole)),
    allowNull: false,
  })
  role: TxnItemRole;

  @BelongsTo(() => ItemModel, 'itemId')
  item?: ItemModel;
}
