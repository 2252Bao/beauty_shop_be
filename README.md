# Backend BS

Backend được xây dựng bằng Node.js, Express, TypeScript, Prisma và PostgreSQL.

## Yêu cầu

- Node.js phiên bản 20 trở lên
- PostgreSQL

## Cài đặt và chạy local

API làm đúng theo `SE100-FE/client/docs/API-CONTRACT.md` (102 endpoint). Thuật toán tính giá 4 tầng, trả hàng, báo cáo dùng chung code với FE (`src/domain`, chép từ `SE100-FE/client/src/domain`).

1. `npm install`
2. `Copy-Item .env.example .env`, sửa `DATABASE_URL`, `DIRECT_URL` (database local riêng) và `JWT_SECRET` (≥ 32 ký tự ngẫu nhiên). Không có Postgres thì chạy bằng Docker:
   ```sh
   docker run -d --name beauty-shop-pg -e POSTGRES_PASSWORD=<mật-khẩu> -e POSTGRES_DB=beauty_shop_dev -p 5433:5432 postgres:16-alpine
   ```
3. Dựng bảng: `npx prisma db push`. Máy bật Windows Smart App Control sẽ chặn schema-engine của Prisma; khi đó dùng `npm run db:apply-sql` (dựng từ `prisma/schema.sql`, tự tạo database nếu chưa có).
4. Dữ liệu mẫu (giống hệt mock FE, ngày dời theo hôm nay): `npm run db:seed`; xóa và seed lại: `npm run db:seed -- --reset`. Mật khẩu chung `Password@123` (đổi bằng biến `SEED_COMMON_PASSWORD`). Tài khoản: `admin`, `manager01`, `cashier01`, `inventory01`, `newstaff` (bắt đổi mật khẩu), `trang.bui` (bị khóa).
5. `npm run dev` → `http://localhost:3000`, kiểm tra `GET /api/health`.

FE gọi BE thật: tạo `SE100-FE/client/.env.development.local` với `VITE_USE_MOCK=false` và `VITE_BACKEND_URL=http://localhost:3000`, rồi `npm run dev` ở FE.

### Cập nhật dữ liệu

FE lấy dữ liệu qua REST API; nhấn F5 để tải lại thay đổi từ máy khác.
F5 không tự đồng bộ liên tục và có thể làm mất dữ liệu đang nhập chưa lưu, kể cả giỏ hàng chưa lưu nháp.
Nếu không tải lại được quyền hoặc dữ liệu, cần kiểm tra kết nối và thử lại.

Ngừng kinh doanh sản phẩm yêu cầu quyền `PRODUCT_MANAGE` và vai trò `ADMIN` hoặc `STORE_MANAGER`.
Nhân viên kho vẫn có thể thêm, sửa sản phẩm theo quyền được cấp.


### QR chuyển khoản với SePay

Thiết lập `SEPAY_PAYMENT_MODE=sandbox` cùng mã ngân hàng, số tài khoản và API key webhook trong `.env`.
Test Mode dùng giao dịch giả, không chuyển tiền thật và webhook vẫn chạy qua `SePay CLI` về BE local.

- Đơn chuyển khoản được tạo ở trạng thái `PENDING_PAYMENT`; chưa trừ tồn, chưa vào doanh thu.
- BE chỉ hoàn tất khi webhook là tiền vào, khớp mã đơn và số tiền.
- `paymentTransactionId` được lưu duy nhất để webhook gửi lặp không xử lý hai lần.
- Khi demo Live, đổi chế độ sang `live` và dùng tài khoản thật; mọi giao dịch tạo trên Live đều là giao dịch thật.
- Tạo webhook Test Mode dùng xác thực API key, sau đó chạy: `sepay webhook listen --forward localhost:5000/api/v1/payments/sepay/webhook`.
- Khi dùng `sepay webhook listen` không có URL public, tạo webhook Test Mode kiểu “Không xác thực” và đặt `SEPAY_ALLOW_UNAUTHENTICATED_WEBHOOK=true`. Chỉ dùng cờ này trong sandbox.
- Khi webhook Live qua HTTPS, dùng API key và bắt buộc đặt `SEPAY_ALLOW_UNAUTHENTICATED_WEBHOOK=false`.
- Dashboard Test Mode: tạo giao dịch tiền vào bằng đúng `amount` và `payment.code` đang hiển thị trên POS.

### Khi đổi schema hoặc seed của FE

- Sau khi sửa `prisma/schema.prisma`: `npm run prisma:generate` và sinh lại `prisma/schema.sql` bằng `npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script > prisma/schema.sql`.
- Seed mock FE đổi: `npm run db:export-fe-seed` (đọc `../SE100-FE/client`) để cập nhật `prisma/seed-data.json`.

### Kiểm thử trên backend thật

Ở `SE100-FE/client` (backend đang chạy, container `beauty-shop-pg` có bản chụp seed như hướng dẫn trong `e2e/backend-reset.ts`):

- `npx vitest run --config vitest.backend.config.ts`: chạy 149 test luồng API của FE trên backend.
- `npx playwright test --config playwright.backend.config.ts`: chạy E2E giao diện trên backend.

### Cấu trúc

- `src/core`: router (đăng nhập, kiểm quyền theo `src/domain/permissions.ts`, ghi nhật ký), envelope lỗi/thành công, thời gian giờ VN.
- `src/api/*.ts`: một file một phân hệ, port từ `SE100-FE/client/src/mocks/handlers`.

## Bảo mật và làm việc nhóm

- Git bỏ qua `.env` và các file `.env.*`. File `.env.example` chỉ chứa mẫu.
- Không commit URL database, JWT secret, access/refresh token, mật khẩu seed hoặc dữ liệu thật của nhân viên/khách hàng.
- Cần tự tạo file `.env` và dùng database local riêng.
