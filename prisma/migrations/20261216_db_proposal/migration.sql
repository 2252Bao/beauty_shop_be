-- =====================================================================
-- Nâng cấp DB ĐANG CÓ DỮ LIỆU của nhánh feat/fe-contract theo đề xuất
-- "SE100_De_xuat_thay_doi_Database" (đã lọc phần BE đã có sẵn).
-- DB dựng mới thì KHÔNG cần tệp này: dùng prisma/schema.sql (npm run db:apply-sql).
--
-- Chạy:   psql "<DATABASE_URL không có ?schema=public>" -v ON_ERROR_STOP=1 -f prisma/migrations/20261216_db_proposal/migration.sql
-- Sao lưu DB trước khi chạy. Cả tệp nằm trong một transaction: lỗi ở đâu thì không đổi gì.
-- =====================================================================
BEGIN;

-- ---------- 1. PRODUCTS: nhiều loại da ----------
-- "DRY,SENSITIVE" -> {DRY,SENSITIVE}; NULL hoặc rỗng -> {}
ALTER TABLE "PRODUCTS"
  ALTER COLUMN "skin_type" TYPE VARCHAR(30)[] USING (
    CASE
      WHEN "skin_type" IS NULL OR btrim("skin_type") = '' THEN ARRAY[]::VARCHAR(30)[]
      ELSE array_remove(string_to_array(replace("skin_type", ' ', ''), ','), '')::VARCHAR(30)[]
    END
  ),
  ALTER COLUMN "skin_type" SET DEFAULT ARRAY[]::VARCHAR(30)[];

-- ---------- 2. BATCHES: tồn kho/kệ và khóa kệ riêng ----------
ALTER TABLE "BATCHES" ADD COLUMN "display_locked_by_check_id" INTEGER;

-- GIẢ ĐỊNH: code nhánh feat/fe-contract chưa ghi warehouse_quantity, nên mọi lô đang = 0 là "chưa biết vị trí".
-- Tạm coi CẢ LÔ ĐANG Ở KHO (như mock FE mới). Sau đó cửa hàng lập phiếu điều chuyển kho -> kệ theo thực tế.
UPDATE "BATCHES" SET "warehouse_quantity" = "on_hand_qty" WHERE "warehouse_quantity" = 0;

-- Bảng DISPLAY_STOCK cũ trùng với warehouse_quantity (tồn kệ = on_hand_qty - warehouse_quantity), không code nào dùng.
DROP TABLE IF EXISTS "DISPLAY_STOCK";

-- ---------- 3. TRANSFER_NOTE_ITEMS: tồn trước/sau điều chuyển ----------
ALTER TABLE "TRANSFER_NOTE_ITEMS"
  ADD COLUMN "warehouse_before" INTEGER,
  ADD COLUMN "warehouse_after" INTEGER,
  ADD COLUMN "display_before" INTEGER,
  ADD COLUMN "display_after" INTEGER;

-- ---------- 4. INVENTORY_CHECKS: lịch + phiếu ----------
ALTER TABLE "INVENTORY_CHECKS"
  ADD COLUMN "record_type" VARCHAR(10) NOT NULL DEFAULT 'CHECK',
  ADD COLUMN "schedule_id" INTEGER,
  ADD COLUMN "created_at" TIMESTAMP(3),
  ADD COLUMN "cancel_reason" TEXT,
  ALTER COLUMN "snapshot_at" DROP NOT NULL;
UPDATE "INVENTORY_CHECKS" SET "created_at" = "snapshot_at";
ALTER TABLE "INVENTORY_CHECKS"
  ALTER COLUMN "created_at" SET NOT NULL,
  ALTER COLUMN "created_at" SET DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "INVENTORY_CHECKS_schedule_id_idx" ON "INVENTORY_CHECKS"("schedule_id");
CREATE INDEX "INVENTORY_CHECKS_record_type_status_idx" ON "INVENTORY_CHECKS"("record_type", "status");

CREATE TABLE "INVENTORY_CHECK_SCOPES" (
    "scope_id" SERIAL NOT NULL,
    "check_id" INTEGER NOT NULL,
    "batch_id" INTEGER,
    "product_id" INTEGER,

    CONSTRAINT "INVENTORY_CHECK_SCOPES_pkey" PRIMARY KEY ("scope_id")
);
CREATE UNIQUE INDEX "INVENTORY_CHECK_SCOPES_check_id_batch_id_key" ON "INVENTORY_CHECK_SCOPES"("check_id", "batch_id");
CREATE UNIQUE INDEX "INVENTORY_CHECK_SCOPES_check_id_product_id_key" ON "INVENTORY_CHECK_SCOPES"("check_id", "product_id");

