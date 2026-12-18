import { UserModel } from '@/modules/user/models/user.model';
import { NotificationModel } from '@/modules/notification/models/notification.model';
import { MailConfigModel } from '@/modules/mail-config/models/mail-config.model';
import { AuthProviderModel } from '@/modules/auth/models/auth-provider.model';
import { AuthSessionModel } from '@/modules/auth/models/auth-session.model';
import { ItemModel } from '@/modules/item/models/item.model';
import { ItemPhotoModel } from '@/modules/item/models/item-photo.model';
import { OfferModel } from '@/modules/offer/models/offer.model';
import { TransactionModel } from '@/modules/transaction/models/transaction.model';
import { TransactionItemModel } from '@/modules/transaction/models/transaction-item.model';
import { TransactionLogModel } from '@/modules/transaction/models/transaction-log.model';
import { Model, ModelCtor } from 'sequelize-typescript';
import { GiftRequestModel } from '@/modules/gift-request/models/gift-request.model';

// Mọi model phải đăng ký ở đây (thêm model của module mình vào cuối danh sách)
export const SequelizeModel: ModelCtor<Model>[] = [
  UserModel,
  NotificationModel,
  MailConfigModel,
  AuthProviderModel,
  AuthSessionModel,
  ItemModel,
  ItemPhotoModel,
  OfferModel,
   GiftRequestModel,
  TransactionModel,
  TransactionItemModel,
  TransactionLogModel,
];

