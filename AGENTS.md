# AGENTS.md – backend

Hướng dẫn cho người và công cụ AI (Copilot, Claude Code, Cursor, Codex...) khi làm việc trong kho này.
**Đọc [docs/chuan-chung.md](docs/chuan-chung.md) trước khi viết code**: đó là hợp đồng chung giữa 4 module (dữ liệu, API, mã lỗi, dịch vụ dùng chung).
Chức năng từng thư mục/file và ai phụ trách: [README.md](README.md) mục *Bản đồ thư mục*. Cài đặt và chạy: [docs/huong-dan-chay.md](docs/huong-dan-chay.md).

## Dự án

Máy chủ cho ứng dụng di động **tặng và trao đổi đồ cũ** (bài tập lớn, nhóm 4 người). App React Native nằm ở kho `app-cuoi-ky-2026/app`.
Stack: NestJS 11, Sequelize (`sequelize-typescript`), PostgreSQL 15, Redis 7, JWT (access + refresh), Swagger, `@nestjs/schedule`.

## Lệnh

```bash
cp simple.env .env                   # lần đầu
docker compose up -d postgres redis  # hoặc PostgreSQL/Redis cài sẵn, xem docs/huong-dan-chay.md
npm install
npm run migrate                      # chạy migration mới (sau mỗi lần pull)
npm run seed                         # 3 tài khoản (minh@/lan@/dung@test.com, mật khẩu 12345678) + 6 bài đăng
npm run start:dev                    # http://localhost:3000/api · Swagger /api/docs · /api/health
npx tsc --noEmit                     # kiểm tra kiểu, chạy trước mỗi commit
npm run build
```

`DB_SYNC=true` cho Sequelize tự tạo bảng/thêm cột theo model. Đổi kiểu cột hoặc dữ liệu đã có thì viết migration trong `src/database/migrations/` (umzug, có `up` và `down`, chạy được trên CSDL mới lẫn CSDL đã sync) và báo nhóm. Cách viết: docs/huong-dan-chay.md mục 5.1.

## Cấu trúc và người phụ trách

Xem bảng *Bản đồ thư mục* trong [README.md](README.md) (cập nhật bảng đó khi thêm thư mục hoặc file dùng chung).

**Chỉ sửa trong thư mục module của mình.** Cần đổi phần dùng chung (common/, model `item`, enum, hợp đồng API, `docs/`) thì báo Thành viên 1 và sửa `docs/chuan-chung.md` trước.

## Quy ước bắt buộc

**Module mới** – làm theo mẫu `modules/item`:
- Thư mục `src/modules/<tên-số-ít>/{controllers,services,repositories,entities,models,dto}` và `<tên>.module.ts`; tệp kebab-case có hậu tố (`gift-request.service.ts`), lớp PascalCase số ít (`GiftRequestService`).
- Model Sequelize trong `models/`, thêm tên bảng (snake_case số ít) vào `EntityTable` và đăng ký model ở `modules/repository/common/sequelize-model.ts`.
- Khóa chính `@StrObjectId() _id: string` (chuỗi 32 ký tự). Khóa ngoại kiểu string. Cột giữ camelCase; trong SQL thô phải bọc ngoặc kép: `"itemId"`.
- Import qua alias `@/`, `@Modules/`, `@Common/`, `@Base/`.
- Model chỉ khai báo thuộc tính, không gán giá trị mặc định ở field (tsconfig đặt `useDefineForClassFields: false` để Sequelize không bị che getter).

**API**
- Controller mỏng, nghiệp vụ nằm trong service. Mọi API mặc định cần đăng nhập; API công khai đánh `@Public()`.
- Lấy người dùng: `@ReqUser() user: AuthUser` → `user.id`. Kiểm tra quyền sở hữu trong service, không tin vào app.
- Trả dữ liệu thẳng từ service; `ResponseInterceptor` tự bọc thành `{ success, statusCode, path, timestamp, data }`.
- Danh sách phân trang trả `PageableDto` `{ page, offset, limit, total, result }` (`?page=1&limit=20`).
- DTO dùng class-validator; trường không bắt buộc phải có `@IsOptional()`. Mô tả Swagger bằng `@ApiOperation`, `@ApiProperty`.
- JSON camelCase, enum HOA_GẠCH_DƯỚI, thời gian ISO 8601.

