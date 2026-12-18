> **Nguồn chính của quy ước nhóm.** File này là bản Markdown của `Tai_lieu_chuan_chung_v3_NestJS_RN.docx`, đặt trong kho để cả người và công cụ AI (Copilot, Claude Code, Cursor...) đọc được. Từ nay sửa quy ước thì sửa file này trước (qua pull request), rồi mới sửa code. Bản giống hệt nằm ở `docs/` của cả hai kho `backend` và `app`: sửa một bên thì chép sang bên kia.

**TÀI LIỆU CHUẨN CHUNG**

Quy ước kỹ thuật, dữ liệu, API và giao tiếp giữa các module

**Ứng dụng tặng và trao đổi đồ cũ – React Native + NestJS**

## 1. Mục đích và cách dùng
- Đây là bộ quy ước chung để 4 module (F1–F4) ghép được với nhau mà không phải đoán: công nghệ, cấu trúc thư mục, cơ sở dữ liệu, API, tên màn hình, cách các module gọi nhau, giao diện chung.
- Mã màn hình (F1.1…F4.8) và nghiệp vụ lấy từ bản mock UI và tài liệu thiết kế giao diện của nhóm.
- Mã nguồn nằm trong tổ chức GitHub app-cuoi-ky-2026, gồm hai kho: backend (NestJS) và app (React Native). Kho backend là bộ khung có sẵn do Thành viên 4 dựng (NestJS 11, Sequelize, PostgreSQL, Redis chạy bằng Docker; đã có đăng nhập, người dùng, tải ảnh, thông báo). Mọi quy ước phần máy chủ trong tài liệu này theo đúng bộ khung đó; chỗ nào bộ khung chưa có thì ghi rõ ai bổ sung.
- Mỗi người làm trọn một module gồm cả phần React Native (màn hình) và phần NestJS (API, dữ liệu) của module đó. Không chia người riêng cho giao diện hay máy chủ, vì thầy yêu cầu ai cũng phải có module và hiểu phần mình làm.
- Muốn đổi bất kỳ điều gì trong tài liệu này: báo cả nhóm, sửa tài liệu rồi mới sửa code. Phần dữ liệu chung, API và hợp đồng dịch vụ (mục 5, 7, 8) chỉ Thành viên 1 sửa sau khi cả nhóm đồng ý.

## 2. Quyết định công nghệ

Nhóm đã thống nhất React Native cho giao diện và NestJS cho máy chủ. Các lựa chọn còn lại do Thành viên 1 đề xuất, cả nhóm có thể đổi nếu đã có quyết định khác (ví dụ cơ sở dữ liệu). Phần máy chủ đã chốt theo bộ khung backend có sẵn:

| Hạng mục | Lựa chọn | Lý do | Lưu ý |
|---|---|---|---|
| Ngôn ngữ | TypeScript cho cả mobile và server | Một ngôn ngữ cho cả nhóm, bắt lỗi kiểu sớm | Bật chế độ strict |
| Ứng dụng di động | React Native với Expo, React Navigation (tab và stack), TanStack Query (gọi API, lưu tạm, làm mới), axios, expo-secure-store (lưu token), expo-image-picker, expo-location | Chạy thử nhanh trên điện thoại thật bằng Expo Go; thư viện phổ biến, nhiều tài liệu | Bản nộp nên build ra file cài đặt (APK) để chạy không cần Expo Go |
| Máy chủ | NestJS 11, Sequelize (sequelize-typescript), JWT (passport-jwt) có access token và refresh token, bcrypt, class-validator, @nestjs/swagger, @nestjs/schedule, @nestjs/config, @nestjs/throttler | Dùng lại bộ khung có sẵn (đăng nhập, người dùng, tải ảnh, thông báo đã chạy); chia module rõ ràng, mỗi người một module | Tài liệu API tự sinh tại /api/docs; kiểm tra máy chủ sống tại /api/health |
| Cơ sở dữ liệu | PostgreSQL 15 và Redis 7 chạy bằng Docker (docker-compose.yml trong kho backend), không cài trực tiếp. Redis bộ khung dùng để giới hạn tần suất gọi API, máy chủ cần Redis mới chạy đúng | Có transaction và khóa dòng (SELECT … FOR UPDATE) để xử lý đồng thời | Mỗi người chạy CSDL traodoido trên Docker ở máy mình, dùng dữ liệu mẫu (seed) để có dữ liệu giống nhau (cách chạy ở mục 3.2). Đặt DB_SYNC=true để Sequelize tự tạo bảng, thêm cột. Đổi kiểu cột hoặc đổi dữ liệu đã có thì viết migration (npm run migrate, xem huong-dan-chay mục 5.1) và báo nhóm |
| Xử lý đồng thời | Transaction của Sequelize cộng khóa dòng (SELECT … FOR UPDATE) trên bảng item | Khi nhiều người cùng thao tác trên một món, chỉ một thao tác thắng | Chi tiết ở mục 8 |
| Hẹn giờ 30 phút, 24 giờ | @Cron chạy mỗi phút trên máy chủ để xử lý giao dịch quá hạn (ScheduleModule đã bật sẵn trong app.module.ts) | Máy chủ chạy nền nên không phụ thuộc có ai mở app | Chi tiết ở mục 9 |
| Thông báo | Dùng lại module notification có sẵn (bảng notification), Thành viên 2 sửa lại loại thông báo; app gọi lại API mỗi 15 giây khi đang mở và hiện số chưa đọc trên tab | Đơn giản, chắc chạy được | Thông báo đẩy khi app đóng là phần mở rộng, cần build riêng và nhiều cấu hình |
| Ảnh | App gửi từng ảnh lên POST /api/file/image/upload (multipart, trường file); máy chủ lưu file vào thư mục backend/uploads và trả về đường dẫn tương đối dạng /uploads/abc.jpg, phục vụ tĩnh bằng app.useStaticAssets trong main.ts. App ghép địa chỉ máy chủ vào trước để hiển thị. Khi tạo hoặc sửa bài, app gửi mảng đường dẫn photoUrls | Không cần dịch vụ ngoài, khóa API hay Internet; chạy được trong mạng nội bộ khi trình bày | Đã bỏ freeimage.host và FILE_API_KEY khỏi bộ khung. Không đẩy thư mục uploads lên Git. Tối đa 3 ảnh mỗi bài, mỗi ảnh tối đa 5 MB; app nén ảnh (quality 0.7) trước khi gửi, gửi bằng api.upload (XMLHttpRequest) vì fetch của Expo SDK 58 không gửi được ảnh dạng { uri } |
| Vị trí | expo-location lấy GPS; lưu lat, lng và địa chỉ chữ; máy chủ tính khoảng cách bằng công thức Haversine trong câu truy vấn và sắp xếp tăng dần | Đáp ứng bài toán tìm kiếm theo vị trí địa lý mà không cần tiện ích mở rộng | Bản đầu: nút dùng vị trí hiện tại. Chọn trên bản đồ là phần mở rộng |
| Đăng nhập | Email và mật khẩu theo bộ khung: POST /api/auth/login?provider=email trả về access_token, refresh_token và user; hạn access token đặt bằng JWT_EXPIRES_IN (mẫu 30d). App lưu cả hai token bằng expo-secure-store. Đăng ký vẫn bắt buộc nhập số điện thoại để hiện cho đối phương khi giao dịch | Có sẵn trong bộ khung, không phải viết lại; không cần SMS OTP. Mock UI F1.2 đã sửa ô Số điện thoại thành Email | Không xác minh email và số điện thoại thật. Bộ khung có thêm đăng nhập Google và quên mật khẩu qua email, app không dùng |
| Chạy thử trên máy thật | Điện thoại và máy chạy máy chủ nối cùng Wi-Fi; app gọi API qua địa chỉ IP trong mạng nội bộ | Không cần thuê máy chủ | Khi trình bày: dùng cùng mạng hoặc công cụ tạo đường hầm (ví dụ ngrok) |

