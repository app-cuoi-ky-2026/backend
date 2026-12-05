import { UserModel } from '@/modules/user/models/user.model';
import { NotificationModel } from '@/modules/notification/models/notification.model';
import { MailConfigModel } from '@/modules/mail-config/models/mail-config.model';
import { AuthProviderModel } from '@/modules/auth/models/auth-provider.model';
import { AuthSessionModel } from '@/modules/auth/models/auth-session.model';
import { Model, ModelCtor } from 'sequelize-typescript';

export const SequelizeModel: ModelCtor<Model>[] = [
  UserModel,
  NotificationModel,
  MailConfigModel,
  AuthProviderModel,
  AuthSessionModel,
];
