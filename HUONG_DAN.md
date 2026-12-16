# Hướng dẫn chạy nhanh (BE + FE)

BE làm theo `SE100-FE/client/docs/API-CONTRACT.md`. FE dùng nhánh `feat/backend-integration` của repo SE100-FE.

## 1. Database

Cần PostgreSQL. Không có thì chạy bằng Docker:

```sh
docker run -d --name beauty-shop-pg -e POSTGRES_PASSWORD=<mat-khau> -e POSTGRES_DB=beauty_shop_dev -p 5433:5432 postgres:16-alpine
```

## 2. Backend (`beauty_shop_be`)

```sh
npm install
copy .env.example .env      # sửa DATABASE_URL, DIRECT_URL (cổng 5433 nếu dùng Docker) và JWT_SECRET (>= 32 ký tự)
```

Nạp dữ liệu, chọn **một** trong hai cách:

- **Từ bản sao lưu** (`backup/beauty_shop_db_backup.sql`, gồm cả bảng và dữ liệu):
  ```sh
  docker exec -i beauty-shop-pg psql -U postgres -d beauty_shop_dev < backup/beauty_shop_db_backup.sql
  ```
- **Dựng mới + dữ liệu mẫu:**
  ```sh
  npx prisma db push          # máy bị Smart App Control chặn Prisma thì dùng: npm run db:apply-sql
  npm run db:seed             # seed lại từ đầu: npm run db:seed -- --reset
  ```
- **Nâng cấp DB đang có dữ liệu** (dựng trước 16/12/2026, hoặc vừa nạp `backup/beauty_shop_db_backup.sql`): sao lưu rồi chạy một lần
  ```sh
  docker exec -i beauty-shop-pg psql -U postgres -d beauty_shop_dev -v ON_ERROR_STOP=1 < prisma/migrations/20261216_db_proposal/migration.sql
  ```
  Tệp này thêm lịch/phạm vi kiểm kê, khóa kệ, làm tròn tiền mặt, quyền điều chuyển; đổi loại da sang mảng; bỏ bảng `DISPLAY_STOCK`.
  Lô chưa có tồn kho (`warehouse_quantity = 0`) được coi là nằm hết trong kho. Lỗi ở đâu thì không đổi gì (một transaction).

Chạy: `npm run dev` → http://localhost:3000 (kiểm tra `GET /api/health`).

## 3. Frontend (`SE100-FE/client`)

```sh
npm install
```

Tạo file `.env.development.local`:

```
VITE_USE_MOCK=false
VITE_BACKEND_URL=http://localhost:3000
```

Chạy: `npm run dev` → http://localhost:5173

## 4. Tài khoản test

Mật khẩu chung: **`Password@123`** (đăng nhập bằng tên đăng nhập hoặc mã nhân viên).

| Tên đăng nhập | Mã NV | Vai trò | Ghi chú |
|---|---|---|---|
| `admin` | NV0001 | Chủ cửa hàng | Toàn quyền, quản lý tài khoản & phân quyền |
| `manager01` | NV0002 | Quản lý | Duyệt kiểm kho/xuất hủy, khuyến mãi, báo cáo |
| `cashier01` | NV0003 | Thu ngân | Mở ca trước khi bán, đổi trả, chốt ca |
| `inventory01` | NV0004 | Nhân viên kho | Nhập kho, kiểm kho, lập phiếu xuất |
| `newstaff` | NV0005 | Thu ngân | Bị bắt đổi mật khẩu lần đầu |
| `trang.bui` | NV0006 | Thu ngân | Đang bị khóa (để test đăng nhập bị chặn) |

Sai mật khẩu 5 lần sẽ khóa tạm 15 phút; `admin` mở khóa ở mục quản lý người dùng.

## 5. Kiểm thử trên backend thật (tùy chọn)

Ở `SE100-FE/client`, khi BE đang chạy và container `beauty-shop-pg` có bản chụp seed (xem `e2e/backend-reset.ts`):

- `npx vitest run --config vitest.backend.config.ts`: 149 test luồng API (145 qua; 4 test chỉ dành cho mock).
- `npx playwright test --config playwright.backend.config.ts`: E2E giao diện (14 test cũ hỏng sẵn cả trên mock).

Trên Windows nên chạy từ đường dẫn ghi hoa ổ đĩa (`D:\...`), nếu không Vitest có thể báo "failed to find the runner".
