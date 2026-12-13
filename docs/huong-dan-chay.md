# Hướng dẫn cài đặt và chạy thử

Tài liệu cho cả nhóm: chạy **backend** (NestJS + PostgreSQL + Redis) và **app** (Expo) rồi mở app trên điện thoại thật.
Viết cho máy **Windows 10/11 có WSL Ubuntu**; macOS/Linux làm giống phần WSL, bỏ qua bước chuyển cổng.

Mục lục

1. [Chuẩn bị](#1-chuẩn-bị)
2. [Chạy backend trong WSL](#2-chạy-backend-trong-wsl)
3. [Cho điện thoại gọi được backend](#3-cho-điện-thoại-gọi-được-backend)
4. [Chạy app trên Windows và mở bằng Expo Go](#4-chạy-app-trên-windows-và-mở-bằng-expo-go)
5. [Làm việc hằng ngày](#5-làm-việc-hằng-ngày)
6. [Quy trình Git](#6-quy-trình-git)
7. [Sửa lỗi thường gặp](#7-sửa-lỗi-thường-gặp)

---

## 1. Chuẩn bị

| Cần có | Ở đâu | Ghi chú |
|---|---|---|
| WSL + Ubuntu 22.04/24.04 | Windows | `wsl --install -d Ubuntu-24.04` trong PowerShell (Admin) |
| Node.js 20 trở lên + Git | Trong Ubuntu (WSL) | Chạy backend. Kiểm tra `node -v` |
| PostgreSQL 15+ và Redis 7 | Trong Ubuntu, **hoặc** Docker Desktop | Chọn một trong hai cách ở bước 2.2 |
| Node.js 22 LTS + Git | Windows | Chạy app (Expo). Tải ở nodejs.org, git-scm.com |
| VS Code + extension **WSL** | Windows | Mở code backend nằm trong WSL |
| **Expo Go** | Điện thoại | CH Play / App Store. Điện thoại và máy tính cùng một Wi-Fi |

> Vì sao backend chạy trong WSL còn app chạy trên Windows? Trên Windows 10, điện thoại không gọi thẳng vào WSL được.
> Backend chỉ cần mở một cổng (3000) qua Windows là xong (bước 3), còn Metro của Expo cần nhiều kết nối hơn nên chạy thẳng trên Windows cho đơn giản.

## 2. Chạy backend trong WSL

### 2.1. Lấy code và mở bằng VS Code

```bash
mkdir -p ~/traodoido && cd ~/traodoido
git clone https://github.com/app-cuoi-ky-2026/backend.git
cd backend
code .        # lần đầu VS Code tự cài VS Code Server; góc dưới trái hiện "WSL: Ubuntu" là đúng
```

Từ đây dùng terminal trong VS Code (Ctrl+`).

### 2.2. Chạy PostgreSQL và Redis (chọn một cách)

**Cách A – Docker** (cần Docker Desktop đang chạy và bật WSL integration):

```bash
cp simple.env .env
docker compose up -d postgres redis     # tự tạo user/CSDL traodoido theo .env
docker compose ps                       # hai dịch vụ phải "healthy"
```

**Cách B – Cài thẳng trong Ubuntu** (không cần Docker):

```bash
sudo apt update
sudo apt install -y postgresql redis-server
sudo service postgresql start
sudo service redis-server start
sudo -u postgres psql -c "CREATE USER traodoido WITH PASSWORD 'traodoido' CREATEDB;"
sudo -u postgres createdb -O traodoido traodoido
cp simple.env .env
```

> `sudo` hỏi **mật khẩu tài khoản Ubuntu** (gõ không hiện ký tự là bình thường). Quên thì đặt lại trong PowerShell: `wsl -u root passwd <tên-user>`.
> Với cách B, mỗi lần mở lại máy phải chạy lại hai lệnh `sudo service ... start`.

### 2.3. Cài thư viện, tạo dữ liệu mẫu, chạy

```bash
npm install
npm run migrate       # cập nhật cấu trúc/dữ liệu CSDL theo migration (chạy lại không sao)
npm run seed          # 3 tài khoản + 6 bài đăng mẫu (chạy lại nhiều lần không bị trùng)
npm run start:dev     # tự khởi động lại khi sửa code
```

Kiểm tra trên trình duyệt Windows:

- http://localhost:3000/api/health → `"success": true`
- http://localhost:3000/api/docs → Swagger. Gọi `POST /auth/login?provider=email` với
  `{"email":"minh@test.com","password":"12345678"}`, chép `access_token`, bấm **Authorize** và dán vào.

Tài khoản mẫu (mật khẩu đều là `12345678`): `minh@test.com`, `lan@test.com`, `dung@test.com`.

## 3. Cho điện thoại gọi được backend

Mở **PowerShell bằng quyền Administrator** (không phải cmd):

```powershell
# Chuyển cổng 3000 của Windows vào WSL
$wsl = (wsl hostname -I).Trim().Split(" ")[0]
netsh interface portproxy add v4tov4 listenport=3000 listenaddress=0.0.0.0 connectport=3000 connectaddress=$wsl

# Mở tường lửa cho backend (3000) và Metro của Expo (8081)
New-NetFirewallRule -DisplayName "traodoido backend 3000" -Direction Inbound -LocalPort 3000 -Protocol TCP -Action Allow
New-NetFirewallRule -DisplayName "Expo Metro 8081" -Direction Inbound -LocalPort 8081 -Protocol TCP -Action Allow

# Xem IP Wi-Fi của máy (dòng IPv4 Address của card Wireless LAN), ví dụ 192.168.0.102
ipconfig
```

Kiểm tra: trên **trình duyệt điện thoại** (cùng Wi-Fi) mở `http://<IP-máy>:3000/api/health`, thấy `"success":true` là được.

> - Chỉ cần chạy các lệnh trên một lần. Nhưng **IP của WSL có thể đổi sau khi khởi động lại máy**: khi điện thoại không vào được nữa,
>   chạy `netsh interface portproxy reset` rồi chạy lại hai dòng đầu.
> - Wi-Fi phải để chế độ **Private** (Settings → Network & Internet → chọn Wi-Fi → Private), nếu không tường lửa vẫn chặn.

## 4. Chạy app trên Windows và mở bằng Expo Go

```bat
cd C:\code\traodoido
git clone https://github.com/app-cuoi-ky-2026/app.git
cd app
copy .env.example .env
npm install
```

Mở thư mục `app` bằng VS Code (cửa sổ thường, **không** phải WSL) và sửa `.env`, thay `192.168.0.102` bằng IP Wi-Fi của máy bạn:

```env
EXPO_PUBLIC_API_URL=http://192.168.0.102:3000/api
REACT_NATIVE_PACKAGER_HOSTNAME=192.168.0.102
```

Chạy:

```bat
npx expo start -c
```

- Dòng `Metro: exp://...` phải là **IP Wi-Fi của bạn** (ví dụ `exp://192.168.0.102:8081`). Nếu ra IP lạ (`192.168.119.1`, `172.x.x.x`...) xem [lỗi 7.3](#73-quét-qr-báo-failed-to-download-remote-update).
- Mở **Expo Go** trên điện thoại → quét mã QR (iPhone: quét bằng Camera).
- Đăng nhập `minh@test.com` / `12345678` và thử: đăng bài → thấy ở trang chủ → sửa → xóa.
- Mỗi lần sửa `.env` phải chạy lại `npx expo start -c`.

## 5. Làm việc hằng ngày

| Việc | Lệnh |
|---|---|
| Bật CSDL (cách A) | `docker compose up -d postgres redis` |
| Bật CSDL (cách B) | `sudo service postgresql start && sudo service redis-server start` |
| Sau khi pull backend | `npm install && npm run migrate` |
| Chạy backend | `npm run start:dev` (trong `~/traodoido/backend`) |
| Chạy app | `npx expo start` (trong `C:\code\traodoido\app`) |
| Kiểm tra kiểu trước khi commit | backend: `npx tsc --noEmit` · app: `npm run typecheck` |
| Xem API của cả nhóm | http://localhost:3000/api/docs |
| Xóa sạch dữ liệu rồi tạo lại | `sudo -u postgres dropdb traodoido && sudo -u postgres createdb -O traodoido traodoido && npm run seed` (cách B) |

### 5.1. Migration (đổi CSDL đã có dữ liệu)

`DB_SYNC=true` chỉ lo tạo bảng và thêm cột. Khi cần đổi kiểu cột hoặc sửa dữ liệu cũ (ví dụ `item.condition` từ ENUM sang chữ), viết migration để máy ai cũng chạy giống nhau:

| Lệnh | Tác dụng |
|---|---|
| `npm run migrate` | Chạy các migration chưa chạy (đã chạy thì bỏ qua) |
| `npm run migrate -- status` | Xem migration nào đã chạy `[x]`, chưa chạy `[ ]` |
| `npm run migrate -- down` | Hoàn tác migration gần nhất |
| `docker compose exec app npm run migrate:prod` | Chạy trong container khi backend chạy bằng Docker |

Viết migration mới: tạo `src/database/migrations/<YYYYMMDD>-<tên>.ts` có hai hàm `up(db)` và `down(db)` (xem file `20261212-item-condition-text.ts`), rồi thêm vào cuối mảng trong `migrations/index.ts`. Viết sao cho chạy được cả trên CSDL mới lẫn CSDL mà DB_SYNC đã sửa. Danh sách đã chạy lưu ở bảng `SequelizeMeta`.

## 6. Quy trình Git

Theo mục 12 của [chuan-chung.md](chuan-chung.md):

```bash
git checkout dev && git pull
git checkout -b feature/<module>/<mo-ta>      # ví dụ feature/gift/send-request
# ... code, commit nhỏ, thông điệp dạng: [gift] Thêm API gửi yêu cầu nhận đồ
git push -u origin feature/<module>/<mo-ta>
```

Rồi mở Pull Request vào `dev` trên GitHub, nhờ ít nhất một bạn xem lại. `main` chỉ nhận code từ `dev` khi đã chạy ổn.
Không đẩy `.env`, `node_modules`, `dist`, `uploads/`, `docker/`.

Đăng nhập GitHub khi `git push` hỏi: dùng Personal Access Token làm mật khẩu, hoặc cài GitHub CLI rồi `gh auth login`.

## 7. Sửa lỗi thường gặp

### 7.1. `Failed to start postgresql.service: Unit postgresql.service not found`
Ubuntu chưa cài PostgreSQL. Làm cách B ở bước 2.2, hoặc dùng Docker (cách A).

### 7.2. Backend báo `ECONNREFUSED 127.0.0.1:5432` hoặc `:6379`
PostgreSQL hoặc Redis chưa chạy: bật lại theo bước 2.2. Backend cần cả Redis mới chạy.

### 7.3. Quét QR báo `Failed to download remote update`
Điện thoại không tới được Metro (cổng 8081). Lần lượt:

1. Dòng `Metro: exp://...` có đúng IP Wi-Fi không? Nếu không, đặt `REACT_NATIVE_PACKAGER_HOSTNAME` như bước 4.
   Nếu `.env` không có tác dụng thì đặt trực tiếp trước khi chạy:
   - cmd: `set REACT_NATIVE_PACKAGER_HOSTNAME=192.168.0.102`
   - PowerShell: `$env:REACT_NATIVE_PACKAGER_HOSTNAME="192.168.0.102"`
   (chỉ có tác dụng trong cửa sổ terminal đó)
2. Mở `http://<IP>:8081` trên trình duyệt điện thoại. Không vào được → tường lửa: chạy lệnh mở cổng 8081 ở bước 3, Wi-Fi để Private.
3. Vẫn không được: `npx expo start --tunnel` (đi qua Internet, lần đầu chọn Yes để cài `@expo/ngrok`).

### 7.4. App mở được nhưng báo "Không có kết nối mạng"
App không gọi được backend: kiểm tra `EXPO_PUBLIC_API_URL` trong `.env` (phải là IP Wi-Fi, **không** phải `localhost`),
mở thử `http://<IP>:3000/api/health` trên điện thoại, chạy lại `npx expo start -c`. Nếu đã khởi động lại máy, làm lại phần portproxy ở bước 3.

### 7.5. Lỗi 429 Too Many Requests
Backend giới hạn số lần gọi API mỗi IP. Tăng `THROTTLE_LIMIT` trong `backend/.env` (mặc định mẫu là 100) rồi chạy lại backend.

### 7.6. `$env:... The filename, directory name, or volume label syntax is incorrect`
Bạn đang gõ lệnh PowerShell trong cmd. Trong cmd dùng `set TÊN=giá_trị`.

### 7.7. Expo Go báo phiên bản SDK không hợp
App dùng Expo SDK 58. Cập nhật Expo Go lên bản mới nhất từ CH Play / App Store.
