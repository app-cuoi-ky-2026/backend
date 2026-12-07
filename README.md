# Backend – Ứng dụng tặng và trao đổi đồ cũ

NestJS 11 + Sequelize + PostgreSQL 15 + Redis 7 (chạy bằng Docker). Quy ước chi tiết: tài liệu chuẩn chung v3 của nhóm.

## Chạy lần đầu

```bash
cp simple.env .env                      # sửa JWT_SECRET nếu muốn
docker compose up -d postgres redis     # chạy CSDL traodoido và Redis
npm install
npm run seed                            # 3 tài khoản thử + 6 bài đăng mẫu
npm run start:dev                       # http://localhost:3000/api
```

- Swagger: http://localhost:3000/api/docs (đăng nhập rồi bấm Authorize, dán `access_token`)
- Kiểm tra máy chủ: http://localhost:3000/api/health
- Tài khoản mẫu (mật khẩu `12345678`): `minh@test.com`, `lan@test.com`, `dung@test.com`
- Máy chủ nghe trên `0.0.0.0:3000`, điện thoại cùng Wi-Fi gọi qua `http://<IP máy>:3000/api`.

## Ảnh

Ảnh lưu ngay trên đĩa máy chủ, thư mục `uploads/` (không đưa lên Git), không cần khóa API hay Internet.
`POST /api/file/image/upload` (multipart, trường `file`, tối đa 5 MB) trả về đường dẫn tương đối như
`/uploads/abc.jpg`; app ghép với địa chỉ máy chủ (`http://<IP>:3000/uploads/abc.jpg`) khi hiển thị,
nên đổi mạng Wi-Fi không làm hỏng ảnh cũ.

## Cấu trúc module

| Thư mục | Chủ | Ghi chú |
|---|---|---|
| `auth/ user/ file/ notification/ redis/ repository/` | có sẵn | đăng ký: fullname, email, phone, password |
| `item/` | TV1 | bài đăng, ảnh, enum ItemType/ItemCondition/ItemStatus, mã lỗi |
| `item-lock/` | TV3 | `ItemLockService` (TV1 viết sẵn bản chạy được) |
| `notification/` | TV2 | `NotificationService.send(t, ...)` (TV1 viết sẵn), enum `NotificationType`, `RefType` |
| `transaction/` | TV4 | `TransactionService.createInTransaction` **bản khung, chưa lưu CSDL** |
| `gift-request/` | TV2 | chưa có |
| `offer/` | TV3 | chưa có |

Thêm module mới: tạo `src/modules/<ten>/{controllers,services,repositories,entities,models,dto}`,
đăng ký model ở `repository/common/sequelize-model.ts`, thêm tên bảng vào `EntityTable`, import module vào `app.module.ts`.

## API bài đăng (TV1)

| API | Mô tả |
|---|---|
| `POST /item` | Tạo bài: title, description, type, condition, lat, lng, addressText, photoUrls (0–3) |
| `GET /item` | Bài AVAILABLE. `q` (tên hoặc địa điểm), `type`, `lat`, `lng`, `radiusKm`, `page`, `limit`. Có lat/lng thì thêm `distanceKm` và sắp tăng dần |
| `GET /item/mine` | Bài của tôi, kèm `pendingRequestCount`, `pendingOfferCount` |
| `GET /item/:id` | Chi tiết kèm `photos`, `owner { _id, fullname, avatar }` |
| `PATCH /item/:id`, `DELETE /item/:id` | Chỉ chủ bài, chỉ khi AVAILABLE và không có yêu cầu/đề xuất PENDING (409 `INVALID_STATE`) |

Lưu ý cho TV2, TV3: `ItemRepository.countPending` đọc thẳng bảng `gift_request` (`"itemId"`, `status`) và
`offer` (`"itemXId"`, `"itemYId"`, `status`) nếu bảng đã tồn tại, nên giữ đúng tên cột như tài liệu mục 5.1.
Bài đăng xóa mềm (`deletedAt`), SQL thô trên bảng `item` phải thêm `"deletedAt" IS NULL`.

## Thay đổi so với bộ khung ban đầu (TV1 dọn)

- Bỏ cột CCCD, ngân hàng, tổ chức, địa chỉ hành chính, `userRoles` của user; bỏ API `select-role`; đăng ký không cần `soCccd`.
- Đăng ký báo 409 `EMAIL_EXISTS` / `PHONE_EXISTS` khi trùng.
- Bỏ mẫu mail tutor/bid, `ExampleController`, upload ảnh riêng tư (gofile) và freeimage.host.
- `ValidationPipe` tắt `skipMissingProperties` (trường thiếu sẽ báo 400; trường không bắt buộc đánh `@IsOptional()`).
- `DB_SYNC=false` giờ tắt được thật; `THROTTLE_LIMIT` chỉnh giới hạn gọi API.
- `tsconfig`: `useDefineForClassFields: false` để thuộc tính model Sequelize không bị che (trước đây `model.status` có thể ra `undefined`).
