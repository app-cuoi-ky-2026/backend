import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_INTERCEPTOR, APP_GUARD } from '@nestjs/core';
import { DatabaseModule } from './database/database.module';
import { UsersModule } from '@Modules/user/user.module';
import { AuthModule } from './modules/auth/auth.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { appConfig } from './config/app.config';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { AuthGuard } from './common/guards/auth.guard';
import { NotificationModule } from './modules/notification/notification.module';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import Redis from 'ioredis';
import { RedisModule } from './modules/redis/redis.module';
import { REDIS_CLIENT } from './modules/redis/redis.constant';
import { FileModule } from './modules/file/file.module';
import { SendMailModule } from './modules/send-mail/send-mail.module';
import { RecaptchaModule } from './modules/recaptcha/recaptcha.module';
import { ScheduleModule } from '@nestjs/schedule';
import { RepositoryModule } from './modules/repository/repository.module';
import { ItemModule } from './modules/item/item.module';
import { ItemLockModule } from './modules/item-lock/item-lock.module';
import { TransactionModule } from './modules/transaction/transaction.module';
import { OfferModule } from './modules/offer/offer.module';
import { GiftRequestModule } from './modules/gift-request/gift-request.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig],
      envFilePath: '.env',
    }),
    RedisModule,
    ThrottlerModule.forRootAsync({
      inject: [REDIS_CLIENT],
      useFactory: (redis: Redis) => ({
        // Giới hạn số lần gọi API mỗi 10 giây cho mỗi IP; nới bằng THROTTLE_LIMIT trong .env khi chạy thử
        throttlers: [{ ttl: 10000, limit: Number(process.env.THROTTLE_LIMIT) || 10 }],
        storage: new ThrottlerStorageRedisService(redis),
      }),
    }),
    ScheduleModule.forRoot(),
    DatabaseModule,
    RepositoryModule,
    UsersModule,
    NotificationModule,
    FileModule,
    SendMailModule,
    AuthModule,
    RecaptchaModule,
    ItemModule,
    ItemLockModule,
    TransactionModule,
    OfferModule,
    GiftRequestModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseInterceptor,
    },
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
