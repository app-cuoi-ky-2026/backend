import { BelongsTo, Column, DataType, ForeignKey, Model, Table } from 'sequelize-typescript';
import { EntityTable } from '@Common/constants/entity.constant';
import { StrObjectId } from '@Common/constants/base.constant';
import { ItemModel } from '@/modules/item/models/item.model';
import { UserModel } from '@/modules/user/models/user.model';
import { Offer } from '../entities/offer.entity';
import { OfferStatus } from '../common/constant';

/**
 * Bảng offer (đề xuất trao đổi). Ràng buộc duy nhất theo cặp (itemXId, offererId);
 * Nếu user gửi lại offer sau khi bị WITHDRAWN hoặc REJECTED -> cập nhật lại bản ghi cũ về PENDING.
 */
@Table({
  tableName: EntityTable.OFFER,
  indexes: [
    { unique: true, fields: ['itemXId', 'offererId'] },
    { fields: ['itemYId'] },
    { fields: ['offererId'] },
    { fields: ['status'] },
  ],
})
export class OfferModel extends Model implements Offer {
  @StrObjectId()
  _id: string;

  @ForeignKey(() => ItemModel)
  @Column({ type: DataType.STRING, allowNull: false })
  itemXId: string;

  @ForeignKey(() => ItemModel)
  @Column({ type: DataType.STRING, allowNull: false })
  itemYId: string;

  @ForeignKey(() => UserModel)
  @Column({ type: DataType.STRING, allowNull: false })
  offererId: string;

  @Column({
    type: DataType.ENUM(...Object.values(OfferStatus)),
    allowNull: false,
    defaultValue: OfferStatus.PENDING,
  })
  status: OfferStatus;

  @BelongsTo(() => ItemModel, 'itemXId')
  itemX?: ItemModel; 

  @BelongsTo(() => ItemModel, 'itemYId')
  itemY?: ItemModel;

  @BelongsTo(() => UserModel, 'offererId')
  offerer?: UserModel;
}