## 3. Thiết lập dự án và cấu trúc thư mục

### 3.1. Hai kho Git trong tổ chức app-cuoi-ky-2026

```
github.com/app-cuoi-ky-2026/app        (React Native, TV1 đã khởi tạo)
├─ README.md                 Hướng dẫn chạy app
├─ app.json, package.json  Expo + TypeScript
└─ src/
      ├─ api/                client.ts (axios, tự gắn token) và mỗi module một file: accountApi.ts, postApi.ts, giftApi.ts, tradeApi.ts, txnApi.ts, notificationApi.ts
      ├─ theme/              colors.ts, spacing.ts (TV1)
      ├─ components/         Button, Chip, Card, StatusTag, ConfirmDialog, ResultScreen, ItemCard (TV1)
      ├─ navigation/         RootNavigator.tsx, MainTabs.tsx, types.ts (TV1)
      ├─ types/              models.ts, enums.ts (TV1)
      ├─ utils/              messages.ts, format.ts (TV1)
      └─ features/           account/ post/ gift/ trade/ txn/   (mỗi thư mục: screens/, hooks/, components/)

github.com/app-cuoi-ky-2026/backend    (NestJS 11 + Sequelize, TV4 đã dựng)
├─ simple.env                Mẫu .env
├─ docker-compose.yml        Chạy PostgreSQL, Redis (và cả máy chủ nếu muốn)
└─ src/
   ├─ common/                base/ decorators/ guards/ filters/
   │                         interceptors/ exceptions/ constants/
   ├─ config/ database/      Cấu hình CSDL, JWT, Redis, Swagger
   └─ modules/               Mỗi module: controllers/ services/
      │                      repositories/ entities/ models/ dto/
      ├─ auth/ user/ file/ redis/ repository/   Có sẵn
      ├─ item/                                  (TV1)
      ├─ gift-request/ notification/            (TV2)
      ├─ offer/ item-lock/                      (TV3)
      └─ transaction/                           (TV4)
```

### 3.2. Thiết lập ban đầu
- Kho backend đã có (Thành viên 4 tạo). Kho app do Thành viên 1 khởi tạo (Expo SDK 58), có README và docs/huong-dan-chay.md.
- Mỗi người clone kho backend, chép simple.env thành .env, điền các dòng bên dưới rồi chạy PostgreSQL và Redis bằng Docker (cần Docker Desktop). Container tự tạo CSDL theo DB_NAME, DB_USERNAME, DB_PASSWORD nên không cần lệnh tạo CSDL. Không đẩy .env lên Git.
- Dọn bộ khung (Thành viên 1 làm, đã báo Thành viên 4): đổi APP_NAME, bỏ phần thừa từ dự án cũ (loại thông báo cho thuê nhà, mẫu mail tutor và bid, các cột CCCD, ngân hàng, tổ chức của user, bắt buộc soCccd khi đăng ký), tắt skipMissingProperties, chuyển tải ảnh sang lưu trên đĩa; giữ kết nối CSDL, AuthGuard, Swagger, ValidationPipe, bộ lọc lỗi và định dạng phản hồi (mục 7).
- Viết lệnh tạo dữ liệu mẫu (seed): 3 tài khoản thử và vài bài đăng để mọi người có dữ liệu chạy ngay (bộ khung mới chỉ tự tạo tài khoản admin từ ADMIN_EMAIL).
- Trong kho app, tạo file .env với EXPO_PUBLIC_API_URL trỏ tới địa chỉ IP của máy chạy máy chủ, ví dụ http://192.168.1.10:3000/api.

```
# Trong thư mục backend
cp simple.env .env                     # rồi sửa các dòng bên dưới
docker compose up -d postgres redis    # chạy CSDL và Redis
npm install
npm run migrate                        # cập nhật CSDL theo các migration mới (chạy sau mỗi lần pull)
npm run seed                            # 3 tài khoản thử + 6 bài đăng mẫu
npm run start:dev                      # http://localhost:3000/api, tài liệu /api/docs

# Các dòng cần sửa trong backend/.env (máy chủ chạy ngoài Docker nên DB_HOST là localhost)
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=traodoido
DB_PASSWORD=traodoido
DB_NAME=traodoido
DB_SYNC=true            # Sequelize tự tạo, sửa bảng; ghi false để tắt
REDIS_HOST=localhost
REDIS_PORT=6379
JWT_SECRET=<chuỗi bí mật bất kỳ>
JWT_EXPIRES_IN=30d
```

### 3.3. Thư viện chính

| Phần | Thư viện (phiên bản lấy bản ổn định khi tạo dự án, cả nhóm dùng chung package-lock.json) |
|---|---|
| backend | Đã có trong package.json của bộ khung: @nestjs/sequelize, sequelize, sequelize-typescript, pg, @nestjs/jwt, @nestjs/passport, passport, passport-jwt, bcrypt, class-validator, class-transformer, @nestjs/swagger, @nestjs/schedule, @nestjs/config, @nestjs/throttler, ioredis; thêm @nestjs/serve-static để phục vụ ảnh. Không cần cài thêm thư viện ORM |
| app | expo, react-navigation (native, bottom-tabs, native-stack), @tanstack/react-query, axios, expo-secure-store, expo-image-picker, expo-location |

