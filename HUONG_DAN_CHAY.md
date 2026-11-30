# Hướng Dẫn Chạy & Kết Nối Nhiều Thiết Bị (Local, Docker, Cloudflare Tunnel)

Tài liệu này hướng dẫn chi tiết cách khởi chạy hệ thống **Museum Multilingual Smart Audio Guide** ở 3 chế độ: **Local (Dev)**, **Docker Compose**, và **Cloudflare Tunnel** (`cloudflared.exe` có sẵn ở thư mục gốc) để điện thoại và các thiết bị khác cùng kết nối, quét QR và thử nghiệm GPS.

---

## Thông số cổng & tài khoản mặc định

| Thành phần | Cổng mặc định | Ghi chú |
| :--- | :---: | :--- |
| Frontend (Local Vite Dev) | `3000` | Tự proxy `/api` và `/uploads` sang `http://localhost:4000` |
| Frontend (Docker Nginx) | `8080` (`8080:80`) | Phục vụ Web SPA + reverse proxy `/api` & `/uploads` (tối đa `35MB`) |
| Backend (Express + MSSQL) | `4000` | REST API (`/api/...`) + static `/uploads` |
| SQL Server (Host Windows) | `1433` | Database `MuseumGuide` (`12` bảng) |
| Admin CMS mặc định | — | `admin@museum.vn` / `admin123` (khai báo trong `backend/.env`) |

---

## 1. Chạy Local (Không dùng Docker)

### Cách 1A: Chỉ chạy Web Demo (Không cần SQL Server / Backend)
Phù hợp khi cần xem nhanh giao diện Visitor & Admin ở chế độ Demo (`localStorage` + dữ liệu JSON đóng gói sẵn):

```powershell
cd frontend
npm install
npm run dev -- --host
```
- Trên máy hiện tại: mở `http://localhost:3000` (Visitor) hoặc `http://localhost:3000/admin` (Admin).
- Máy khác cùng Wi-Fi/LAN: mở `http://<IP-LAN>:3000` *(lưu ý: điện thoại cần HTTPS từ Cloudflare Tunnel ở Mục 3 để bật Camera/GPS)*.

### Cách 1B: Chạy đầy đủ Frontend + Backend + SQL Server Local
1. **Cấu hình `backend/.env`:** Sao chép từ `backend/.env.example` và điền thông tin SQL Server:
   ```env
   PORT=4000
   DB_SERVER=localhost
   DB_INSTANCE=
   DB_PORT=1433
   DB_NAME=MuseumGuide
   DB_USER=sa
   DB_PASSWORD=<mat_khau_sa_cua_ban>
   DB_ENCRYPT=false
   DB_TRUST_CERT=true
   JWT_SECRET=doi-chuoi-nay-thanh-chuoi-ngau-nhien-dai
   JWT_EXPIRES_IN=8h
   CORS_ORIGIN=http://localhost:3000
   ADMIN_EMAIL=admin@museum.vn
   ADMIN_PASSWORD=admin123
   ```
   *(Nếu dùng SQL Server Express named instance `SQLEXPRESS`, đặt `DB_INSTANCE=SQLEXPRESS` và để trống `DB_PORT`.)*

2. **Khởi tạo DB, seed dữ liệu mẫu và chạy Backend:**
   ```powershell
   cd backend
   npm install
   npm run db:migrate
   npm run db:seed
   npm run dev
   ```
   Backend chạy tại `http://localhost:4000` (kiểm tra nhanh bằng `http://localhost:4000/api/museum`).

3. **Chạy Frontend (terminal mới):**
   File `frontend/.env.development` đã đặt sẵn `VITE_API_URL=/api`, nên mọi request `/api` sẽ tự đi qua Vite proxy sang `localhost:4000`:
   ```powershell
   cd frontend
   npm install
   npm run dev -- --host
   ```

### Cách 1C: Chạy Mobile App (Expo Android)
- **Chế độ Offline-First (mặc định):** Không cần chạy Backend, toàn bộ 15 hiện vật, ảnh, sơ đồ và 76 file âm thanh đã được đóng gói sẵn trong app:
  ```powershell
  cd mobile
  npm install
  npx expo start
  ```
- **Kết nối Mobile tới Backend (nếu muốn đồng bộ dữ liệu live):**
  - Tạo file `mobile/.env` từ `mobile/.env.example`:
    ```env
    EXPO_PUBLIC_API_URL=http://<IP-LAN>:4000/api
    ```
  - Hoặc mở app trên điện thoại → vào tab **Thông tin** → nhập URL backend (`http://<IP-LAN>:4000/api` hoặc `https://<link-cloudflare>/api`).

---

