-- CreateTable
CREATE TABLE "USERS" (
    "user_id" SERIAL NOT NULL,
    "employee_code" VARCHAR(20) NOT NULL,
    "username" VARCHAR(50) NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "full_name" VARCHAR(100) NOT NULL,
    "phone_number" VARCHAR(15) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    "failed_login_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMP(3),
    "must_change_password" BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" TIMESTAMP(3),
    "job_title" VARCHAR(100),
    "lock_reason" VARCHAR(255),
    "locked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "USERS_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "ROLES" (
    "role_id" SERIAL NOT NULL,
    "role_code" VARCHAR(50) NOT NULL,
    "role_name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(255),
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "short_code" VARCHAR(10),
    "badge_note" VARCHAR(100),

    CONSTRAINT "ROLES_pkey" PRIMARY KEY ("role_id")
);

-- CreateTable
CREATE TABLE "PERMISSIONS" (
    "permission_id" SERIAL NOT NULL,
    "permission_code" VARCHAR(100) NOT NULL,
    "permission_name" VARCHAR(100) NOT NULL,
    "module" VARCHAR(50) NOT NULL,
    "description" VARCHAR(255),

    CONSTRAINT "PERMISSIONS_pkey" PRIMARY KEY ("permission_id")
);

-- CreateTable
CREATE TABLE "USER_ROLES" (
    "user_id" INTEGER NOT NULL,
    "role_id" INTEGER NOT NULL,

    CONSTRAINT "USER_ROLES_pkey" PRIMARY KEY ("user_id","role_id")
);

-- CreateTable
CREATE TABLE "ROLE_PERMISSIONS" (
    "role_id" INTEGER NOT NULL,
    "permission_id" INTEGER NOT NULL,

    CONSTRAINT "ROLE_PERMISSIONS_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateTable
CREATE TABLE "AUDIT_LOGS" (
    "log_id" BIGSERIAL NOT NULL,
    "user_id" INTEGER,
    "action" VARCHAR(100) NOT NULL,
    "module" VARCHAR(50) NOT NULL,
    "entity_type" VARCHAR(50),
    "entity_id" BIGINT,
    "ip_address" VARCHAR(45),
    "details" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AUDIT_LOGS_pkey" PRIMARY KEY ("log_id")
);

-- CreateTable
CREATE TABLE "SYSTEM_SETTINGS" (
    "setting_key" VARCHAR(50) NOT NULL,
    "setting_value" VARCHAR(255) NOT NULL,
    "description" VARCHAR(255),
    "updated_by" INTEGER,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "SYSTEM_SETTINGS_pkey" PRIMARY KEY ("setting_key")
);

-- CreateTable
CREATE TABLE "REFRESH_TOKENS" (
    "token_id" BIGSERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "token_hash" VARCHAR(255) NOT NULL,
    "session_id" VARCHAR(64) NOT NULL DEFAULT '',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),

    CONSTRAINT "REFRESH_TOKENS_pkey" PRIMARY KEY ("token_id")
);

-- CreateTable
CREATE TABLE "CATEGORIES" (
    "category_id" SERIAL NOT NULL,
    "category_code" VARCHAR(50) NOT NULL,
    "category_name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(255),
    "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',

    CONSTRAINT "CATEGORIES_pkey" PRIMARY KEY ("category_id")
);

-- CreateTable
CREATE TABLE "BRANDS" (
    "brand_id" SERIAL NOT NULL,
    "brand_code" VARCHAR(50) NOT NULL,
    "brand_name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(255),
    "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',

    CONSTRAINT "BRANDS_pkey" PRIMARY KEY ("brand_id")
);

-- CreateTable
CREATE TABLE "PRODUCTS" (
    "product_id" SERIAL NOT NULL,
    "sku" VARCHAR(50) NOT NULL,
    "barcode" VARCHAR(50),
    "product_name" VARCHAR(255) NOT NULL,
    "category_id" INTEGER NOT NULL,
    "brand_id" INTEGER NOT NULL,
    "unit" VARCHAR(20) NOT NULL DEFAULT 'Chai',
    "volume" VARCHAR(30),
    "skin_type" VARCHAR(30)[] DEFAULT ARRAY[]::VARCHAR(30)[],
    "retail_price" DECIMAL(12,2) NOT NULL,
    "tax_rate" DECIMAL(4,2) NOT NULL DEFAULT 0.10,
    "min_stock_alert" INTEGER NOT NULL DEFAULT 5,
    "description" TEXT,
    "image_url" VARCHAR(255),
    "packaging_detail" VARCHAR(255),
    "shelf_life_months" INTEGER,
    "expiry_warning_days" INTEGER,
    "shelf_life_value" INTEGER,
    "shelf_life_unit" VARCHAR(10),
    "expiry_warning_value" INTEGER,
    "expiry_warning_unit" VARCHAR(10),
    "is_sellable" BOOLEAN NOT NULL DEFAULT true,
    "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "PRODUCTS_pkey" PRIMARY KEY ("product_id")
);

-- CreateTable
CREATE TABLE "PRODUCT_IMAGES" (
    "image_id" SERIAL NOT NULL,
    "product_id" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PRODUCT_IMAGES_pkey" PRIMARY KEY ("image_id")
);

-- CreateTable
CREATE TABLE "IDEMPOTENCY_KEYS" (
    "key" VARCHAR(100) NOT NULL,
    "scope" VARCHAR(50) NOT NULL,
    "resource_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IDEMPOTENCY_KEYS_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "BATCHES" (
    "batch_id" SERIAL NOT NULL,
    "product_id" INTEGER NOT NULL,
    "lot_code" VARCHAR(50) NOT NULL,
    "mfg_date" DATE,
    "exp_date" DATE NOT NULL,
    "cost_price" DECIMAL(12,2) NOT NULL,
    "on_hand_qty" INTEGER NOT NULL DEFAULT 0,
    "warehouse_quantity" INTEGER NOT NULL DEFAULT 0,
    "blocked_qty" INTEGER NOT NULL DEFAULT 0,
    "locked_by_check_id" INTEGER,
    "display_locked_by_check_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BATCHES_pkey" PRIMARY KEY ("batch_id")
);

-- CreateTable
CREATE TABLE "STOCK_MOVEMENTS" (
    "movement_id" BIGSERIAL NOT NULL,
    "batch_id" INTEGER NOT NULL,
    "reference_type" VARCHAR(30) NOT NULL,
    "reference_id" BIGINT NOT NULL,
    "quantity_change" INTEGER NOT NULL,
    "balance_after" INTEGER NOT NULL,
    "reason" VARCHAR(255),
    "created_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "STOCK_MOVEMENTS_pkey" PRIMARY KEY ("movement_id")
);

-- CreateTable
CREATE TABLE "TRANSFER_NOTES" (
    "transfer_note_id" SERIAL NOT NULL,
    "transfer_code" VARCHAR(50) NOT NULL,
    "direction" VARCHAR(30) NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'COMPLETED',
    "note" VARCHAR(255),
    "created_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TRANSFER_NOTES_pkey" PRIMARY KEY ("transfer_note_id")
);

-- CreateTable
CREATE TABLE "TRANSFER_NOTE_ITEMS" (
    "transfer_note_item_id" SERIAL NOT NULL,
    "transfer_note_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "batch_id" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "warehouse_before" INTEGER,
    "warehouse_after" INTEGER,
    "display_before" INTEGER,
    "display_after" INTEGER,

    CONSTRAINT "TRANSFER_NOTE_ITEMS_pkey" PRIMARY KEY ("transfer_note_item_id")
);

-- CreateTable
CREATE TABLE "INVENTORY_CHECKS" (
    "check_id" SERIAL NOT NULL,
    "check_code" VARCHAR(50) NOT NULL,
    "record_type" VARCHAR(10) NOT NULL DEFAULT 'CHECK',
    "schedule_id" INTEGER,
    "check_type" VARCHAR(20) NOT NULL DEFAULT 'WAREHOUSE',
    "scope_note" VARCHAR(255),
    "scheduled_at" TIMESTAMP(3),
    "assigned_to_id" INTEGER,
    "status" VARCHAR(30) NOT NULL DEFAULT 'IN_PROGRESS',
    "snapshot_at" TIMESTAMP(3),
    "created_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submitted_at" TIMESTAMP(3),
    "approved_by" INTEGER,
    "approved_at" TIMESTAMP(3),
    "reject_reason" TEXT,
    "cancel_reason" TEXT,

    CONSTRAINT "INVENTORY_CHECKS_pkey" PRIMARY KEY ("check_id")
);

-- CreateTable
CREATE TABLE "INVENTORY_CHECK_SCOPES" (
    "scope_id" SERIAL NOT NULL,
    "check_id" INTEGER NOT NULL,
    "batch_id" INTEGER,
    "product_id" INTEGER,

    CONSTRAINT "INVENTORY_CHECK_SCOPES_pkey" PRIMARY KEY ("scope_id")
);

-- CreateTable
CREATE TABLE "INVENTORY_CHECK_DETAILS" (
    "check_detail_id" SERIAL NOT NULL,
    "check_id" INTEGER NOT NULL,
    "batch_id" INTEGER,
    "product_id" INTEGER,
    "snapshot_qty" INTEGER NOT NULL,
    "counted_qty" INTEGER,
    "difference_qty" INTEGER,
    "note" VARCHAR(255),

    CONSTRAINT "INVENTORY_CHECK_DETAILS_pkey" PRIMARY KEY ("check_detail_id")
);

-- CreateTable
CREATE TABLE "INVENTORY_CHECK_VERIFIED_LOTS" (
    "verified_lot_id" SERIAL NOT NULL,
    "check_detail_id" INTEGER NOT NULL,
    "batch_id" INTEGER NOT NULL,
    "quantity_change" INTEGER NOT NULL,

    CONSTRAINT "INVENTORY_CHECK_VERIFIED_LOTS_pkey" PRIMARY KEY ("verified_lot_id")
);

-- CreateTable
CREATE TABLE "DISPOSAL_REQUESTS" (
    "disposal_id" SERIAL NOT NULL,
    "disposal_code" VARCHAR(50) NOT NULL,
    "issue_type" VARCHAR(30) NOT NULL DEFAULT 'DESTROY',
    "reason_code" VARCHAR(30) NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'WAITING_APPROVAL',
    "reason" TEXT NOT NULL,
    "requested_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approved_by" INTEGER,
    "approved_at" TIMESTAMP(3),
    "reject_reason" TEXT,

    CONSTRAINT "DISPOSAL_REQUESTS_pkey" PRIMARY KEY ("disposal_id")
);

-- CreateTable
CREATE TABLE "DISPOSAL_DISCONTINUE_PRODUCTS" (
    "disposal_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,

    CONSTRAINT "DISPOSAL_DISCONTINUE_PRODUCTS_pkey" PRIMARY KEY ("disposal_id","product_id")
);

-- CreateTable
CREATE TABLE "DISPOSAL_DETAILS" (
    "disposal_detail_id" SERIAL NOT NULL,
    "disposal_id" INTEGER NOT NULL,
    "batch_id" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "blocked_added_qty" INTEGER NOT NULL DEFAULT 0,
    "unit_cost" DECIMAL(12,2),
    "item_reason" VARCHAR(255),

    CONSTRAINT "DISPOSAL_DETAILS_pkey" PRIMARY KEY ("disposal_detail_id")
);

-- CreateTable
CREATE TABLE "SUPPLIERS" (
    "supplier_id" SERIAL NOT NULL,
    "supplier_code" VARCHAR(50) NOT NULL,
    "supplier_name" VARCHAR(255) NOT NULL,
    "tax_code" VARCHAR(50),
    "phone_number" VARCHAR(15) NOT NULL,
    "email" VARCHAR(100),
    "address" VARCHAR(255) NOT NULL,
    "contact_person" VARCHAR(100),
    "note" TEXT,
    "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "SUPPLIERS_pkey" PRIMARY KEY ("supplier_id")
);

-- CreateTable
CREATE TABLE "PURCHASE_ORDERS" (
    "po_id" SERIAL NOT NULL,
    "po_code" VARCHAR(50) NOT NULL,
    "supplier_id" INTEGER NOT NULL,
    "supplier_invoice_no" VARCHAR(50),
    "total_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status" VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
    "note" TEXT,
    "created_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmed_at" TIMESTAMP(3),

    CONSTRAINT "PURCHASE_ORDERS_pkey" PRIMARY KEY ("po_id")
);

-- CreateTable
CREATE TABLE "PURCHASE_ORDER_DETAILS" (
    "po_detail_id" SERIAL NOT NULL,
    "po_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "lot_code" VARCHAR(50) NOT NULL,
    "mfg_date" DATE,
    "exp_date" DATE NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_cost" DECIMAL(12,2) NOT NULL,
    "line_total" DECIMAL(14,2) NOT NULL,
    "batch_id" INTEGER,

    CONSTRAINT "PURCHASE_ORDER_DETAILS_pkey" PRIMARY KEY ("po_detail_id")
);

-- CreateTable
CREATE TABLE "CUSTOMER_TIERS" (
    "tier_id" SERIAL NOT NULL,
    "tier_code" VARCHAR(20) NOT NULL,
    "tier_name" VARCHAR(50) NOT NULL,
    "min_spend" DECIMAL(14,2) NOT NULL,
    "discount_rate" DECIMAL(4,2) NOT NULL DEFAULT 0,
    "return_window_days" INTEGER NOT NULL DEFAULT 3,

    CONSTRAINT "CUSTOMER_TIERS_pkey" PRIMARY KEY ("tier_id")
);

-- CreateTable
CREATE TABLE "CUSTOMERS" (
    "customer_id" SERIAL NOT NULL,
    "customer_code" VARCHAR(50) NOT NULL,
    "phone_number" VARCHAR(15) NOT NULL,
    "full_name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(100),
    "date_of_birth" DATE,
    "gender" VARCHAR(10),
    "address" VARCHAR(255),
    "skin_type" VARCHAR(50),
    "note" TEXT,
    "tier_id" INTEGER NOT NULL,
    "reward_points" INTEGER NOT NULL DEFAULT 0,
    "total_spent" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "CUSTOMERS_pkey" PRIMARY KEY ("customer_id")
);

-- CreateTable
CREATE TABLE "POINT_HISTORIES" (
    "point_id" BIGSERIAL NOT NULL,
    "customer_id" INTEGER NOT NULL,
    "order_id" INTEGER,
    "return_id" INTEGER,
    "action_type" VARCHAR(30) NOT NULL,
    "points_changed" INTEGER NOT NULL,
    "balance_after" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "POINT_HISTORIES_pkey" PRIMARY KEY ("point_id")
);

-- CreateTable
CREATE TABLE "PROMOTIONS" (
    "promotion_id" SERIAL NOT NULL,
    "promotion_name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "promotion_type" VARCHAR(30) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    "voucher_code" VARCHAR(50),
    "customer_id" INTEGER,
    "apply_scope" VARCHAR(20),
    "discount_type" VARCHAR(20),
    "discount_value" DECIMAL(12,2),
    "max_discount_amount" DECIMAL(12,2),
    "fixed_price" DECIMAL(12,2),
    "combo_price" DECIMAL(12,2),
    "buy_quantity" INTEGER,
    "is_repeatable" BOOLEAN NOT NULL DEFAULT false,
    "min_order_value" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "min_tier_id" INTEGER,
    "start_at" TIMESTAMP(3) NOT NULL,
    "end_at" TIMESTAMP(3) NOT NULL,
    "daily_start_time" TIME,
    "daily_end_time" TIME,
    "weekdays" VARCHAR(20),
    "max_quantity" INTEGER,
    "usage_limit" INTEGER,
    "limit_per_customer" INTEGER,
    "created_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "PROMOTIONS_pkey" PRIMARY KEY ("promotion_id")
);

-- CreateTable
CREATE TABLE "PROMOTION_ITEMS" (
    "promotion_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "role" VARCHAR(20) NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "PROMOTION_ITEMS_pkey" PRIMARY KEY ("promotion_id","product_id","role")
);

-- CreateTable
CREATE TABLE "PROMOTION_BRANDS" (
    "promotion_id" INTEGER NOT NULL,
    "brand_id" INTEGER NOT NULL,

    CONSTRAINT "PROMOTION_BRANDS_pkey" PRIMARY KEY ("promotion_id","brand_id")
);

-- CreateTable
CREATE TABLE "PROMOTION_CATEGORIES" (
    "promotion_id" INTEGER NOT NULL,
    "category_id" INTEGER NOT NULL,

    CONSTRAINT "PROMOTION_CATEGORIES_pkey" PRIMARY KEY ("promotion_id","category_id")
);

-- CreateTable
CREATE TABLE "PROMOTION_STEPS" (
    "step_id" SERIAL NOT NULL,
    "promotion_id" INTEGER NOT NULL,
    "min_order_value" DECIMAL(12,2) NOT NULL,
    "discount_type" VARCHAR(20) NOT NULL,
    "discount_value" DECIMAL(12,2) NOT NULL,
    "max_discount_amount" DECIMAL(12,2),

    CONSTRAINT "PROMOTION_STEPS_pkey" PRIMARY KEY ("step_id")
);

-- CreateTable
CREATE TABLE "CASHIER_SHIFTS" (
    "shift_id" SERIAL NOT NULL,
    "shift_code" VARCHAR(30) NOT NULL,
    "cashier_id" INTEGER NOT NULL,
    "opened_at" TIMESTAMP(3) NOT NULL,
    "opening_cash" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "closed_at" TIMESTAMP(3),
    "expected_cash" DECIMAL(12,2),
    "actual_cash" DECIMAL(12,2),
    "difference_amount" DECIMAL(12,2),
    "note" TEXT,
    "status" VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    "handover_confirmed_by" INTEGER,
    "closed_by" INTEGER,

    CONSTRAINT "CASHIER_SHIFTS_pkey" PRIMARY KEY ("shift_id")
);

-- CreateTable
CREATE TABLE "RETURN_POLICIES" (
    "policy_id" SERIAL NOT NULL,
    "policy_name" VARCHAR(100) NOT NULL,
    "max_return_days" INTEGER NOT NULL DEFAULT 7,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    "refund_otp_threshold" DECIMAL(12,2) NOT NULL DEFAULT 500000,

    CONSTRAINT "RETURN_POLICIES_pkey" PRIMARY KEY ("policy_id")
);

-- CreateTable
CREATE TABLE "RETURN_POLICY_RULES" (
    "rule_id" SERIAL NOT NULL,
    "policy_id" INTEGER NOT NULL,
    "case_code" VARCHAR(40) NOT NULL,
    "case_name" VARCHAR(100) NOT NULL,
    "return_window_days" INTEGER,
    "use_tier_window" BOOLEAN NOT NULL DEFAULT false,
    "require_sealed" BOOLEAN NOT NULL DEFAULT false,
    "approver_role" VARCHAR(50),
    "refund_method" VARCHAR(30) NOT NULL,

    CONSTRAINT "RETURN_POLICY_RULES_pkey" PRIMARY KEY ("rule_id")
);

-- CreateTable
CREATE TABLE "ORDERS" (
    "order_id" SERIAL NOT NULL,
    "order_code" VARCHAR(50) NOT NULL,
    "shift_id" INTEGER NOT NULL,
    "cashier_id" INTEGER NOT NULL,
    "customer_id" INTEGER,
    "policy_id" INTEGER NOT NULL,
    "order_promotion_id" INTEGER,
    "subtotal_amount" DECIMAL(12,2) NOT NULL,
    "line_discount_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "tier_discount_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "order_discount_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "points_used" INTEGER NOT NULL DEFAULT 0,
    "points_discount_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "discount_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "tax_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(12,2) NOT NULL,
    "rounding_adjustment" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "exchange_return_id" INTEGER,
    "exchange_credit_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "tier_return_window_days" INTEGER,
    "payment_method" VARCHAR(20),
    "amount_received" DECIMAL(12,2),
    "change_due" DECIMAL(12,2),
    "payment_provider" VARCHAR(30),
    "payment_code" VARCHAR(64),
    "payment_transaction_id" VARCHAR(100),
    "payment_status" VARCHAR(30),
    "status" VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "draft_cart" JSONB,

    CONSTRAINT "ORDERS_pkey" PRIMARY KEY ("order_id")
);

-- CreateTable
CREATE TABLE "ORDER_DETAILS" (
    "order_detail_id" BIGSERIAL NOT NULL,
    "order_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "batch_id" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "cost_price" DECIMAL(12,2) NOT NULL,
    "tax_rate" DECIMAL(4,2) NOT NULL,
    "tax_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "line_type" VARCHAR(10) NOT NULL DEFAULT 'NORMAL',
    "line_promotion_id" INTEGER,
    "promo_group_no" INTEGER,
    "line_discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "tier_discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "order_discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "points_discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "line_total" DECIMAL(12,2) NOT NULL,
    "source_location" VARCHAR(20) NOT NULL DEFAULT 'DISPLAY',
    "warehouse_before" INTEGER,
    "display_before" INTEGER,
    "warehouse_taken_qty" INTEGER,

    CONSTRAINT "ORDER_DETAILS_pkey" PRIMARY KEY ("order_detail_id")
);

-- CreateTable
CREATE TABLE "RETURN_ORDERS" (
    "return_id" SERIAL NOT NULL,
    "return_code" VARCHAR(50) NOT NULL,
    "original_order_id" INTEGER NOT NULL,
    "shift_id" INTEGER NOT NULL,
    "processed_by" INTEGER NOT NULL,
    "policy_id" INTEGER,
    "return_reason" VARCHAR(30) NOT NULL,
    "return_note" TEXT,
    "total_refund_amount" DECIMAL(12,2) NOT NULL,
    "rounding_adjustment" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "refund_method" VARCHAR(20),
    "points_revoked" INTEGER NOT NULL DEFAULT 0,
    "status" VARCHAR(30) NOT NULL DEFAULT 'COMPLETED',
    "approved_by" INTEGER,
    "approved_at" TIMESTAMP(3),
    "reject_reason" TEXT,
    "refund_otp_hash" VARCHAR(64),
    "refund_otp_expires_at" TIMESTAMP(3),
    "refund_otp_attempts" INTEGER NOT NULL DEFAULT 0,
    "exchange_credit_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "inventory_restocked_at" TIMESTAMP(3),
    "customer_spend_reversed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RETURN_ORDERS_pkey" PRIMARY KEY ("return_id")
);

-- CreateTable
CREATE TABLE "RETURN_ORDER_DETAILS" (
    "return_detail_id" SERIAL NOT NULL,
    "return_id" INTEGER NOT NULL,
    "order_detail_id" BIGINT NOT NULL,
    "batch_id" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "line_kind" VARCHAR(20) NOT NULL DEFAULT 'RETURN',
    "refund_amount" DECIMAL(12,2) NOT NULL,
    "unit_cost" DECIMAL(12,2) NOT NULL,
    "item_condition" VARCHAR(30) NOT NULL,

    CONSTRAINT "RETURN_ORDER_DETAILS_pkey" PRIMARY KEY ("return_detail_id")
);

-- CreateTable
CREATE TABLE "CASH_MOVEMENTS" (
    "cash_movement_id" BIGSERIAL NOT NULL,
    "shift_id" INTEGER NOT NULL,
    "created_by" INTEGER NOT NULL,
    "return_id" INTEGER,
    "type" VARCHAR(20) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "reason" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CASH_MOVEMENTS_pkey" PRIMARY KEY ("cash_movement_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "USERS_employee_code_key" ON "USERS"("employee_code");

-- CreateIndex
CREATE UNIQUE INDEX "USERS_username_key" ON "USERS"("username");

-- CreateIndex
CREATE UNIQUE INDEX "USERS_email_key" ON "USERS"("email");

-- CreateIndex
CREATE UNIQUE INDEX "ROLES_role_code_key" ON "ROLES"("role_code");

-- CreateIndex
CREATE UNIQUE INDEX "PERMISSIONS_permission_code_key" ON "PERMISSIONS"("permission_code");

-- CreateIndex
CREATE INDEX "AUDIT_LOGS_entity_type_entity_id_idx" ON "AUDIT_LOGS"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "AUDIT_LOGS_created_at_idx" ON "AUDIT_LOGS"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "REFRESH_TOKENS_token_hash_key" ON "REFRESH_TOKENS"("token_hash");

-- CreateIndex
CREATE INDEX "REFRESH_TOKENS_session_id_idx" ON "REFRESH_TOKENS"("session_id");

-- CreateIndex
CREATE UNIQUE INDEX "CATEGORIES_category_code_key" ON "CATEGORIES"("category_code");

-- CreateIndex
CREATE UNIQUE INDEX "BRANDS_brand_code_key" ON "BRANDS"("brand_code");

-- CreateIndex
CREATE UNIQUE INDEX "PRODUCTS_sku_key" ON "PRODUCTS"("sku");

-- CreateIndex
CREATE UNIQUE INDEX "PRODUCTS_barcode_key" ON "PRODUCTS"("barcode");

-- CreateIndex
CREATE INDEX "PRODUCT_IMAGES_product_id_idx" ON "PRODUCT_IMAGES"("product_id");

-- CreateIndex
CREATE INDEX "BATCHES_product_id_exp_date_idx" ON "BATCHES"("product_id", "exp_date");

-- CreateIndex
CREATE UNIQUE INDEX "BATCHES_product_id_lot_code_key" ON "BATCHES"("product_id", "lot_code");

-- CreateIndex
CREATE INDEX "STOCK_MOVEMENTS_batch_id_created_at_idx" ON "STOCK_MOVEMENTS"("batch_id", "created_at");

-- CreateIndex
CREATE INDEX "STOCK_MOVEMENTS_reference_type_reference_id_idx" ON "STOCK_MOVEMENTS"("reference_type", "reference_id");

-- CreateIndex
CREATE UNIQUE INDEX "TRANSFER_NOTES_transfer_code_key" ON "TRANSFER_NOTES"("transfer_code");

-- CreateIndex
CREATE INDEX "TRANSFER_NOTE_ITEMS_transfer_note_id_idx" ON "TRANSFER_NOTE_ITEMS"("transfer_note_id");

-- CreateIndex
CREATE UNIQUE INDEX "INVENTORY_CHECKS_check_code_key" ON "INVENTORY_CHECKS"("check_code");

-- CreateIndex
CREATE INDEX "INVENTORY_CHECKS_schedule_id_idx" ON "INVENTORY_CHECKS"("schedule_id");

-- CreateIndex
CREATE INDEX "INVENTORY_CHECKS_record_type_status_idx" ON "INVENTORY_CHECKS"("record_type", "status");

-- CreateIndex
CREATE UNIQUE INDEX "INVENTORY_CHECK_SCOPES_check_id_batch_id_key" ON "INVENTORY_CHECK_SCOPES"("check_id", "batch_id");

-- CreateIndex
CREATE UNIQUE INDEX "INVENTORY_CHECK_SCOPES_check_id_product_id_key" ON "INVENTORY_CHECK_SCOPES"("check_id", "product_id");

-- CreateIndex
CREATE UNIQUE INDEX "INVENTORY_CHECK_DETAILS_check_id_batch_id_key" ON "INVENTORY_CHECK_DETAILS"("check_id", "batch_id");

-- CreateIndex
CREATE UNIQUE INDEX "INVENTORY_CHECK_VERIFIED_LOTS_check_detail_id_batch_id_key" ON "INVENTORY_CHECK_VERIFIED_LOTS"("check_detail_id", "batch_id");

-- CreateIndex
CREATE UNIQUE INDEX "DISPOSAL_REQUESTS_disposal_code_key" ON "DISPOSAL_REQUESTS"("disposal_code");

-- CreateIndex
CREATE INDEX "DISPOSAL_DISCONTINUE_PRODUCTS_product_id_idx" ON "DISPOSAL_DISCONTINUE_PRODUCTS"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "SUPPLIERS_supplier_code_key" ON "SUPPLIERS"("supplier_code");

-- CreateIndex
CREATE UNIQUE INDEX "SUPPLIERS_tax_code_key" ON "SUPPLIERS"("tax_code");

-- CreateIndex
CREATE UNIQUE INDEX "SUPPLIERS_phone_number_key" ON "SUPPLIERS"("phone_number");

-- CreateIndex
CREATE UNIQUE INDEX "SUPPLIERS_email_key" ON "SUPPLIERS"("email");

-- CreateIndex
CREATE UNIQUE INDEX "PURCHASE_ORDERS_po_code_key" ON "PURCHASE_ORDERS"("po_code");

-- CreateIndex
CREATE UNIQUE INDEX "CUSTOMER_TIERS_tier_code_key" ON "CUSTOMER_TIERS"("tier_code");

-- CreateIndex
CREATE UNIQUE INDEX "CUSTOMER_TIERS_tier_name_key" ON "CUSTOMER_TIERS"("tier_name");

-- CreateIndex
CREATE UNIQUE INDEX "CUSTOMER_TIERS_min_spend_key" ON "CUSTOMER_TIERS"("min_spend");

-- CreateIndex
CREATE UNIQUE INDEX "CUSTOMERS_customer_code_key" ON "CUSTOMERS"("customer_code");

-- CreateIndex
CREATE UNIQUE INDEX "CUSTOMERS_phone_number_key" ON "CUSTOMERS"("phone_number");

-- CreateIndex
CREATE INDEX "POINT_HISTORIES_customer_id_created_at_idx" ON "POINT_HISTORIES"("customer_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "PROMOTIONS_voucher_code_key" ON "PROMOTIONS"("voucher_code");

-- CreateIndex
CREATE UNIQUE INDEX "PROMOTION_STEPS_promotion_id_min_order_value_key" ON "PROMOTION_STEPS"("promotion_id", "min_order_value");

-- CreateIndex
CREATE UNIQUE INDEX "CASHIER_SHIFTS_shift_code_key" ON "CASHIER_SHIFTS"("shift_code");

-- CreateIndex
CREATE UNIQUE INDEX "RETURN_POLICY_RULES_policy_id_case_code_key" ON "RETURN_POLICY_RULES"("policy_id", "case_code");

-- CreateIndex
CREATE UNIQUE INDEX "ORDERS_order_code_key" ON "ORDERS"("order_code");
CREATE UNIQUE INDEX "ORDERS_payment_code_key" ON "ORDERS"("payment_code");
CREATE UNIQUE INDEX "ORDERS_payment_transaction_id_key" ON "ORDERS"("payment_transaction_id");

-- CreateIndex
CREATE INDEX "ORDERS_status_completed_at_idx" ON "ORDERS"("status", "completed_at");

-- CreateIndex
CREATE INDEX "ORDERS_shift_id_status_idx" ON "ORDERS"("shift_id", "status");

-- CreateIndex
CREATE INDEX "ORDERS_order_promotion_id_customer_id_idx" ON "ORDERS"("order_promotion_id", "customer_id");

-- CreateIndex
CREATE INDEX "ORDER_DETAILS_line_promotion_id_idx" ON "ORDER_DETAILS"("line_promotion_id");

-- CreateIndex
CREATE UNIQUE INDEX "RETURN_ORDERS_return_code_key" ON "RETURN_ORDERS"("return_code");

-- CreateIndex
CREATE INDEX "RETURN_ORDERS_created_at_idx" ON "RETURN_ORDERS"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "CASH_MOVEMENTS_return_id_key" ON "CASH_MOVEMENTS"("return_id");

-- CreateIndex
CREATE INDEX "CASH_MOVEMENTS_shift_id_created_at_idx" ON "CASH_MOVEMENTS"("shift_id", "created_at");

-- AddForeignKey
ALTER TABLE "USER_ROLES" ADD CONSTRAINT "USER_ROLES_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "USERS"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "USER_ROLES" ADD CONSTRAINT "USER_ROLES_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "ROLES"("role_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ROLE_PERMISSIONS" ADD CONSTRAINT "ROLE_PERMISSIONS_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "ROLES"("role_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ROLE_PERMISSIONS" ADD CONSTRAINT "ROLE_PERMISSIONS_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "PERMISSIONS"("permission_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AUDIT_LOGS" ADD CONSTRAINT "AUDIT_LOGS_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "USERS"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SYSTEM_SETTINGS" ADD CONSTRAINT "SYSTEM_SETTINGS_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "USERS"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "REFRESH_TOKENS" ADD CONSTRAINT "REFRESH_TOKENS_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "USERS"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PRODUCTS" ADD CONSTRAINT "PRODUCTS_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "CATEGORIES"("category_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PRODUCTS" ADD CONSTRAINT "PRODUCTS_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "BRANDS"("brand_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PRODUCT_IMAGES" ADD CONSTRAINT "PRODUCT_IMAGES_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "PRODUCTS"("product_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BATCHES" ADD CONSTRAINT "BATCHES_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "PRODUCTS"("product_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BATCHES" ADD CONSTRAINT "BATCHES_locked_by_check_id_fkey" FOREIGN KEY ("locked_by_check_id") REFERENCES "INVENTORY_CHECKS"("check_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BATCHES" ADD CONSTRAINT "BATCHES_display_locked_by_check_id_fkey" FOREIGN KEY ("display_locked_by_check_id") REFERENCES "INVENTORY_CHECKS"("check_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "STOCK_MOVEMENTS" ADD CONSTRAINT "STOCK_MOVEMENTS_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "BATCHES"("batch_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "STOCK_MOVEMENTS" ADD CONSTRAINT "STOCK_MOVEMENTS_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "USERS"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TRANSFER_NOTES" ADD CONSTRAINT "TRANSFER_NOTES_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "USERS"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TRANSFER_NOTE_ITEMS" ADD CONSTRAINT "TRANSFER_NOTE_ITEMS_transfer_note_id_fkey" FOREIGN KEY ("transfer_note_id") REFERENCES "TRANSFER_NOTES"("transfer_note_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TRANSFER_NOTE_ITEMS" ADD CONSTRAINT "TRANSFER_NOTE_ITEMS_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "PRODUCTS"("product_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TRANSFER_NOTE_ITEMS" ADD CONSTRAINT "TRANSFER_NOTE_ITEMS_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "BATCHES"("batch_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "INVENTORY_CHECKS" ADD CONSTRAINT "INVENTORY_CHECKS_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "USERS"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "INVENTORY_CHECKS" ADD CONSTRAINT "INVENTORY_CHECKS_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "USERS"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "INVENTORY_CHECKS" ADD CONSTRAINT "INVENTORY_CHECKS_assigned_to_id_fkey" FOREIGN KEY ("assigned_to_id") REFERENCES "USERS"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "INVENTORY_CHECKS" ADD CONSTRAINT "INVENTORY_CHECKS_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "INVENTORY_CHECKS"("check_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "INVENTORY_CHECK_SCOPES" ADD CONSTRAINT "INVENTORY_CHECK_SCOPES_check_id_fkey" FOREIGN KEY ("check_id") REFERENCES "INVENTORY_CHECKS"("check_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "INVENTORY_CHECK_SCOPES" ADD CONSTRAINT "INVENTORY_CHECK_SCOPES_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "BATCHES"("batch_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "INVENTORY_CHECK_SCOPES" ADD CONSTRAINT "INVENTORY_CHECK_SCOPES_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "PRODUCTS"("product_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "INVENTORY_CHECK_DETAILS" ADD CONSTRAINT "INVENTORY_CHECK_DETAILS_check_id_fkey" FOREIGN KEY ("check_id") REFERENCES "INVENTORY_CHECKS"("check_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "INVENTORY_CHECK_DETAILS" ADD CONSTRAINT "INVENTORY_CHECK_DETAILS_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "BATCHES"("batch_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "INVENTORY_CHECK_DETAILS" ADD CONSTRAINT "INVENTORY_CHECK_DETAILS_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "PRODUCTS"("product_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "INVENTORY_CHECK_VERIFIED_LOTS" ADD CONSTRAINT "INVENTORY_CHECK_VERIFIED_LOTS_check_detail_id_fkey" FOREIGN KEY ("check_detail_id") REFERENCES "INVENTORY_CHECK_DETAILS"("check_detail_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "INVENTORY_CHECK_VERIFIED_LOTS" ADD CONSTRAINT "INVENTORY_CHECK_VERIFIED_LOTS_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "BATCHES"("batch_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DISPOSAL_REQUESTS" ADD CONSTRAINT "DISPOSAL_REQUESTS_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "USERS"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DISPOSAL_REQUESTS" ADD CONSTRAINT "DISPOSAL_REQUESTS_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "USERS"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DISPOSAL_DISCONTINUE_PRODUCTS" ADD CONSTRAINT "DISPOSAL_DISCONTINUE_PRODUCTS_disposal_id_fkey" FOREIGN KEY ("disposal_id") REFERENCES "DISPOSAL_REQUESTS"("disposal_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DISPOSAL_DISCONTINUE_PRODUCTS" ADD CONSTRAINT "DISPOSAL_DISCONTINUE_PRODUCTS_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "PRODUCTS"("product_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DISPOSAL_DETAILS" ADD CONSTRAINT "DISPOSAL_DETAILS_disposal_id_fkey" FOREIGN KEY ("disposal_id") REFERENCES "DISPOSAL_REQUESTS"("disposal_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DISPOSAL_DETAILS" ADD CONSTRAINT "DISPOSAL_DETAILS_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "BATCHES"("batch_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PURCHASE_ORDERS" ADD CONSTRAINT "PURCHASE_ORDERS_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "SUPPLIERS"("supplier_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PURCHASE_ORDERS" ADD CONSTRAINT "PURCHASE_ORDERS_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "USERS"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PURCHASE_ORDER_DETAILS" ADD CONSTRAINT "PURCHASE_ORDER_DETAILS_po_id_fkey" FOREIGN KEY ("po_id") REFERENCES "PURCHASE_ORDERS"("po_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PURCHASE_ORDER_DETAILS" ADD CONSTRAINT "PURCHASE_ORDER_DETAILS_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "PRODUCTS"("product_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PURCHASE_ORDER_DETAILS" ADD CONSTRAINT "PURCHASE_ORDER_DETAILS_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "BATCHES"("batch_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CUSTOMERS" ADD CONSTRAINT "CUSTOMERS_tier_id_fkey" FOREIGN KEY ("tier_id") REFERENCES "CUSTOMER_TIERS"("tier_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "POINT_HISTORIES" ADD CONSTRAINT "POINT_HISTORIES_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "CUSTOMERS"("customer_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "POINT_HISTORIES" ADD CONSTRAINT "POINT_HISTORIES_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "ORDERS"("order_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "POINT_HISTORIES" ADD CONSTRAINT "POINT_HISTORIES_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "RETURN_ORDERS"("return_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PROMOTIONS" ADD CONSTRAINT "PROMOTIONS_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "CUSTOMERS"("customer_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PROMOTIONS" ADD CONSTRAINT "PROMOTIONS_min_tier_id_fkey" FOREIGN KEY ("min_tier_id") REFERENCES "CUSTOMER_TIERS"("tier_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PROMOTIONS" ADD CONSTRAINT "PROMOTIONS_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "USERS"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PROMOTION_ITEMS" ADD CONSTRAINT "PROMOTION_ITEMS_promotion_id_fkey" FOREIGN KEY ("promotion_id") REFERENCES "PROMOTIONS"("promotion_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PROMOTION_ITEMS" ADD CONSTRAINT "PROMOTION_ITEMS_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "PRODUCTS"("product_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PROMOTION_BRANDS" ADD CONSTRAINT "PROMOTION_BRANDS_promotion_id_fkey" FOREIGN KEY ("promotion_id") REFERENCES "PROMOTIONS"("promotion_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PROMOTION_BRANDS" ADD CONSTRAINT "PROMOTION_BRANDS_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "BRANDS"("brand_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PROMOTION_CATEGORIES" ADD CONSTRAINT "PROMOTION_CATEGORIES_promotion_id_fkey" FOREIGN KEY ("promotion_id") REFERENCES "PROMOTIONS"("promotion_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PROMOTION_CATEGORIES" ADD CONSTRAINT "PROMOTION_CATEGORIES_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "CATEGORIES"("category_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PROMOTION_STEPS" ADD CONSTRAINT "PROMOTION_STEPS_promotion_id_fkey" FOREIGN KEY ("promotion_id") REFERENCES "PROMOTIONS"("promotion_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CASHIER_SHIFTS" ADD CONSTRAINT "CASHIER_SHIFTS_cashier_id_fkey" FOREIGN KEY ("cashier_id") REFERENCES "USERS"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CASHIER_SHIFTS" ADD CONSTRAINT "CASHIER_SHIFTS_handover_confirmed_by_fkey" FOREIGN KEY ("handover_confirmed_by") REFERENCES "USERS"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CASHIER_SHIFTS" ADD CONSTRAINT "CASHIER_SHIFTS_closed_by_fkey" FOREIGN KEY ("closed_by") REFERENCES "USERS"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RETURN_POLICY_RULES" ADD CONSTRAINT "RETURN_POLICY_RULES_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "RETURN_POLICIES"("policy_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ORDERS" ADD CONSTRAINT "ORDERS_shift_id_fkey" FOREIGN KEY ("shift_id") REFERENCES "CASHIER_SHIFTS"("shift_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ORDERS" ADD CONSTRAINT "ORDERS_cashier_id_fkey" FOREIGN KEY ("cashier_id") REFERENCES "USERS"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ORDERS" ADD CONSTRAINT "ORDERS_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "CUSTOMERS"("customer_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ORDERS" ADD CONSTRAINT "ORDERS_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "RETURN_POLICIES"("policy_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ORDERS" ADD CONSTRAINT "ORDERS_order_promotion_id_fkey" FOREIGN KEY ("order_promotion_id") REFERENCES "PROMOTIONS"("promotion_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ORDERS" ADD CONSTRAINT "ORDERS_exchange_return_id_fkey" FOREIGN KEY ("exchange_return_id") REFERENCES "RETURN_ORDERS"("return_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ORDER_DETAILS" ADD CONSTRAINT "ORDER_DETAILS_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "ORDERS"("order_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ORDER_DETAILS" ADD CONSTRAINT "ORDER_DETAILS_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "PRODUCTS"("product_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ORDER_DETAILS" ADD CONSTRAINT "ORDER_DETAILS_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "BATCHES"("batch_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ORDER_DETAILS" ADD CONSTRAINT "ORDER_DETAILS_line_promotion_id_fkey" FOREIGN KEY ("line_promotion_id") REFERENCES "PROMOTIONS"("promotion_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RETURN_ORDERS" ADD CONSTRAINT "RETURN_ORDERS_original_order_id_fkey" FOREIGN KEY ("original_order_id") REFERENCES "ORDERS"("order_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RETURN_ORDERS" ADD CONSTRAINT "RETURN_ORDERS_shift_id_fkey" FOREIGN KEY ("shift_id") REFERENCES "CASHIER_SHIFTS"("shift_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RETURN_ORDERS" ADD CONSTRAINT "RETURN_ORDERS_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "RETURN_POLICIES"("policy_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RETURN_ORDERS" ADD CONSTRAINT "RETURN_ORDERS_processed_by_fkey" FOREIGN KEY ("processed_by") REFERENCES "USERS"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RETURN_ORDERS" ADD CONSTRAINT "RETURN_ORDERS_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "USERS"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RETURN_ORDER_DETAILS" ADD CONSTRAINT "RETURN_ORDER_DETAILS_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "RETURN_ORDERS"("return_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RETURN_ORDER_DETAILS" ADD CONSTRAINT "RETURN_ORDER_DETAILS_order_detail_id_fkey" FOREIGN KEY ("order_detail_id") REFERENCES "ORDER_DETAILS"("order_detail_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RETURN_ORDER_DETAILS" ADD CONSTRAINT "RETURN_ORDER_DETAILS_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "BATCHES"("batch_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CASH_MOVEMENTS" ADD CONSTRAINT "CASH_MOVEMENTS_shift_id_fkey" FOREIGN KEY ("shift_id") REFERENCES "CASHIER_SHIFTS"("shift_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CASH_MOVEMENTS" ADD CONSTRAINT "CASH_MOVEMENTS_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "USERS"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CASH_MOVEMENTS" ADD CONSTRAINT "CASH_MOVEMENTS_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "RETURN_ORDERS"("return_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ==========================================
-- Ràng buộc CHECK (Prisma không sinh được; thêm tay, giữ khi sinh lại schema.sql)
-- ==========================================
ALTER TABLE "BATCHES" ADD CONSTRAINT "BATCHES_warehouse_quantity_range_check" CHECK ("warehouse_quantity" >= 0 AND "warehouse_quantity" <= "on_hand_qty");
ALTER TABLE "BATCHES" ADD CONSTRAINT "BATCHES_blocked_qty_range_check" CHECK ("blocked_qty" >= 0 AND "blocked_qty" <= "on_hand_qty");
ALTER TABLE "INVENTORY_CHECKS" ADD CONSTRAINT "INVENTORY_CHECKS_record_type_check" CHECK ("record_type" IN ('SCHEDULE', 'CHECK'));
ALTER TABLE "INVENTORY_CHECKS" ADD CONSTRAINT "INVENTORY_CHECKS_check_type_check" CHECK ("check_type" IN ('WAREHOUSE', 'DISPLAY'));
ALTER TABLE "INVENTORY_CHECKS" ADD CONSTRAINT "INVENTORY_CHECKS_snapshot_required_check" CHECK ("record_type" = 'SCHEDULE' OR "snapshot_at" IS NOT NULL);
ALTER TABLE "INVENTORY_CHECKS" ADD CONSTRAINT "INVENTORY_CHECKS_schedule_parent_check" CHECK ("record_type" = 'CHECK' OR "schedule_id" IS NULL);
ALTER TABLE "INVENTORY_CHECK_SCOPES" ADD CONSTRAINT "INVENTORY_CHECK_SCOPES_one_target_check" CHECK (num_nonnulls("batch_id", "product_id") = 1);
ALTER TABLE "INVENTORY_CHECK_VERIFIED_LOTS" ADD CONSTRAINT "INVENTORY_CHECK_VERIFIED_LOTS_nonzero_check" CHECK ("quantity_change" <> 0);
ALTER TABLE "ORDER_DETAILS" ADD CONSTRAINT "ORDER_DETAILS_source_location_check" CHECK ("source_location" IN ('WAREHOUSE', 'DISPLAY', 'MIXED'));