CREATE TABLE "INVENTORY_CHECK_VERIFIED_LOTS" (
    "verified_lot_id" SERIAL NOT NULL,
    "check_detail_id" INTEGER NOT NULL,
    "batch_id" INTEGER NOT NULL,
    "quantity_change" INTEGER NOT NULL,

    CONSTRAINT "INVENTORY_CHECK_VERIFIED_LOTS_pkey" PRIMARY KEY ("verified_lot_id")
);
CREATE UNIQUE INDEX "INVENTORY_CHECK_VERIFIED_LOTS_check_detail_id_batch_id_key" ON "INVENTORY_CHECK_VERIFIED_LOTS"("check_detail_id", "batch_id");

-- ---------- 5. Xuất hủy để ngừng kinh doanh: chuỗi "1,2" -> bảng nối ----------
CREATE TABLE "DISPOSAL_DISCONTINUE_PRODUCTS" (
    "disposal_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,

    CONSTRAINT "DISPOSAL_DISCONTINUE_PRODUCTS_pkey" PRIMARY KEY ("disposal_id","product_id")
);
CREATE INDEX "DISPOSAL_DISCONTINUE_PRODUCTS_product_id_idx" ON "DISPOSAL_DISCONTINUE_PRODUCTS"("product_id");

INSERT INTO "DISPOSAL_DISCONTINUE_PRODUCTS" ("disposal_id", "product_id")
SELECT d."disposal_id", x.pid::INTEGER
FROM "DISPOSAL_REQUESTS" d
CROSS JOIN LATERAL unnest(string_to_array(replace(d."discontinue_product_ids", ' ', ''), ',')) AS x(pid)
WHERE d."discontinue_product_ids" IS NOT NULL
  AND x.pid ~ '^[0-9]+$'
  AND EXISTS (SELECT 1 FROM "PRODUCTS" p WHERE p."product_id" = x.pid::INTEGER)
ON CONFLICT DO NOTHING;

ALTER TABLE "DISPOSAL_REQUESTS" DROP COLUMN "discontinue_product_ids";

-- ---------- 6. Bán hàng / đổi trả: làm tròn tiền mặt, vị trí xuất hàng ----------
-- Doanh thu và tích điểm tính theo total_amount - rounding_adjustment (trước làm tròn).
ALTER TABLE "ORDERS" ADD COLUMN "rounding_adjustment" DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE "RETURN_ORDERS" ADD COLUMN "rounding_adjustment" DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE "ORDER_DETAILS"
  ADD COLUMN "warehouse_before" INTEGER,
  ADD COLUMN "display_before" INTEGER,
  ADD COLUMN "warehouse_taken_qty" INTEGER;

