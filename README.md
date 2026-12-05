# Backend (NestJS base)

NestJS 11 + Sequelize + PostgreSQL. Base gồm: auth (email/Google, refresh token), user, file, send-mail, mail-config, recaptcha, notification, redis.

## Chạy
```bash
cp simple.env .env
docker compose up -d postgres redis   # hoặc tự chạy Postgres + Redis
npm install
npm run start:dev      # http://localhost:3000/api, docs: /api/docs, health: /api/health
```

## Docker
```bash
docker compose up -d --build
```

## Thêm module mới
Tạo `src/modules/<ten>/{controllers,services,repositories,entities,models,dto}`, đăng ký model ở `repository/common/sequelize-model.ts`, import module vào `app.module.ts`.

## Quy ước
- Pattern: `controllers / services / repositories / entities / models / dto`, dùng BaseRepository/BaseService.
- Business logic ở service, không đặt trong controller.
- Model mới: đăng ký trong `repository/common/sequelize-model.ts`, thêm tên bảng vào `EntityTable`.
- Không commit `.env`; mẫu ở `simple.env`.
