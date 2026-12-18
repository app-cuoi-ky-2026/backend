# Trao đồ cũ – Backend

Máy chủ cho ứng dụng di động **tặng và trao đổi đồ cũ** với người ở gần.
Bài tập lớn cuối kỳ môn Lập trình di động – nhóm 4 thành viên. App: [app-cuoi-ky-2026/app](https://github.com/app-cuoi-ky-2026/app).

**Công nghệ:** NestJS 11 · Sequelize · PostgreSQL 15 · Redis 7 · JWT · Swagger

## Đọc file nào?

Kho chỉ có 3 tài liệu, đọc theo thứ tự:

| File | Dành cho | Nội dung |
|---|---|---|
| **README.md** (file này) | Mọi người, đọc đầu tiên | Giới thiệu, chạy nhanh, ai làm module nào, **bản đồ thư mục: file nào làm gì**, API bài đăng |
| [docs/huong-dan-chay.md](docs/huong-dan-chay.md) | Khi cài đặt lần đầu hoặc gặp lỗi | Từng bước chạy backend + app trên điện thoại thật (Windows/WSL, Docker hoặc cài thẳng), sửa lỗi thường gặp |
| [docs/chuan-chung.md](docs/chuan-chung.md) | Khi viết code | Quy ước chung của nhóm: dữ liệu, API, mã lỗi, dịch vụ dùng chung, Git. **Bản chính**, thay cho file docx |
| [AGENTS.md](AGENTS.md) | Công cụ AI (Copilot, Claude Code, Cursor...) và người code | Quy tắc code ngắn gọn của kho. AI tự đọc file này |

`.github/pull_request_template.md` là mẫu GitHub tự điền khi mở Pull Request, không cần đọc.
`docs/chuan-chung.md` và `docs/huong-dan-chay.md` có bản giống hệt ở kho app: sửa bên nào thì chép sang bên kia.

## Chạy nhanh

```bash
cp simple.env .env
docker compose up -d postgres redis     # hoặc PostgreSQL/Redis cài sẵn, xem docs/huong-dan-chay.md
npm install
npm run migrate                         # cập nhật CSDL (chạy sau mỗi lần pull)
npm run seed                            # 3 tài khoản thử + 6 bài đăng mẫu
npm run start:dev                       # http://localhost:3000/api
npx tsc --noEmit                        # kiểm tra kiểu trước khi commit
```

- Swagger: http://localhost:3000/api/docs (đăng nhập rồi bấm Authorize, dán `access_token`)
- Kiểm tra máy chủ: http://localhost:3000/api/health
- Tài khoản mẫu (mật khẩu `12345678`): `minh@test.com`, `lan@test.com`, `dung@test.com`
- Máy chủ nghe trên `0.0.0.0:3000`; điện thoại cùng Wi-Fi gọi qua `http://<IP máy>:3000/api`.

## Module và người phụ trách

| Module | Thư mục | Phụ trách |
|---|---|---|
| Tài khoản, Bài đăng, phần dùng chung | `src/modules/item`, dọn `auth/`, `user/`, `file/` | Thành viên 1 – Lê Minh Long |
| Tặng đồ, Thông báo | `src/modules/gift-request` *(chưa có)*, `src/modules/notification` | Thành viên 2 – Lê Đức Mạnh |
| Trao đổi, Khóa vật phẩm | `src/modules/offer`, `src/modules/item-lock` | Thành viên 3 – Phạm Minh Đức |
| Giao dịch, bộ khung | `src/modules/transaction` | Thành viên 4 – Nguyễn Tùng Dương |

Mỗi người chỉ sửa trong thư mục module của mình. Cần đổi phần dùng chung thì báo Thành viên 1.

## Bản đồ thư mục

### Gốc kho

| File | Chức năng |
|---|---|
| `simple.env` | Mẫu `.env` (chép thành `.env`, không đẩy `.env` lên Git) |
| `docker-compose.yml` | Chạy PostgreSQL và Redis (và cả máy chủ nếu muốn) bằng Docker |
| `Dockerfile` | Đóng gói máy chủ thành image |
| `nest-cli.json`, `tsconfig*.json` | Cấu hình build NestJS / TypeScript |
| `uploads/` | Ảnh người dùng tải lên (tự tạo khi chạy, không đẩy lên Git) |

### `src/` – khung chung

| Đường dẫn | Chức năng |
|---|---|
| `main.ts` | Khởi động máy chủ: tiền tố `/api`, kiểm tra dữ liệu vào, CORS, phục vụ ảnh `/uploads`, Swagger |
| `app.module.ts` | Ghép tất cả module; bật đăng nhập bắt buộc (AuthGuard) và giới hạn tần suất gọi API toàn cục |
| `app.controller.ts` | `GET /api/health` kiểm tra máy chủ sống |
| `config/` | Đọc `.env`: cổng, JWT, Redis, kết nối CSDL, Swagger |
| `database/database.module.ts` | Kết nối PostgreSQL qua Sequelize |
| `database/seed.ts` | `npm run seed`: tạo dữ liệu mẫu |
| `database/migrate.ts`, `database/migrations/` | `npm run migrate`: chạy migration (umzug), xem docs/huong-dan-chay.md mục 5.1 |
| `common/base/` | `BaseRepository`, `BaseService`: hàm đọc ghi dùng chung (getPage, getOne, create...) |
| `common/constants/entity.constant.ts` | `EntityTable`: tên tất cả bảng |
| `common/constants/base.constant.ts` | `@StrObjectId()`: khóa chính `_id` dạng chuỗi 32 ký tự |
| `common/decorators/` | `@Public()` bỏ đăng nhập, `@ReqUser()` lấy người gọi, `@RequestQuery()` đọc page/limit, `@ApiGet()` cho Swagger |
| `common/exceptions/api-error.ts` | `ApiError.Conflict(message, code)`... để ném lỗi có mã |
| `common/filters/http-exception.filter.ts` | Định dạng mọi lỗi thành `{ success: false, error }` |
| `common/interceptors/response.interceptor.ts` | Bọc mọi phản hồi thành `{ success: true, data }` |
| `common/guards/` | Kiểm tra token (AuthGuard) và vai trò (RolesGuard) |
| `common/dto/pageable.dto.ts` | Dạng trả về của danh sách phân trang |

### `src/modules/` – từng module

| Thư mục | Chức năng | Chủ |
|---|---|---|
| `auth/` | Đăng ký, đăng nhập email, làm mới token, đăng xuất, đổi mật khẩu | có sẵn (TV1 chỉnh) |
| `user/` | Bảng `user`, `GET/PUT /user/me` | có sẵn (TV1 chỉnh) |
| `file/` | `POST /file/image/upload`: lưu ảnh vào `uploads/` | có sẵn (TV1 chỉnh) |
| `item/` | Bài đăng: model `item`, `item_photo`, enum, mã lỗi `ErrorCode`, API `/item` | TV1 |
| `item-lock/` | `ItemLockService`: khóa dòng (`SELECT ... FOR UPDATE`), kiểm tra & chuyển trạng thái `AVAILABLE` / `LOCKED` / `COMPLETED` | TV3 |
| `notification/` | Bảng `notification`, danh sách thông báo, `NotificationService.send()` | TV2 |
| `transaction/` | `TransactionService` (tạo giao dịch, danh sách, chi tiết, báo đã đến, hủy, xác nhận hoàn thành, hết hạn tự động bằng `@Cron`); bảng `transaction`, `transaction_item`, `transaction_log`; kịch bản thử `scripts/test-txn.ts` | TV4 |
| `offer/` | Đề xuất trao đổi: model `offer`, enum `OfferStatus`, 7 API trao đổi, kịch bản test đồng thời (`scripts/test-concurrency.ts`) | TV3 |
| `gift-request/` | *Chưa có* – TV2 tạo theo mẫu `item/` | TV2 |
| `redis/`, `repository/` | Kết nối Redis; đăng ký model Sequelize (`repository/common/sequelize-model.ts`) | có sẵn |
| `mail-config/`, `send-mail/`, `recaptcha/` | Gửi mail, reCAPTCHA của bộ khung – app không dùng | có sẵn |

Trong mỗi module: `controllers/` (khai báo API) · `services/` (nghiệp vụ) · `repositories/` (truy vấn CSDL) · `models/` (bảng Sequelize) · `entities/` (kiểu + kiểm tra dữ liệu) · `dto/` (dữ liệu vào của API) · `<tên>.module.ts` (ghép lại).

## API bài đăng (TV1)

| API | Mô tả |
|---|---|
| `POST /item` | Tạo bài: title, description, type, condition, lat, lng, addressText, photoUrls (0–3) |
| `GET /item` | Bài AVAILABLE. `q` (tên hoặc địa điểm), `type`, `lat`, `lng`, `radiusKm`, `page`, `limit`. Có lat/lng thì thêm `distanceKm` và sắp tăng dần. Mỗi bài kèm `myRequestId`, `myOfferId` (yêu cầu/đề xuất mình đã gửi, `null` nếu chưa) |
| `GET /item/mine` | Bài của tôi, kèm `pendingRequestCount`, `pendingOfferCount` |
| `GET /item/:id` | Chi tiết kèm `photos`, `owner { _id, fullname, avatar }`; người xem không phải chủ bài có thêm `myRequestId`, `myOfferId` |
| `PATCH /item/:id`, `DELETE /item/:id` | Chỉ chủ bài, chỉ khi AVAILABLE và không có yêu cầu/đề xuất PENDING (409 `INVALID_STATE`) |

Ảnh: `POST /api/file/image/upload` (multipart, trường `file`, tối đa 5 MB) trả về đường dẫn tương đối `/uploads/abc.jpg`; app ghép với địa chỉ máy chủ khi hiển thị.

Lưu ý cho TV2, TV3: `ItemRepository.countPending` đọc bảng `gift_request` (`"itemId"`, `status`) và `offer` (`"itemXId"`, `"itemYId"`, `status`) nếu bảng đã tồn tại, nên giữ đúng tên cột như `docs/chuan-chung.md` mục 5.1.
Bài đăng xóa mềm (`deletedAt`): SQL thô trên bảng `item` phải thêm `"deletedAt" IS NULL`.

## API đề xuất trao đổi & Khóa vật phẩm (TV3)

| API | Mô tả |
|---|---|
| `POST /item/:id/offer` | Gửi đề xuất đổi Y`{ itemYId }` lấy X (cả X và Y đều phải `TRADE` & `AVAILABLE`; cho gửi lại nếu bản ghi cũ là `WITHDRAWN` / `REJECTED` / `INVALID`) |
| `GET /item/:id/offer` | Danh sách đề xuất gửi tới bài X (chỉ chủ bài X, phân trang, sắp từ cũ đến mới) |
| `GET /offer/mine` | Đề xuất do tôi gửi đi (phân trang, mới nhất lên trên) |
| `GET /offer/:id` | Chi tiết đề xuất kèm `itemX` (ảnh, chủ bài), `itemY` (ảnh) và `offerer` (chỉ chủ bài X hoặc người gửi được xem) |
| `POST /offer/:id/accept` | Chủ bài X chấp nhận: khóa đồng thời X và Y, chuyển đề xuất `PENDING` khác liên quan tới X/Y sang `INVALID`, tạo giao dịch và trả `{ offer, transaction }` |
| `POST /offer/:id/reject` | Chủ bài X từ chối đề xuất đang `PENDING` |
| `POST /offer/:id/withdraw` | Người gửi rút đề xuất đang `PENDING` |

Kiểm thử xử lý đồng thời (4 kịch bản: tranh chấp món Y, chống deadlock khóa chéo, tranh chấp `accept`/`withdraw`, chặn chuyển trạng thái sai trong `ItemLockService`):

```bash
npx ts-node -r tsconfig-paths/register src/modules/offer/scripts/test-concurrency.ts
```

## Đã thay đổi so với bộ khung ban đầu

- Bỏ cột CCCD, ngân hàng, tổ chức, địa chỉ hành chính, `userRoles` của user; bỏ API `select-role`; đăng ký không cần `soCccd`.
- Đăng ký báo 409 `EMAIL_EXISTS` / `PHONE_EXISTS` khi trùng.
- Bỏ mẫu mail tutor/bid, `ExampleController`, upload ảnh riêng tư (gofile) và freeimage.host.
- `ValidationPipe` tắt `skipMissingProperties` (trường thiếu báo 400; trường không bắt buộc đánh `@IsOptional()`).
- `DB_SYNC=false` giờ tắt được thật; `THROTTLE_LIMIT` chỉnh giới hạn gọi API.
- `tsconfig`: `useDefineForClassFields: false` để thuộc tính model Sequelize không bị che.