-- ---------- 7. Khóa ngoại ----------
ALTER TABLE "BATCHES" ADD CONSTRAINT "BATCHES_display_locked_by_check_id_fkey" FOREIGN KEY ("display_locked_by_check_id") REFERENCES "INVENTORY_CHECKS"("check_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "INVENTORY_CHECKS" ADD CONSTRAINT "INVENTORY_CHECKS_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "INVENTORY_CHECKS"("check_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "INVENTORY_CHECK_SCOPES" ADD CONSTRAINT "INVENTORY_CHECK_SCOPES_check_id_fkey" FOREIGN KEY ("check_id") REFERENCES "INVENTORY_CHECKS"("check_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "INVENTORY_CHECK_SCOPES" ADD CONSTRAINT "INVENTORY_CHECK_SCOPES_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "BATCHES"("batch_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "INVENTORY_CHECK_SCOPES" ADD CONSTRAINT "INVENTORY_CHECK_SCOPES_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "PRODUCTS"("product_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "INVENTORY_CHECK_VERIFIED_LOTS" ADD CONSTRAINT "INVENTORY_CHECK_VERIFIED_LOTS_check_detail_id_fkey" FOREIGN KEY ("check_detail_id") REFERENCES "INVENTORY_CHECK_DETAILS"("check_detail_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "INVENTORY_CHECK_VERIFIED_LOTS" ADD CONSTRAINT "INVENTORY_CHECK_VERIFIED_LOTS_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "BATCHES"("batch_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DISPOSAL_DISCONTINUE_PRODUCTS" ADD CONSTRAINT "DISPOSAL_DISCONTINUE_PRODUCTS_disposal_id_fkey" FOREIGN KEY ("disposal_id") REFERENCES "DISPOSAL_REQUESTS"("disposal_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DISPOSAL_DISCONTINUE_PRODUCTS" ADD CONSTRAINT "DISPOSAL_DISCONTINUE_PRODUCTS_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "PRODUCTS"("product_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------- 8. Ràng buộc CHECK (giống cuối prisma/schema.sql) ----------
ALTER TABLE "BATCHES" ADD CONSTRAINT "BATCHES_warehouse_quantity_range_check" CHECK ("warehouse_quantity" >= 0 AND "warehouse_quantity" <= "on_hand_qty");
ALTER TABLE "BATCHES" ADD CONSTRAINT "BATCHES_blocked_qty_range_check" CHECK ("blocked_qty" >= 0 AND "blocked_qty" <= "on_hand_qty");
ALTER TABLE "INVENTORY_CHECKS" ADD CONSTRAINT "INVENTORY_CHECKS_record_type_check" CHECK ("record_type" IN ('SCHEDULE', 'CHECK'));
ALTER TABLE "INVENTORY_CHECKS" ADD CONSTRAINT "INVENTORY_CHECKS_check_type_check" CHECK ("check_type" IN ('WAREHOUSE', 'DISPLAY'));
ALTER TABLE "INVENTORY_CHECKS" ADD CONSTRAINT "INVENTORY_CHECKS_snapshot_required_check" CHECK ("record_type" = 'SCHEDULE' OR "snapshot_at" IS NOT NULL);
ALTER TABLE "INVENTORY_CHECKS" ADD CONSTRAINT "INVENTORY_CHECKS_schedule_parent_check" CHECK ("record_type" = 'CHECK' OR "schedule_id" IS NULL);
ALTER TABLE "INVENTORY_CHECK_SCOPES" ADD CONSTRAINT "INVENTORY_CHECK_SCOPES_one_target_check" CHECK (num_nonnulls("batch_id", "product_id") = 1);
ALTER TABLE "INVENTORY_CHECK_VERIFIED_LOTS" ADD CONSTRAINT "INVENTORY_CHECK_VERIFIED_LOTS_nonzero_check" CHECK ("quantity_change" <> 0);
ALTER TABLE "ORDER_DETAILS" ADD CONSTRAINT "ORDER_DETAILS_source_location_check" CHECK ("source_location" IN ('WAREHOUSE', 'DISPLAY', 'MIXED'));

-- ---------- 9. Quyền điều chuyển kho <-> kệ ----------
SELECT setval(pg_get_serial_sequence('"PERMISSIONS"', 'permission_id'), GREATEST((SELECT MAX("permission_id") FROM "PERMISSIONS"), 1));
INSERT INTO "PERMISSIONS" ("permission_code", "permission_name", "module", "description") VALUES
  ('STOCK_TRANSFER_VIEW', 'Xem phiếu điều chuyển hàng giữa kho và kệ', 'INVENTORY', 'STK-TRANSFER'),
  ('STOCK_TRANSFER_CREATE', 'Lập phiếu điều chuyển hàng giữa kho và kệ', 'INVENTORY', 'STK-TRANSFER')
ON CONFLICT ("permission_code") DO NOTHING;

INSERT INTO "ROLE_PERMISSIONS" ("role_id", "permission_id")
SELECT r."role_id", p."permission_id"
FROM (VALUES
  ('ADMIN', 'STOCK_TRANSFER_VIEW'),
  ('ADMIN', 'STOCK_TRANSFER_CREATE'),
  ('STORE_MANAGER', 'STOCK_TRANSFER_VIEW'),
  ('INVENTORY_STAFF', 'STOCK_TRANSFER_VIEW'),
  ('INVENTORY_STAFF', 'STOCK_TRANSFER_CREATE')
) AS m(role_code, permission_code)
JOIN "ROLES" r ON r."role_code" = m.role_code
JOIN "PERMISSIONS" p ON p."permission_code" = m.permission_code
ON CONFLICT DO NOTHING;

COMMIT;
