import { BelongsTo, Column, DataType, ForeignKey, HasMany, Model, Table } from 'sequelize-typescript';
import { EntityTable } from '@Common/constants/entity.constant';
import { StrObjectId } from '@Common/constants/base.constant';
import { UserModel } from '@/modules/user/models/user.model';
import { Item } from '../entities/item.entity';
import { ItemCondition, ItemStatus, ItemType } from '../common/constant';
import { ItemPhotoModel } from './item-photo.model';

/**
 * Bảng item (bài đăng). paranoid: xóa bài chỉ đánh dấu deletedAt để không làm hỏng
 * yêu cầu, đề xuất, giao dịch cũ đang trỏ tới bài. Truy vấn Sequelize tự bỏ bài đã xóa;
 * SQL thô thì phải thêm điều kiện "deletedAt" IS NULL.
 */
@Table({
  tableName: EntityTable.ITEM,
  paranoid: true,
  indexes: [{ fields: ['status'] }, { fields: ['ownerId'] }],
})
export class ItemModel extends Model implements Item {
  @StrObjectId()
  _id: string;

  @ForeignKey(() => UserModel)
  @Column({ type: DataType.STRING, allowNull: false })
  ownerId: string;

  @Column({ allowNull: false })
  title: string;

  @Column(DataType.TEXT)
  description?: string;

  @Column({ type: DataType.ENUM(...Object.values(ItemType)), allowNull: false })
  type: ItemType;

  @Column({ type: DataType.ENUM(...Object.values(ItemCondition)), allowNull: false })
  condition: ItemCondition;

  @Column({
    type: DataType.ENUM(...Object.values(ItemStatus)),
    allowNull: false,
    defaultValue: ItemStatus.AVAILABLE,
  })
  status: ItemStatus;

  @Column({ type: DataType.DOUBLE, allowNull: false })
  lat: number;

  @Column({ type: DataType.DOUBLE, allowNull: false })
  lng: number;

  @Column({ allowNull: false })
  addressText: string;

  @BelongsTo(() => UserModel)
  owner?: UserModel;

  @HasMany(() => ItemPhotoModel)
  photos?: ItemPhotoModel[];
}
