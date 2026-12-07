import { EntityTable } from '@/common/constants/entity.constant';
import { Column, DataType, Model, Table } from 'sequelize-typescript';
import { User } from '../entities/user.entity';
import { Gender, UserRoles, UserStatus } from '../common/constant';
import { StrObjectId } from '@/common/constants/base.constant';
import { AuthProvider } from '@/modules/auth/common/constants';

// Bảng user: email là tên đăng nhập, phone hiện cho đối phương khi có giao dịch
@Table({
  tableName: EntityTable.USER,
  indexes: [{ fields: ['role'] }],
})
export class UserModel extends Model implements User {
  @StrObjectId()
  _id: string;
  @Column
  fullname: string;
  @Column({ unique: true })
  email: string;
  @Column({ unique: true })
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
  @Column({ defaultValue: false })
  isVerified?: boolean;
  @Column({ defaultValue: UserStatus.ACTIVE })
  userStatus?: UserStatus;
  @Column({ type: DataType.ENUM(...Object.values(AuthProvider)) })
  authProvider?: AuthProvider;
}