### 3.4. Quy ước đặt tên

| Đối tượng | Quy ước |
|---|---|
| Màn hình và component (mobile) | PascalCase, tệp trùng tên. Màn hình có hậu tố Screen. Ví dụ: CreatePostScreen.tsx, ItemCard.tsx |
| Hook và hàm gọi API | camelCase, hook bắt đầu bằng use. Ví dụ: useItems.ts, postApi.getItem() |
| Tệp server | Theo bộ khung: mỗi module một thư mục trong src/modules, tệp kebab-case có hậu tố theo loại nằm trong thư mục con: controllers/item.controller.ts, services/item.service.ts, repositories/item.repository.ts, models/item.model.ts, entities/item.entity.ts, dto/create-item.dto.ts, item.module.ts. Tên module và lớp số ít, PascalCase (ItemService, ItemModel). Import qua alias @/, @Common/, @Modules/ |
| Bảng và cột trong CSDL | Tên bảng snake_case số ít, khai báo trong EntityTable (common/constants/entity.constant.ts), ví dụ item, item_photo, gift_request. Tên cột giữ camelCase như trong code (ownerId, createdAt) vì bộ khung không bật underscored; trong SQL thô phải để tên cột trong ngoặc kép, ví dụ "ownerId" |
| API | JSON viết camelCase (riêng phản hồi đăng nhập có sẵn dùng access_token, refresh_token); giá trị enum viết HOA_GẠCH_DƯỚI; thời gian là chuỗi ISO 8601 (UTC) |
| Id | Khóa chính tên _id, là chuỗi 32 ký tự (UUID bỏ dấu gạch) do decorator @StrObjectId() có sẵn sinh ra. Khóa ngoại (ownerId, itemId...) kiểu chuỗi. API trả nguyên tên _id |

## 4. Chuẩn giao diện chung

Lấy từ bản mock UI. Thành viên 1 tạo sẵn thư mục theme và các component; các bạn khác chỉ tham chiếu, không ghi cứng mã màu hay số đo trong màn hình.

### 4.1. Màu (app/src/theme/colors.ts)

| Tên | Mã màu | Dùng cho |
|---|---|---|
| background | #F6F7F4 | Nền màn hình |
| primary | #1F7A5A | Nút chính, tab đang chọn, chip đang chọn |
| text | #1B211E | Chữ chính |
| textMuted | #5B6460 | Chữ phụ, nhãn |
| border | #DDE2DE | Viền thẻ, khung ảnh giữ chỗ |
| borderStrong | #6B746F | Viền nút phụ, viền ô nhập |
| tagGiftBg / tagGiftText | #DDF1E8 / #11573F | Nhãn Tặng miễn phí; trạng thái tốt (Khả dụng, Đã chấp nhận, Chờ bàn giao, Hoàn thành) |
| tagTradeBg / tagTradeText | #FDE9D3 / #8A3B05 | Nhãn Trao đổi |
| tagPendingBg / tagPendingText | #FFF1C2 / #5E4300 | Đang chờ, Chờ xác nhận |
| tagDangerBg / tagDangerText | #F7DCDC / #8A1C1C | Đã từ chối, Đã hủy |

### 4.2. Kích thước và chữ

| Thành phần | Giá trị |
|---|---|
| Lề màn hình | 16 |
| Bo góc | Thẻ 14; nút và ô nhập 12; chip và nhãn bo tròn hết |
| Vùng chạm tối thiểu | Cao 48 cho nút chính; 44 cho nút nhỏ và chip |
| Cỡ chữ | Tiêu đề màn 20 đậm; tiêu đề lớn 22 đậm; nội dung 15; chữ phụ 13; nhãn 12 đậm; thanh tab 11 |
| Font | Mặc định của hệ thống |

### 4.3. Component dùng lại (app/src/components, Thành viên 1 viết)

| Component | Cách dùng |
|---|---|
| Button | Thuộc tính variant: primary hoặc outlined; size: normal hoặc small; có trạng thái loading và disabled |
| Chip, Segmented | Chip lọc và bộ chuyển tab Yêu cầu, Đề xuất |
| Card, ItemCard | Thẻ trắng viền mảnh; ItemCard là một dòng món đồ (ảnh, tên, nhãn, khoảng cách). Trang chủ: bài của mình có viền màu chính và nhãn Bài của bạn; bài mình đã gửi yêu cầu/đề xuất có nhãn Đã gửi yêu cầu / Đã gửi đề xuất |
| StatusTag | Nhận loại và nhãn, tự chọn màu theo bảng 4.1 (loại mine: nền primary, chữ onPrimary, chỉ dùng cho nhãn Bài của bạn). Trạng thái món đồ ở mọi màn đều dùng StatusTag với itemStatusTag (chữ Khả dụng), không viết chữ riêng |
| ConfirmDialog | Hộp thoại xác nhận: tiêu đề, một dòng giải thích, nút chính, nút phụ (mẫu F1.8) |
| ResultScreen | Màn thành công hoặc kết quả: biểu tượng, tiêu đề, mô tả, 2 nút (mẫu F1.4) |
| PhotoPlaceholder | Khối xám có chữ Ảnh khi chưa có ảnh |
| Avatar | Ảnh đại diện tròn; chưa có ảnh thì hiện chữ cái đầu của tên |

### 4.4. Nhãn tiếng Việt của trạng thái (app/src/types/enums.ts và utils/messages.ts)

| Nhóm | Giá trị enum và nhãn hiển thị |
|---|---|
| ItemType | GIVEAWAY: Tặng miễn phí; TRADE: Trao đổi |
| ItemStatus | AVAILABLE: Khả dụng; LOCKED: Đã khóa; COMPLETED: Hoàn thành |
| RequestStatus | PENDING: Đang chờ; ACCEPTED: Đã chấp nhận; REJECTED: Đã từ chối; WITHDRAWN: Đã rút |
| OfferStatus | PENDING: Đang chờ; ACCEPTED: Đã chấp nhận; REJECTED: Đã từ chối; WITHDRAWN: Đã rút; INVALID: Không còn hiệu lực |
| TxnStatus | WAITING_HANDOVER: Chờ bàn giao; WAITING_CONFIRM: Chờ xác nhận hoàn thành; COMPLETED: Hoàn thành; CANCELLED: Đã hủy |
| CancelStatus | NONE: Không có; REQUESTED: Đang yêu cầu hủy; REJECTED: Yêu cầu hủy bị từ chối |

## 5. Mô hình dữ liệu (PostgreSQL, Sequelize)