## 2. Chạy bằng Docker Compose (Khuyên dùng khi Demo nhiều máy)

`docker-compose.yml` chạy đồng thời 2 container: `museum_frontend` (Nginx cổng `8080`) và `museum_backend` (Node.js cổng `4000`), kết nối tới SQL Server cài trên máy Windows qua `host.docker.internal:1433`.

### Bước 1: Chuẩn bị SQL Server & file `backend/.env`
1. Mở **SQL Server Configuration Manager** → **SQL Server Network Configuration** → bật **TCP/IP** (cổng `1433` ở IPAll) → khởi động lại dịch vụ SQL Server.
2. Đảm bảo đã tạo `backend/.env` đúng `DB_USER`, `DB_PASSWORD`, `JWT_SECRET` (nếu chưa migrate/seed, chạy `cd backend; npm run db:migrate; npm run db:seed` 1 lần trước).

### Bước 2: Build và khởi chạy container
```powershell
docker compose up -d --build
```
Kiểm tra trạng thái:
```powershell
docker compose ps
```
- Truy cập trên máy chủ: `http://localhost:8080` (Visitor) và `http://localhost:8080/admin` (Admin).
- Xem log nếu cần: `docker compose logs -f backend` hoặc `docker compose logs -f frontend`.
- Dừng hệ thống: `docker compose down` *(dữ liệu ảnh/audio upload được giữ an toàn trong Docker volume `museum_uploads`)*.

> **Lưu ý khi máy khác trong LAN truy cập `http://<IP-LAN>:8080`:**
> - Toàn bộ request API từ trình duyệt đi qua `/api` trên Nginx (`:8080`) nên **cùng origin**, không bị lỗi CORS.
> - Tuy nhiên, Chrome/Safari trên điện thoại **chỉ cho phép bật Camera (quét QR) và GPS trên `https://`** (hoặc `localhost`). Vì vậy, khi test trên điện thoại thật, hãy dùng **Cloudflare Tunnel** ở Mục 3.

---

## 3. Kết nối nhiều thiết bị qua Cloudflare Tunnel (`cloudflared.exe`)

Trong thư mục gốc repo đã có sẵn **`cloudflared.exe`**. Cloudflare Tunnel giúp tạo ngay một đường dẫn **`https://...trycloudflare.com`** công khai để:
1. Điện thoại dùng 4G/5G hoặc Wi-Fi khác mạng vẫn truy cập được vào máy bạn.
2. Trình duyệt điện thoại (iOS Safari / Android Chrome) cấp đầy đủ quyền **Camera quét mã QR** và **Định vị GPS** nhờ kết nối **HTTPS**.

### Trường hợp A: Đang chạy Docker (`:8080`) — Khuyên dùng
Chỉ cần **1 lệnh duy nhất** vì Nginx cổng `8080` đã phục vụ cả Web lẫn `/api` và `/uploads`:
```powershell
.\cloudflared.exe tunnel --url http://localhost:8080
```
Màn hình terminal sẽ hiện đường dẫn dạng:
```text
https://xxxx-xxxx-xxxx.trycloudflare.com
```
Gửi link này cho điện thoại / máy tính khác để truy cập trực tiếp (cả Visitor lẫn `/admin`).
- Nếu cần kết nối **Mobile App Android** tới Backend thông qua cùng link này, nhập vào app:
  `https://xxxx-xxxx-xxxx.trycloudflare.com/api`

### Trường hợp B: Đang chạy Local Dev (`Vite :3000` + `Backend :4000`)
- Mở tunnel cho Frontend (đã proxy sẵn `/api` sang `:4000`):
  ```powershell
  .\cloudflared.exe tunnel --url http://localhost:3000
  ```
- Nếu chỉ cần mở riêng API cho Mobile App khi Backend đang chạy ở `:4000`:
  ```powershell
  .\cloudflared.exe tunnel --url http://localhost:4000
  ```
  *(Lưu ý: Khi chạy Vite dev `:3000` qua Cloudflare Tunnel, nếu Vite báo lỗi `Blocked request. This host (...) is not allowed`, hãy dùng **Trường hợp A — Docker `:8080`** hoặc bật `server.allowedHosts: true` trong `frontend/vite.config.ts`.)*

---

## 4. Mở Firewall Windows & Xử lý lỗi thường gặp

### Lấy IP LAN của máy chủ (khi kết nối nội bộ không qua Cloudflare)
```powershell
ipconfig
```
Tìm dòng `IPv4 Address` (ví dụ `192.168.1.150`). Nếu thiết bị khác cùng Wi-Fi không vào được `http://<IP-LAN>:8080` hoặc `:4000`, mở Firewall Windows bằng PowerShell (quyền Administrator):
```powershell
New-NetFirewallRule -DisplayName "Museum Guide Web 8080" -Direction Inbound -LocalPort 8080 -Protocol TCP -Action Allow
New-NetFirewallRule -DisplayName "Museum Guide API 4000" -Direction Inbound -LocalPort 4000 -Protocol TCP -Action Allow
```

