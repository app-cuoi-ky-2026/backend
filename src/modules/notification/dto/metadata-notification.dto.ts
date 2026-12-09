import { IsEnum, IsString } from 'class-validator';
import { RefType } from '../common/constant';

// metadata của thông báo: { refType, refId }
export class MetadataNotificationDto {
  @IsEnum(RefType)
  refType: RefType;

  @IsString()
  refId: string;
}
