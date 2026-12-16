import { BelongsTo, Column, DataType, ForeignKey, Model, Table } from 'sequelize-typescript';
  import { EntityTable } from '@Common/constants/entity.constant';
  import { StrObjectId } from '@Common/constants/base.constant';
  import { ItemModel } from '@/modules/item/models/item.model';
  import { UserModel } from '@/modules/user/models/user.model';
  import { GiftRequest } from '../entities/gift-request.entity';
  import { RequestStatus } from '../common/constant';

  /**
   * Bảng gift_request (yêu cầu nhận đồ). Duy nhất theo cặp (itemId, requesterId);
   * gửi lại sau khi WITHDRAWN hoặc REJECTED thì cập nhật bản cũ về PENDING.
   */
  @Table({
    tableName: EntityTable.GIFT_REQUEST,
    indexes: [
      { unique: true, fields: ['itemId', 'requesterId'] },
      { fields: ['requesterId'] },
      { fields: ['status'] },
    ],
  })
  export class GiftRequestModel extends Model implements GiftRequest {
    @StrObjectId()
    _id: string;

    @ForeignKey(() => ItemModel)
    @Column({ type: DataType.STRING, allowNull: false })
    itemId: string;

    @ForeignKey(() => UserModel)
    @Column({ type: DataType.STRING, allowNull: false })
    requesterId: string;

    @Column({
      type: DataType.ENUM(...Object.values(RequestStatus)),
      allowNull: false,
      defaultValue: RequestStatus.PENDING,
    })
    status: RequestStatus;

    @BelongsTo(() => ItemModel, 'itemId')
    item?: ItemModel;

    @BelongsTo(() => UserModel, 'requesterId')
    requester?: UserModel;
  }