Mỗi bảng gồm một model Sequelize (models/<tên>.model.ts) và một entity là lớp TypeScript có class-validator (entities/<tên>.entity.ts), làm theo mẫu module user. Model nằm trong thư mục module của chủ bảng, phải đăng ký vào modules/repository/common/sequelize-model.ts và thêm tên bảng vào EntityTable. Model item, item_photo và các enum mục 4.4 do Thành viên 1 giữ. Mobile có kiểu TypeScript tương ứng trong app/src/types/models.ts. Mọi bảng có _id, createdAt và updatedAt (Sequelize tự thêm).

```
// backend/src/modules/item/models/item.model.ts
@Table({ tableName: EntityTable.ITEM, indexes: [{ fields: ['status'] }, { fields: ['ownerId'] }] })
export class ItemModel extends Model implements Item {
  @StrObjectId() _id: string;
  @ForeignKey(() => UserModel) @Column ownerId: string;
  @Column({ allowNull: false }) title: string;
  @Column(DataType.TEXT) description?: string;
  @Column({ type: DataType.ENUM(...Object.values(ItemType)) }) type: ItemType;            // GIVEAWAY | TRADE
  @Column({ type: DataType.STRING(100) }) condition: string;                                // tự nhập, ví dụ "Còn tốt, hơi trầy"
  @Column({ type: DataType.ENUM(...Object.values(ItemStatus)), defaultValue: ItemStatus.AVAILABLE }) status: ItemStatus;
  @Column(DataType.DOUBLE) lat: number;
  @Column(DataType.DOUBLE) lng: number;
  @Column addressText: string;
  @BelongsTo(() => UserModel) owner?: UserModel;
  @HasMany(() => ItemPhotoModel) photos?: ItemPhotoModel[];
}
```

### 5.1. Các bảng

| Bảng | Cột chính | Ghi chú |
|---|---|---|
| user | _id, fullname, email (duy nhất), phone (duy nhất), avatar. Mật khẩu băm nằm ở bảng auth_provider | Có sẵn trong bộ khung. Email là tên đăng nhập; số điện thoại hiển thị cho đối phương khi giao dịch được tạo. Thành viên 1 bỏ các cột thừa (CCCD, ngân hàng, tổ chức) |
| item | _id, ownerId, title, description, type, condition, status, lat, lng, addressText, deletedAt | Xem 4.4 cho giá trị enum. condition (tình trạng) là chữ người đăng tự nhập, tối đa 100 ký tự, không phải enum. Xóa mềm (paranoid: true): xóa bài chỉ ghi deletedAt, các truy vấn thường tự bỏ qua bài đã xóa |
| item_photo | _id, itemId (onDelete CASCADE), url, sortOrder | 0 đến 3 ảnh mỗi bài; url là đường dẫn tương đối /uploads/<tên file>; ảnh đầu tiên là ảnh đại diện |
| gift_request | _id, itemId, requesterId, status | Duy nhất theo (itemId, requesterId), khai báo bằng unique index trong @Table. Gửi lại được nếu bản cũ là WITHDRAWN hoặc REJECTED: cập nhật lại bản cũ thành PENDING |
| offer | _id, itemXId, itemYId, offererId, status | Duy nhất theo (itemXId, offererId). Gửi lại được nếu bản ghi cũ là WITHDRAWN, REJECTED hoặc INVALID (cập nhật lại itemYId và chuyển về PENDING). INVALID khi X hoặc Y đã bị khóa |
| transaction | _id, type, sourceId, ownerId, counterpartId, status, arrivedAt, arrivedUserId, cancelStatus, cancelRequestedBy, cancelRequestedAt, ownerConfirmedAt, counterpartConfirmedAt, firstConfirmedAt, completedAt, cancelledAt | ownerId là người đăng (A), counterpartId là người nhận hoặc người đề xuất (B). sourceId là id yêu cầu hoặc đề xuất. Số điện thoại hai bên lấy từ bảng user khi trả về |
| transaction_item | transactionId, itemId, role | 1 dòng (Tặng) hoặc 2 dòng (Trao đổi). role là OWNER_ITEM (món X) hoặc COUNTERPART_ITEM (món Y) |
| transaction_log | _id, transactionId, fromStatus, toStatus, actorId, action, createdAt | Lịch sử mỗi lần giao dịch đổi trạng thái (TV4 đề xuất, cần TV1 xác nhận). actorId rỗng nếu do hệ thống (cron). action: CREATED, ARRIVED, CANCEL_REQUESTED, CANCEL_REJECTED, CANCELLED, CONFIRMED, COMPLETED |
| notification | _id, userIds (mảng người nhận), userReadIds (mảng người đã đọc), type, title, content, metadata (JSONB: { refType, refId }) | Có sẵn trong bộ khung. Gửi cho một người thì userIds có một phần tử; đã đọc khi userReadIds chứa id người xem. Thành viên 2 thay enum NotificationType và MetadataNotificationDto cũ (cho thuê nhà) bằng loại ở 5.2 và { refType, refId }. refType: ITEM, REQUEST, OFFER, TXN. Bấm vào thông báo thì mở màn tương ứng (mục 6.3) |

### 5.2. Loại thông báo (NotificationType)

NEW_REQUEST, REQUEST_ACCEPTED, REQUEST_REJECTED, REQUEST_WITHDRAWN, NEW_OFFER, OFFER_ACCEPTED, OFFER_REJECTED, OFFER_WITHDRAWN, TXN_CREATED, CANCEL_REQUESTED, CANCEL_ACCEPTED, CANCEL_REJECTED, COMPLETE_CONFIRMED, TXN_COMPLETED, TXN_CANCELLED.

## 6. Vòng đời trạng thái và điều hướng

### 6.1. Chuyển trạng thái hợp lệ

| Đối tượng | Chuyển trạng thái | Người thực hiện |
|---|---|---|
| Món đồ | AVAILABLE → LOCKED khi người đăng chấp nhận một yêu cầu hoặc đề xuất | TV2 (Tặng), TV3 (Trao đổi) |
|  | LOCKED → AVAILABLE khi giao dịch bị hủy | TV4 |
|  | LOCKED → COMPLETED khi giao dịch hoàn thành | TV4 |
| Yêu cầu | PENDING → ACCEPTED, REJECTED (người đăng từ chối hoặc tự động khi chọn người khác), WITHDRAWN (người gửi rút) | TV2 |
| Đề xuất | PENDING → ACCEPTED, REJECTED, WITHDRAWN, INVALID (X hoặc Y đã bị khóa) | TV3 |
| Giao dịch | WAITING_HANDOVER → WAITING_CONFIRM khi bên đầu tiên xác nhận bàn giao; WAITING_CONFIRM → COMPLETED khi đủ điều kiện hoàn tất | TV4 |
|  | WAITING_HANDOVER → CANCELLED khi hủy được chấp nhận hoặc quá hạn. Từ WAITING_CONFIRM trở đi không được hủy | TV4 |

