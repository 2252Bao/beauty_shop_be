ALTER TABLE "PROMOTIONS"
ADD COLUMN "promotion_tier" INTEGER,
ADD COLUMN "threshold_amount" DECIMAL(12,2),
ADD COLUMN "buy_sku" VARCHAR(50),
ADD COLUMN "gift_sku" VARCHAR(50);

ALTER TABLE "ORDER_DETAILS"
ADD COLUMN "is_gift" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "gift_tier" INTEGER,
ADD COLUMN "promotion_code" VARCHAR(50),
ADD COLUMN "original_unit_price" DECIMAL(12,2);

UPDATE "ORDER_DETAILS"
SET "original_unit_price" = "unit_price"
WHERE "original_unit_price" IS NULL;

ALTER TABLE "ORDER_DETAILS"
ALTER COLUMN "original_unit_price" SET NOT NULL;

ALTER TABLE "ORDERS"
ADD COLUMN "promotion_snapshot" JSONB;

ALTER TABLE "PROMOTIONS"
ADD CONSTRAINT "PROMOTIONS_promotion_tier_check"
CHECK ("promotion_tier" IS NULL OR "promotion_tier" IN (1,2,3,4));