### Bảng lỗi thường gặp
| Hiện tượng | Nguyên nhân | Cách xử lý |
| :--- | :--- | :--- |
| Điện thoại mở `http://<IP-LAN>:8080` nhưng không bật được Camera / GPS | Trình duyệt di động chặn Camera & Geolocation trên HTTP không bảo mật | Chạy `.\cloudflared.exe tunnel --url http://localhost:8080` và truy cập bằng link `https://...trycloudflare.com` |
| Backend trong Docker báo không kết nối được SQL Server | SQL Server chưa bật TCP/IP hoặc Firewall chặn cổng `1433` | Bật TCP/IP cổng `1433` trong SQL Server Configuration Manager, mở inbound port `1433` (hoặc restart SQL Server) |
| Web hiện dữ liệu mẫu dù đã bật Docker/Backend | Backend chưa khởi động hoặc chưa chạy `migrate` + `seed` | Kiểm tra `docker compose logs backend` và truy cập thử `http://localhost:8080/api/museum` |
| Đổi link Cloudflare mới thì QR cũ in ra không mở được | Link `trycloudflare.com` đổi mỗi lần chạy lại tunnel | Dùng link mới tạo lại QR trong mục **Quản lý Hiện vật & QR**, hoặc cấu hình Cloudflare Named Tunnel cố định domain |

---

## 5. Setup & Kết nối SQL Server + SSMS từ đầu

### Bước 1: Bật dịch vụ SQL Server trên Windows
Nhấn `Win + R`, gõ `services.msc` → tìm **`SQL Server (MSSQLSERVER)`** → bấm **Start** (hoặc mở PowerShell quyền **Administrator** chạy):
```powershell
Start-Service MSSQLSERVER
Set-Service MSSQLSERVER -StartupType Automatic
```

### Bước 2: Điền màn hình **Connect to Server** trong SSMS (lần đầu)
- **Server type:** `Database Engine`
- **Server name:** `localhost` *(hoặc dấu `.` — nếu máy cài bản Express thì là `.\SQLEXPRESS`)*
- **Authentication:** `Windows Authentication`
- *(Nếu dùng SSMS 20+ bị báo lỗi chứng chỉ SSL, chọn **Encryption:** `Optional` hoặc tick **Trust server certificate**)*
- Bấm **Connect**.

### Bước 3: Bật tài khoản `sa` (để Backend Node.js & Docker đăng nhập được)
1. Trong SSMS, chuột phải vào **tên Server** ở dòng trên cùng (Object Explorer) → **Properties** → mục **Security** → chọn **`SQL Server and Windows Authentication mode`** → **OK**.
2. Mở **Security** → **Logins** → chuột phải **`sa`** → **Properties**:
   - Tab **General**: đặt **Password** & **Confirm password** (khớp với `DB_PASSWORD` trong `backend/.env`).
   - Tab **Status**: chọn **Grant** và **Enabled** → **OK**.
3. Chuột phải lại **tên Server** trong SSMS → **Restart**.

### Bước 4: Bật TCP/IP cổng `1433` (cho Node.js & Docker)
1. Mở **SQL Server Configuration Manager** → **SQL Server Network Configuration** → **Protocols for MSSQLSERVER**.
2. Chuột phải **TCP/IP** → **Enable**.
3. Chuột phải **TCP/IP** → **Properties** → tab **IP Addresses** → kéo xuống cuối mục **IPAll** → điền **TCP Port = `1433`** (xóa `TCP Dynamic Ports` nếu có) → **OK**.
4. Khởi động lại **`SQL Server (MSSQLSERVER)`** (trong `services.msc` hoặc SSMS).

### Bước 5: Kiểm tra & khởi tạo Database tự động
1. Trên SSMS, thử **Connect** lại với **Authentication:** `SQL Server Authentication`, **Login:** `sa`, **Password:** mật khẩu bạn vừa đặt.
2. Không cần tạo database hay chạy file `.sql` bằng tay — chỉ cần chạy ở thư mục `backend/`:
   ```powershell
   cd backend
   npm install
   npm run db:migrate
   npm run db:seed
   npm run dev
   ```
   Lệnh `db:migrate` sẽ tự tạo database `MuseumGuide` và đủ `12` bảng, còn `db:seed` sẽ nạp sẵn tài khoản admin (`admin@museum.vn` / `admin123`) và `15` hiện vật mẫu.