Chỉ món đồ AVAILABLE mới được nhận yêu cầu hoặc đề xuất mới, chỉnh sửa, xóa. Bài có yêu cầu hoặc đề xuất PENDING thì không được sửa, xóa; máy chủ trả lỗi 409 mã INVALID_STATE (Thành viên 1 kiểm tra trong ItemService).

### 6.2. Khung điều hướng chính

RootNavigator (Thành viên 1) gồm nhóm Đăng nhập (Login, Register) và nhóm chính MainTabs với 5 tab. Các màn con là các màn trong stack nằm trên MainTabs, không hiện thanh tab. Thành viên 1 tạo sẵn 5 màn tab rỗng đúng tên. Tiêu đề các màn dùng ScreenHeader, góc phải là logo ứng dụng; riêng Trang chủ hiện ảnh đại diện (Avatar), bấm vào mở màn Tài khoản (Profile), nơi có nút Đăng xuất:

| Tab | Màn hình | Tên tab | Người viết nội dung |
|---|---|---|---|
| Trang chủ | HomeScreen | Home | Thành viên 1 |
| Bài đăng | MyPostsScreen | MyPosts | Thành viên 1 |
| Yêu cầu | MyRequestsScreen (hai tab con Yêu cầu và Đề xuất) | Requests | Khung và tab Yêu cầu: Thành viên 2. Tab Đề xuất: Thành viên 3 |
| Giao dịch | TransactionsScreen | Transactions | Thành viên 4 |
| Thông báo | NotificationsScreen | Notifications | Thành viên 2 |

### 6.3. Bảng màn hình và tham số truyền giữa các màn

Tham số truyền qua navigation, kiểu khai báo trong navigation/types.ts (Thành viên 1). Mọi màn chi tiết chỉ nhận id rồi tự gọi API lấy dữ liệu, không truyền cả đối tượng. Hộp thoại xác nhận là component Modal bên trong màn hình, không phải một màn riêng.

```
export type RootStackParamList = {
  Login: undefined; Register: undefined; MainTabs: undefined; Profile: undefined;
  CreatePost: undefined; PostSuccess: { itemId: string };
  MyPostDetail: { itemId: string }; EditPost: { itemId: string };
  ItemDetail: { itemId: string };
  ConfirmRequest: { itemId: string }; RequestSuccess: { requestId: string };
  RequestList: { itemId: string }; RequestDetail: { requestId: string };
  PickMyItem: { itemId: string }; ConfirmOffer: { itemId: string; itemYId: string };
  OfferSuccess: { offerId: string };
  OfferList: { itemId: string }; OfferDetail: { offerId: string };
  TxnDetail: { txnId: string }; CancelResponse: { txnId: string };
  TxnResult: { txnId: string; result: 'COMPLETED' | 'CANCELLED' };
};
```

| Mã | Màn hình | Component | Chủ | Tham số vào |
|---|---|---|---|---|
| F1.1 | Trang chủ | HomeScreen | TV1 | — |
| F1.2 | Đăng nhập, đăng ký | LoginScreen, RegisterScreen | TV1 | — |
| (thêm) | Tài khoản của tôi: thông tin, Đăng xuất | ProfileScreen | TV1 | — |
| F1.3 | Tạo bài đăng | CreatePostScreen | TV1 | — |
| F1.4 | Đăng bài thành công | PostSuccessScreen | TV1 | itemId |
| F1.5 | Bài đăng của tôi | MyPostsScreen | TV1 | — |
| F1.6 | Chi tiết bài đăng của tôi | MyPostDetailScreen | TV1 | itemId |
| F1.7 | Chỉnh sửa bài đăng | EditPostScreen | TV1 | itemId |
| F1.8 | Xác nhận xóa | DeletePostDialog (Modal) | TV1 | — |
| F2.1, F3.1 | Chi tiết bài đăng (người xem) | ItemDetailScreen | TV1 | itemId |
| F2.2 | Xác nhận yêu cầu | ConfirmRequestScreen | TV2 | itemId |
| F2.3 | Gửi yêu cầu thành công | RequestSuccessScreen | TV2 | requestId |
| F2.4, F3.5 | Yêu cầu và Đề xuất của tôi | MyRequestsScreen, RequestsTab (TV2), OffersTab (TV3) | TV2, TV3 | — |
| F2.5 | Thông báo | NotificationsScreen | TV2 | — |
| F2.6 | Danh sách yêu cầu nhận đồ | RequestListScreen | TV2 | itemId |
| F2.7 | Chi tiết yêu cầu | RequestDetailScreen | TV2 | requestId |
| F2.8 | Xác nhận chấp nhận | AcceptRequestDialog (Modal) | TV2 | — |
| F3.2 | Chọn món của tôi | PickMyItemScreen | TV3 | itemId (món X) |
| F3.3 | Xác nhận đề xuất | ConfirmOfferScreen | TV3 | itemId, itemYId |
| F3.4 | Gửi đề xuất thành công | OfferSuccessScreen | TV3 | offerId |
| F3.6 | Danh sách đề xuất nhận được | OfferListScreen | TV3 | itemId |
| F3.7 | Chi tiết đề xuất | OfferDetailScreen | TV3 | offerId |
| F3.8 | Xác nhận chấp nhận đề xuất | AcceptOfferDialog (Modal) | TV3 | — |
| F4.1 | Danh sách giao dịch | TransactionsScreen | TV4 | — |
| F4.2, F4.6 | Chi tiết giao dịch (đổi nội dung theo trạng thái) | TxnDetailScreen | TV4 | txnId |
| F4.3 | Yêu cầu hủy giao dịch | CancelRequestDialog (Modal) | TV4 | — |
| F4.4 | Xử lý yêu cầu hủy | CancelResponseScreen | TV4 | txnId |
| F4.5 | Xác nhận hoàn thành | ConfirmCompleteDialog (Modal) | TV4 | — |
| F4.7, F4.8 | Giao dịch hoàn thành, đã hủy | TxnResultScreen | TV4 | txnId, result |

Thông báo (F2.5) mở màn theo refType: ITEM → ItemDetail; REQUEST → RequestDetail (người đăng) hoặc tab Yêu cầu (người gửi); OFFER → OfferDetail hoặc tab Đề xuất; TXN → TxnDetail.

