import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Matches, MinLength } from 'class-validator';

// Đăng ký bằng email + mật khẩu, bắt buộc số điện thoại để hiện khi giao dịch
export class RegisterDto {
  @ApiProperty({ example: 'Nguyễn Văn A' })
  @IsString()
  @MinLength(2)
  fullname: string;

  @ApiProperty({ example: 'a@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: '0912345678' })
  @IsString()
  @Matches(/^0\d{9,10}$/, { message: 'phone phải có 10-11 chữ số và bắt đầu bằng 0' })
  phone: string;

  @ApiProperty({ example: '12345678', minLength: 8 })
  @IsString()
  @MinLength(8)
  password: string;
}
