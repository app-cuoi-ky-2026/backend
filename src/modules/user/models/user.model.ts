import { EntityTable } from '@/common/constants/entity.constant';
import { Column, DataType, Model, Table } from 'sequelize-typescript';
import { User } from '../entities/user.entity';
import { Gender, UserRoles, UserRoleType, UserStatus } from '../common/constant';
import { StrObjectId } from '@/common/constants/base.constant';
import { AuthProvider } from '@/modules/auth/common/constants';
@Table({
  tableName: EntityTable.USER,
  indexes: [
    {
      fields: ['role'],
    },
    {
      fields: ['soCccd'],
    },
  ],
})
export class UserModel extends Model implements User {
  @Column
  verifyScore?: number;
  @Column
  tenTinhTp?: string;
  @Column
  maTinhTp?: string;
  @Column
  tenXaPhuong?: string;
  @Column
  maXaPhuong?: string;
  @Column
  diaChi?: string;
  @Column
  tenNganHang?: string;
  @Column
  soTaiKhoan?: string;
  @Column
  tenTaiKhoan: string;
  @Column({
    type: DataType.ENUM(...Object.values(UserRoleType)),
  })
  userRoles: UserRoleType;

  @StrObjectId()
  _id: string;
  @Column
  fullname: string;
  @Column({
    unique: true,
  })
  email: string;
  @Column({
    unique: true,
  })
  phone: string;

  @Column
  birthday?: string;
  @Column
  avatar?: string;
  @Column({
    type: DataType.ENUM(...Object.values(UserRoles)),
    defaultValue: UserRoles.USER,
  })
  role: UserRoles;
  @Column
  gender?: Gender;

  @Column({
    defaultValue: false,
  })
  isVerified?: boolean;
  @Column({
    defaultValue: UserStatus.ACTIVE,
  })
  userStatus?: UserStatus;

  @Column
  soCccd?: string;
  @Column
  ngayCapCccd?: string;
  @Column
  noiCapCccd?: string;


  @Column
  tenToChuc?: string;

  @Column({
    type: DataType.ENUM(...Object.values(AuthProvider)),
  })
  authProvider?: AuthProvider;
}