### 6.4. Quy tắc nút ở ItemDetailScreen (Thành viên 1 viết)
- Người xem là chủ bài: chuyển sang MyPostDetail.
- Món đồ không còn AVAILABLE: ẩn nút hành động, hiện dòng Món đồ này không còn khả dụng.
- Mình đã gửi yêu cầu/đề xuất cho món này (myRequestId hoặc myOfferId khác null): hiện dòng Bạn đã gửi ... và nút Xem yêu cầu đã gửi (RequestDetail) hoặc Xem đề xuất đã gửi (OfferDetail), không hiện nút gửi.
- Bài Tặng miễn phí: nút Gửi yêu cầu nhận đồ, mở ConfirmRequest (Thành viên 2).
- Bài Trao đổi: nút Đề xuất trao đổi, mở PickMyItem (Thành viên 3).

## 7. Hợp đồng API

### 7.1. Quy ước chung
- Tiền tố /api (đã đặt trong main.ts). AuthGuard có sẵn áp dụng toàn cục nên mọi API cần tiêu đề Authorization: Bearer <access_token>, trừ API đánh dấu @Public() (đăng ký, đăng nhập, làm mới token). Khi access token hết hạn, mobile gọi POST /auth/refresh với thân yêu cầu { refreshToken }, thất bại mới quay về màn đăng nhập.
- Mọi phản hồi thành công được ResponseInterceptor có sẵn bọc thành { success: true, statusCode, path, timestamp, data }. api/client.ts của mobile bóc sẵn data để các hàm gọi API chỉ nhận dữ liệu.
- Danh sách có phân trang: ?page=1&limit=20, đọc bằng decorator @RequestQuery() và lấy bằng BaseRepository.getPage; data có dạng { page, offset, limit, total, result }.
- Chủ của từng API tự viết controller, service, dto và hàm gọi trong thư mục api của mobile; đồng thời mô tả bằng decorator Swagger để cả nhóm xem tại /api/docs.

### 7.2. Định dạng lỗi

Mọi lỗi do HttpExceptionFilter có sẵn trả về dạng { success: false, statusCode, path, timestamp, error: { statusCode, message, error } }. Ném lỗi bằng ApiError có sẵn, truyền mã ở tham số thứ hai, ví dụ throw ApiError.Conflict('Món đồ không còn khả dụng', 'ITEM_NOT_AVAILABLE'); khi đó error.error là mã. Mobile xét statusCode trước (400, 401, 403, 404 ứng với bốn mã đầu bảng dưới, vì lỗi của ValidationPipe và AuthGuard không mang mã riêng), với 409 thì đọc error.error; rồi đổi thành câu tiếng Việt trong utils/messages.ts (mục 11), không hiện message của máy chủ.

| code | statusCode | Khi nào |
|---|---|---|
| VALIDATION_FAILED | 400 | Dữ liệu gửi lên thiếu hoặc sai |
| UNAUTHORIZED | 401 | Chưa đăng nhập hoặc token hết hạn (mobile thử làm mới token, không được thì quay về màn đăng nhập) |
| FORBIDDEN | 403 | Không phải chủ của đối tượng |
| NOT_FOUND | 404 | Không tìm thấy |
| ITEM_NOT_AVAILABLE | 409 | Món đồ không còn khả dụng |
| ALREADY_REQUESTED | 409 | Đã gửi yêu cầu hoặc đề xuất cho bài này |
| OWN_ITEM | 409 | Gửi cho món của chính mình |
| EMAIL_EXISTS, PHONE_EXISTS | 409 | Đăng ký bằng email hoặc số điện thoại đã có tài khoản |
| INVALID_STATE | 409 | Trạng thái hiện tại không cho thao tác này |

### 7.3. Danh sách API

| Đường dẫn | Mô tả | Chủ |
|---|---|---|
| POST /auth/register, POST /auth/login?provider=email, POST /auth/refresh, POST /auth/logout | Có sẵn. Đăng ký (fullname, email, phone, password), trùng thì trả 409 EMAIL_EXISTS hoặc PHONE_EXISTS; đăng nhập trả về access_token, refresh_token và user. /auth/refresh và /auth/logout nhận { refreshToken } | TV1 |
| GET /user/me, PUT /user/me | Có sẵn. Xem, sửa thông tin người dùng hiện tại | TV1 |
| POST /file/image/upload | Có sẵn. Tải một ảnh (multipart, trường file), data là đường dẫn ảnh | TV1 |
| POST /item | Tạo bài; thân yêu cầu JSON gồm các trường và photoUrls (0 đến 3 đường dẫn đã tải lên) | TV1 |
| GET /item | Danh sách món AVAILABLE. Tham số: q, type, lat, lng, radiusKm, page, limit. Có lat và lng thì trả thêm distanceKm và sắp tăng dần theo khoảng cách. Mỗi món kèm myRequestId, myOfferId: _id yêu cầu/đề xuất mà người đang đăng nhập đã gửi cho món đó (PENDING hoặc ACCEPTED), null nếu chưa gửi | TV1 |
| GET /item/mine, GET /item/:id | Bài của tôi; chi tiết một bài (kèm ảnh và tên chủ bài). Chi tiết: chủ bài có thêm pendingRequestCount, pendingOfferCount; người khác có thêm myRequestId, myOfferId như GET /item | TV1 |
| PATCH /item/:id, DELETE /item/:id | Sửa, xóa mềm (chỉ chủ bài, chỉ khi AVAILABLE và không có yêu cầu hoặc đề xuất PENDING) | TV1 |
| POST /item/:id/request | Gửi yêu cầu nhận đồ | TV2 |
| GET /item/:id/request | Danh sách yêu cầu của một bài (chủ bài), sắp theo thời gian gửi tăng dần | TV2 |
| GET /request/mine, GET /request/:id | Yêu cầu của tôi; chi tiết | TV2 |
| POST /request/:id/accept, /reject, /withdraw | Chấp nhận, từ chối (chủ bài); rút (người gửi) | TV2 |
| GET /notification/me/page, GET /notification/unread-count | Danh sách thông báo (có sẵn); số chưa đọc (Thành viên 2 thêm) | TV2 |
| POST /notification/read/:id, POST /notification/read/all | Có sẵn. Đánh dấu đã đọc | TV2 |
| POST /item/:id/offer | Gửi đề xuất, body yêu cầu: { itemYId } (cả X và Y bắt buộc là TRADE và AVAILABLE) | TV3 |
| GET /item/:id/offer | Danh sách đề xuất của một bài (chủ post), sắp theo thời gian gửi tăng dần | TV3 |
| GET /offer/mine, GET /offer/:id | Đề xuất của tôi; chi tiết (kèm itemX, itemY, offerer) | TV3 |
| POST /offer/:id/accept, /reject, /withdraw | Chấp nhận (trả { offer, transaction }), từ chối (chủ post); rút (người đề xuất) | TV3 |
| GET /transaction, GET /transaction/:id | Danh sách (lọc theo status); chi tiết kèm số điện thoại đối phương | TV4 |
| POST /transaction/:id/arrived | Báo đã đến điểm hẹn | TV4 |
| POST /transaction/:id/cancel-request, /cancel-respond | Yêu cầu hủy; phản hồi, thân yêu cầu: { accept: boolean } | TV4 |
| POST /transaction/:id/cancel-direct | Người đăng (A) hủy vì đối phương không đến: chỉ khi chính A đã báo đến (/arrived) và đã chờ đủ 30 phút (TV4 đề xuất, cần TV1 xác nhận). GET và các POST của giao dịch đều trả giao dịch kèm actions (cờ nút bấm cho người xem) và deadlineAt (hạn tự động kế tiếp) | TV4 |
| POST /transaction/:id/confirm | Xác nhận đã bàn giao, hoàn thành | TV4 |