**Lỗi** – luôn ném `ApiError` với mã ở tham số thứ hai (app dựa vào mã để hiện câu tiếng Việt):

```ts
throw ApiError.Conflict('Món đồ không còn khả dụng', ErrorCode.ITEM_NOT_AVAILABLE); // import { ErrorCode } from '@/modules/item/common/constant'
```

Mã dùng chung: `VALIDATION_FAILED` 400 · `UNAUTHORIZED` 401 · `FORBIDDEN` 403 · `NOT_FOUND` 404 · `ITEM_NOT_AVAILABLE`, `ALREADY_REQUESTED`, `OWN_ITEM`, `INVALID_STATE`, `EMAIL_EXISTS`, `PHONE_EXISTS` 409.
Thêm mã mới thì cập nhật bảng ở `docs/chuan-chung.md` mục 7.2 và `src/types/enums.ts` + `src/utils/messages.ts` bên kho app.

**Đồng thời và dịch vụ dùng chung** (chi tiết `docs/chuan-chung.md` mục 8):
- Mọi thao tác chấp nhận / gửi yêu cầu / đề xuất chạy trong `this.sequelize.transaction(async (t) => { ... })` và truyền `{ transaction: t }` vào mọi lệnh đọc ghi.
- Đổi trạng thái món đồ **chỉ** qua `ItemLockService` (`lockAndRequireAvailable`, `markLocked`, `markUnlocked`, `markCompleted`); tạo giao dịch **chỉ** qua `TransactionService.createInTransaction`; gửi thông báo qua `NotificationService.send`.
- `GiftRequestModule`, `OfferModule` được import `ItemLockModule`, `TransactionModule`, `NotificationModule`; ba module này không import ngược lại.
- Bài đăng xóa mềm (`deletedAt`). Truy vấn Sequelize tự bỏ bài đã xóa; SQL thô trên bảng `item` phải thêm `"deletedAt" IS NULL`.
- `ItemRepository.countPending` đọc bảng `gift_request` (`"itemId"`, `status`) và `offer` (`"itemXId"`, `"itemYId"`, `status`) để chặn sửa/xóa bài: giữ đúng tên bảng, cột và giá trị `PENDING`.

**Ảnh**: `POST /api/file/image/upload` lưu vào `uploads/` và trả đường dẫn tương đối `/uploads/<tên>`. Lưu đường dẫn tương đối trong CSDL, không lưu IP.

**Code**: TypeScript, Prettier (`singleQuote`, `trailingComma: all`). Mỗi lớp/hàm quan trọng có **một dòng chú thích tiếng Việt** nêu mục đích (để thành viên giải thích được khi thầy hỏi). Câu lỗi hiển thị viết tiếng Việt.

## Git

- Nhánh: `main` (luôn chạy được) ← `dev` (tích hợp) ← `feature/<module>/<mô-tả>`. Không commit thẳng vào `main`/`dev`; gộp qua Pull Request có ít nhất một người xem.
- Thông điệp commit: `[module] Động từ + nội dung`, ví dụ `[gift] Thêm API gửi yêu cầu nhận đồ`.
- Không commit `.env`, `node_modules/`, `dist/`, `uploads/`, `docker/`.

## Trước khi mở Pull Request

- [ ] `npx tsc --noEmit` không lỗi, `npm run start:dev` khởi động được
- [ ] Đã thử API mới trên Swagger với 2 tài khoản (chủ bài và người khác)
- [ ] API mới có mô tả Swagger; lỗi nghiệp vụ có mã
- [ ] Nếu đổi hợp đồng chung: đã sửa `docs/chuan-chung.md` (và bản giống hệt ở kho app)
