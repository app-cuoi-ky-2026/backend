import { PartialType, PickType } from '@nestjs/swagger';
import { User } from '../entities/user.entity';

// Người dùng chỉ được sửa các trường cá nhân này
export class UpdateUserProfileDto extends PartialType(
  PickType(User, ['fullname', 'phone', 'avatar', 'birthday', 'gender']),
) {}