## 8. Dịch vụ dùng chung và xử lý đồng thời

### 8.1. Ba dịch vụ dùng chung (NestJS)

Để chấp nhận một yêu cầu hoặc đề xuất là một thao tác nguyên tử (khóa món đồ, đổi trạng thái, tạo giao dịch, tạo thông báo cùng thành công hoặc cùng thất bại), các dịch vụ dưới đây nhận đối tượng Transaction của Sequelize đang chạy (import { Transaction } from 'sequelize') và truyền { transaction: t } vào mọi lệnh đọc ghi.

```
// backend/src/modules/item-lock/services/item-lock.service.ts  (Thành viên 3)
@Injectable()
export class ItemLockService {
  /** Khóa dòng các món (findAll với lock: t.LOCK.UPDATE, order theo _id để tránh khóa chéo) và kiểm tra
   *  tất cả còn AVAILABLE. Ném ApiError.Conflict(..., 'ITEM_NOT_AVAILABLE') nếu không. */
  lockAndRequireAvailable(t: Transaction, itemIds: string[]): Promise<Item[]>;
  markLocked(t: Transaction, itemIds: string[]): Promise<void>;     // AVAILABLE -> LOCKED
  markUnlocked(t: Transaction, itemIds: string[]): Promise<void>;   // LOCKED -> AVAILABLE (sai trạng thái trả INVALID_STATE)
  markCompleted(t: Transaction, itemIds: string[]): Promise<void>;  // LOCKED -> COMPLETED (sai trạng thái trả INVALID_STATE)
}

// backend/src/modules/transaction/services/transaction.service.ts  (Thành viên 4)
export interface CreateTxnParams {
  type: ItemType; sourceId: string; ownerId: string; counterpartId: string; itemIds: string[];
}
createInTransaction(t: Transaction, p: CreateTxnParams): Promise<Txn>;   // trạng thái WAITING_HANDOVER

// backend/src/modules/notification/services/notification.service.ts  (Thành viên 2, thêm vào service có sẵn)
send(t: Transaction, toUserId: string, type: NotificationType,
     title: string, content: string, refType: RefType, refId: string): Promise<void>;
```

Thành viên 1 tạo trước bản khung (stub) của ba dịch vụ này với đúng chữ ký, thân hàm tạm để mọi người chạy được ngay; ai nấy thay bằng bản thật trong Giai đoạn 1. Quy tắc phụ thuộc giữa các module NestJS: GiftRequestModule và OfferModule được import ItemLockModule, TransactionModule, NotificationModule; ba module này không được import ngược lại GiftRequest hoặc Offer để tránh vòng phụ thuộc.

### 8.2. Quy trình chấp nhận (mẫu chung cho Thành viên 2 và 3)

Toàn bộ nằm trong một this.sequelize.transaction(async (t) => { ... }) (inject Sequelize từ sequelize-typescript vào service):
- Đọc yêu cầu hoặc đề xuất và kiểm tra đúng chủ bài, đang PENDING.
- ItemLockService.lockAndRequireAvailable(t, [X]) (hoặc [X, Y] với trao đổi). Nếu có món không còn AVAILABLE thì transaction dừng, trả ITEM_NOT_AVAILABLE.
- markLocked cho món đồ; đổi yêu cầu hoặc đề xuất thành ACCEPTED.
- Các yêu cầu còn PENDING của cùng món đổi thành REJECTED (hoặc các đề xuất PENDING liên quan đến X hoặc Y đổi thành INVALID).
- TransactionService.createInTransaction để tạo giao dịch.
- NotificationService.send cho người được chọn và những người bị từ chối (với đề xuất bị chuyển INVALID, dùng loại OFFER_REJECTED).

Vì tất cả nằm trong một transaction, hoặc thành công hết, hoặc không có gì thay đổi.

### 8.3. Quy tắc gửi yêu cầu và đề xuất
- Gửi yêu cầu hoặc đề xuất cũng chạy trong transaction: lockAndRequireAvailable cho món X (và món Y với trao đổi), kiểm tra bản ghi cũ (nếu đang PENDING hoặc ACCEPTED thì trả ALREADY_REQUESTED), rồi mới ghi.
- Không cho gửi cho món của chính mình (OWN_ITEM). Với đề xuất trao đổi: cả món X và món Y đều bắt buộc có hình thức TRADE (sai loại trả INVALID_STATE); món Y phải thuộc người đề xuất, đang AVAILABLE và khác X.
- Khi nhiều người cùng thao tác trên một món, khóa dòng làm các thao tác xếp hàng; thao tác đầu tiên thành công, các thao tác sau thấy món đã LOCKED và nhận ITEM_NOT_AVAILABLE.
- Một module không tự sửa bảng của module khác: muốn đổi trạng thái món đồ phải đi qua ItemLockService, muốn tạo giao dịch phải đi qua TransactionService.

## 9. Quy tắc hạn giờ

