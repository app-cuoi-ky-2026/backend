import { BelongsTo, Column, DataType, ForeignKey, Model, Table } from 'sequelize-typescript';
import { EntityTable } from '@Common/constants/entity.constant';
import { StrObjectId } from '@Common/constants/base.constant';
import { ItemPhoto } from '../entities/item-photo.entity';
import { ItemModel } from './item.model';

// Bảng item_photo: 0-3 ảnh mỗi bài, xóa bài thì xóa ảnh theo
@Table({ tableName: EntityTable.ITEM_PHOTO, indexes: [{ fields: ['itemId'] }] })
export class ItemPhotoModel extends Model implements ItemPhoto {
  @StrObjectId()
  _id: string;

  @ForeignKey(() => ItemModel)
  @Column({ type: DataType.STRING, allowNull: false, onDelete: 'CASCADE' })
  itemId: string;

  @Column({ allowNull: false })
  url: string;

  @Column({ type: DataType.INTEGER, defaultValue: 0 })
  sortOrder: number;

  @BelongsTo(() => ItemModel, { onDelete: 'CASCADE' })
  item?: ItemModel;
}
