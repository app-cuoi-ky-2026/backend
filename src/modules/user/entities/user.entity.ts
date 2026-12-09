import { Gender, UserRoles, UserStatus } from '../common/constant';
import { IsBoolean, IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString, Matches, MinLength } from 'class-validator';
import { BaseEntity } from '@Common/interfaces/base-entity.interface';
import { StrObjectId } from '@Common/constants/base.constant';
import { AuthProvider } from '@/modules/auth/common/constants';

// Thông tin người dùng (dùng cho validate và Swagger)
export class User implements BaseEntity {
  @StrObjectId()
  _id: string;

  @IsString()
  @MinLength(2)
  fullname: string;

  @IsEmail()
  email: string;

  @IsString()
  @Matches(/^0\d{9,10}$/, { message: 'phone phải có 10-11 chữ số và bắt đầu bằng 0' })
  phone: string;

  @IsString()
  @IsOptional()
  birthday?: string;

  @IsString()
  @IsOptional()
  avatar?: string;

  @IsNotEmpty()
  @IsEnum(UserRoles)
  role: UserRoles;

  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @IsOptional()
  @IsEnum(UserStatus)
  userStatus?: UserStatus;

  @IsOptional()
  @IsBoolean()
  isVerified?: boolean;

  authProvider?: AuthProvider;
}