| Mốc | Quy tắc | Cách áp dụng |
|---|---|---|
| 30 phút chờ tại điểm hẹn | Một bên báo đã đến điểm hẹn (POST /transaction/:id/arrived); nếu sau 30 phút bên kia chưa đến thì giao dịch bị hủy | Dựa vào arrivedAt; quá hạn thì chuyển CANCELLED và mở khóa món đồ |
| 24 giờ chờ phản hồi hủy | Bên kia không trả lời yêu cầu hủy trong 24 giờ thì tự coi là chấp nhận | Dựa vào cancelRequestedAt; quá hạn thì chuyển CANCELLED và mở khóa |
| 24 giờ chờ xác nhận hoàn thành | Một bên xác nhận, bên kia không xác nhận trong 24 giờ thì giao dịch tự hoàn thành | Dựa vào firstConfirmedAt; quá hạn thì chuyển COMPLETED, món đồ chuyển COMPLETED |

Thành viên 4 viết TxnDeadlineService dùng @Cron chạy mỗi phút, quét các giao dịch quá hạn và xử lý từng giao dịch trong transaction (đọc lại trạng thái trước khi ghi để không áp dụng hai lần), tạo thông báo cho hai bên. Màn TxnDetailScreen làm mới dữ liệu mỗi 30 giây khi đang mở.

## 10. Bảo mật và vận hành
- AuthGuard có sẵn (common/guards/auth.guard.ts) áp dụng toàn cục; API công khai đánh dấu @Public(). Mật khẩu băm bằng bcrypt trong bảng auth_provider, không bao giờ trả ra API.
- Kiểm tra quyền sở hữu trong service (chủ bài mới được sửa, xóa, chấp nhận), không chỉ dựa vào mobile ẩn nút.
- ValidationPipe bật whitelist để bỏ các trường lạ; mọi dto dùng class-validator. Đã tắt skipMissingProperties nên thiếu trường bắt buộc sẽ trả 400; trường không bắt buộc phải đánh @IsOptional().
- ThrottlerGuard có sẵn giới hạn 10 lần gọi mỗi 10 giây cho mỗi địa chỉ IP. Khi thử nhiều tài khoản trên cùng một máy hoặc qua ngrok có thể gặp lỗi 429; nới giới hạn trong app.module.ts khi chạy thử.
- File cấu hình bí mật nằm trong .env, không đưa lên Git; kho chỉ có simple.env làm mẫu.
- Điều này đủ cho bài tập; khi thầy hỏi, nói rõ các hạn chế đã biết: không xác minh email và số điện thoại, ảnh lưu trên đĩa máy chủ (mất khi xóa thư mục uploads), không có thông báo đẩy khi app đóng.

## 11. Thông báo lỗi, trạng thái chờ và quy ước code

| Tình huống (code) | Nội dung hiển thị (utils/messages.ts) |
|---|---|
| ITEM_NOT_AVAILABLE | Món đồ này không còn khả dụng. |
| ALREADY_REQUESTED | Bạn đã gửi yêu cầu cho món đồ này. |
| OWN_ITEM | Bạn không thể yêu cầu món đồ của chính mình. |
| EMAIL_EXISTS, PHONE_EXISTS | Email hoặc số điện thoại này đã được dùng cho tài khoản khác. |
| VALIDATION_FAILED | Vui lòng nhập đầy đủ các trường bắt buộc. |
| Mất mạng | Không có kết nối mạng. Vui lòng thử lại. |
| Lỗi khác | Đã có lỗi xảy ra. Vui lòng thử lại. |
| INVALID_STATE khi sửa hoặc xóa bài | Không thể sửa hoặc xóa khi đã có yêu cầu đang xử lý. |
- Lỗi hiện bằng thanh thông báo ngắn (Snackbar hoặc Toast) ở cùng một component dùng chung; thao tác thành công thì chuyển sang màn thành công hoặc cập nhật danh sách.
- Mọi nút gửi dữ liệu hiện trạng thái đang xử lý và bị khóa cho đến khi xong, tránh bấm hai lần.
- Chỉ gọi API trong thư mục api và các hook; màn hình chỉ gọi hook và hiển thị.
- Mỗi hàm và lớp quan trọng có một dòng chú thích tiếng Việt nêu mục đích, để khi thầy hỏi có thể giải thích ngay.

## 12. Quy ước Git
- Quy tắc nhánh áp dụng cho cả hai kho app và backend. Nhánh main: luôn chạy được, chỉ nhận code từ nhánh dev. Nhánh dev: nơi tích hợp. Nhánh làm việc: feature/<module>/<mô tả>, ví dụ feature/post/create-post.
- Không commit thẳng vào main hoặc dev; gộp bằng pull request và có ít nhất một bạn khác xem lại.
- Thông điệp commit: [module] Động từ và nội dung, ví dụ [post] Thêm màn tạo bài đăng.
- Chỉ sửa trong thư mục của module mình (src/features/<module> ở kho app, src/modules/<module> ở kho backend). Cần đổi phần dùng chung thì nhắn Thành viên 1 hoặc chủ dịch vụ đó và sửa tài liệu này trước.
- Không đẩy .env, node_modules, dist, uploads/, docker/ (dữ liệu PostgreSQL và Redis khi chạy bằng docker compose).

## 13. Việc Thành viên 1 bàn giao ở Giai đoạn 0

|  | Việc | Để các bạn làm được gì |
|---|---|---|
| 1 | Dự án Expo trong kho app và README hướng dẫn chạy (kho backend, simple.env và Docker đã có từ Thành viên 4) | Cả nhóm dựng được môi trường giống nhau |
| 2 | Bộ khung backend đã dọn phần thừa (mục 3.2), chạy được với CSDL traodoido, dữ liệu mẫu (seed). Kết nối CSDL, AuthGuard, Swagger, bộ lọc lỗi đã có sẵn | Viết module của mình ngay và thử bằng Swagger |
| 3 | Model, entity và enum dùng chung (mục 5); đăng ký và đăng nhập email có sẵn, chỉnh lại theo mục 5.1; ItemService cơ bản (lấy món theo _id) | Dùng chung dữ liệu, biết ai đang gọi API |
| 4 | Bản khung ItemLockService, TransactionService và hàm NotificationService.send đúng chữ ký (mục 8.1) | Biên dịch và gọi trước khi bản thật xong |
| 5 | Dự án Expo: theme, các component dùng lại (mục 4.3), api/client.ts có gắn token, bóc data, tự làm mới token khi 401 | Dựng giao diện đúng thiết kế |
| 6 | RootNavigator và MainTabs với 5 màn tab rỗng, navigation/types.ts, màn trống đúng tên cho các màn ở mục 6.3 | Điều hướng giữa các màn ngay từ đầu |
| 7 | types/models.ts, types/enums.ts, utils/messages.ts | Dùng chung kiểu dữ liệu và câu thông báo |

Sau khi cả nhóm đọc và đồng ý, Thành viên 1 ghi ngày chốt vào đây: [ngày chốt].
