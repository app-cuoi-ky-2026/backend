import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { UPLOAD_DIR, UPLOAD_URL_PREFIX } from './modules/file/services/file.service';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { setupSwagger } from './config/swagger.config';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  
  const configService = app.get(ConfigService);
  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
      // Tắt để trường bắt buộc bị thiếu thì báo lỗi 400; trường không bắt buộc đánh @IsOptional()
      skipMissingProperties: false,
    }),
  );

  // Enable CORS
  const corsOriginEnv = configService.get<string>('CORS_ORIGIN') || 'http://localhost:3000';
  const corsOrigins = corsOriginEnv.split(',').map((origin) => origin.trim()).filter(Boolean);
  app.enableCors({
    origin: corsOrigins,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  // Ảnh tải lên được phục vụ tĩnh tại /uploads/<tên file> (ngoài tiền tố /api)
  app.useStaticAssets(UPLOAD_DIR, { prefix: UPLOAD_URL_PREFIX });

  // Global prefix
  app.setGlobalPrefix('api/');

  // Setup Swagger
  setupSwagger(app);

  const port = configService.get<number>('port');
  // Nghe trên mọi địa chỉ để điện thoại cùng Wi-Fi gọi được qua IP nội bộ
  await app.listen(port, '0.0.0.0');
  
  console.log(`🚀 Application is running on: http://localhost:${port}/api/`);
  console.log(`📚 API Documentation: http://localhost:${port}/api/docs`);
  console.log(`🔍 Health Check: http://localhost:${port}/api/health`);
}
bootstrap();
