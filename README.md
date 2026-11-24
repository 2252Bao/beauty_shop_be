# Backend BS

Backend được xây dựng bằng Node.js, Express, TypeScript, Prisma và PostgreSQL.

## Yêu cầu

- Node.js phiên bản 20 trở lên
- PostgreSQL

## Cài đặt và chạy local

1. Clone repository và cài các thư viện:

   ```sh
   npm install
   ```

2. Sao chép `.env.example` thành `.env` và cấu hình PostgreSQL local:

   ```powershell
   Copy-Item .env.example .env
   ```

   Cập nhật `DATABASE_URL` và `DIRECT_URL` để trỏ đến database local của bạn. Tạo một giá trị `JWT_SECRET` ngẫu nhiên, dài ít nhất 32 ký tự. Không dùng thông tin kết nối production cho môi trường phát triển local.

3. Tạo Prisma Client và cập nhật schema vào database phát triển:

   ```sh
   npm run prisma:generate
   npx prisma db push
   ```

4. Khởi động server phát triển:

   ```sh
   npm run dev
   ```

Mặc định API chạy tại `http://localhost:5000`. Gọi `GET /api/health` để kiểm tra server và kết nối database.

## Nạp dữ liệu mẫu

Seed tạo dữ liệu mẫu cho vai trò, quyền hạn, tài khoản, hạng khách hàng và khách hàng. Khi chạy lại, các tài khoản mẫu được cập nhật mật khẩu và thông tin hồ sơ. Chỉ chạy seed trên database local.

Đặt `SEED_COMMON_PASSWORD` trong phiên terminal hiện tại rồi chạy `npm run db:seed`. Ví dụ với PowerShell:

```powershell
$env:SEED_COMMON_PASSWORD = Read-Host "Nhập mật khẩu chỉ dùng cho dữ liệu mẫu"
npm run db:seed
Remove-Item Env:SEED_COMMON_PASSWORD
```

Seed không chứa mật khẩu mặc định. Không chạy trên database production hoặc database dùng chung.

## Các API chính

- `GET /api/health`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh-token`
- `POST /api/v1/auth/change-password` (yêu cầu Bearer token)
- `POST /api/v1/auth/logout` (yêu cầu Bearer token)
- `/api/v1/users`
- `/api/v1/rbac`
- `/api/v1/customers`
- `/api/v1/orders` (yêu cầu role `CASHIER`)
- `/api/v1/returns` (đổi trả, hoàn tiền và chính sách)
- `/api/v1/return-policies` (xem/cập nhật chính sách đổi trả)
- `/api/v1/shifts` (mở/chốt ca, thu chi và lịch sử ca)

Các API quản lý người dùng và quản trị RBAC yêu cầu đăng nhập bằng tài khoản có vai trò `ADMIN`.

## Bảo mật và làm việc nhóm

- Git bỏ qua `.env` và các file `.env.*`. File `.env.example` chỉ chứa mẫu.
- Không commit URL database, JWT secret, access/refresh token, mật khẩu seed hoặc dữ liệu thật của nhân viên/khách hàng.
- Cần tự tạo file `.env` và dùng database local riêng.
