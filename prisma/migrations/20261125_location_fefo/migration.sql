ALTER TABLE "BATCHES"
ADD COLUMN "warehouse_quantity" INTEGER NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF to_regclass('"DISPLAY_STOCK"') IS NOT NULL THEN
    UPDATE "BATCHES" b
    SET "warehouse_quantity" = GREATEST(
      0,
      LEAST(
        b."on_hand_qty",
        b."on_hand_qty" - COALESCE((SELECT ds."quantity" FROM "DISPLAY_STOCK" ds WHERE ds."batch_id" = b."batch_id"), 0)
      )
    );
  ELSE
    UPDATE "BATCHES"
    SET "warehouse_quantity" = "on_hand_qty";
  END IF;
END $$;

ALTER TABLE "BATCHES"
ADD CONSTRAINT "BATCHES_warehouse_quantity_nonnegative"
CHECK ("warehouse_quantity" >= 0),
ADD CONSTRAINT "BATCHES_quantity_covers_warehouse"
CHECK ("on_hand_qty" >= "warehouse_quantity");

ALTER TABLE "ORDER_DETAILS"
ADD COLUMN "source_location" VARCHAR(20) NOT NULL DEFAULT 'DISPLAY';

ALTER TABLE "INVENTORY_CHECKS"
ADD COLUMN "check_type" VARCHAR(20) NOT NULL DEFAULT 'WAREHOUSE';

ALTER TABLE "INVENTORY_CHECK_DETAILS"
ADD COLUMN "product_id" INTEGER,
ALTER COLUMN "batch_id" DROP NOT NULL;

ALTER TABLE "INVENTORY_CHECK_DETAILS"
ADD CONSTRAINT "INVENTORY_CHECK_DETAILS_product_fk"
FOREIGN KEY ("product_id") REFERENCES "PRODUCTS"("product_id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "TRANSFER_NOTES" (
  "transfer_note_id" SERIAL NOT NULL,
  "transfer_code" VARCHAR(50) NOT NULL,
  "direction" VARCHAR(30) NOT NULL,
  "status" VARCHAR(30) NOT NULL DEFAULT 'COMPLETED',
  "note" VARCHAR(255),
  "created_by" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TRANSFER_NOTES_pkey" PRIMARY KEY ("transfer_note_id"),
  CONSTRAINT "TRANSFER_NOTES_transfer_code_key" UNIQUE ("transfer_code"),
  CONSTRAINT "TRANSFER_NOTES_creator_fk" FOREIGN KEY ("created_by") REFERENCES "USERS"("user_id")
  ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "TRANSFER_NOTES_direction_check"
  CHECK ("direction" IN ('WAREHOUSE_TO_DISPLAY', 'DISPLAY_TO_WAREHOUSE'))
);

CREATE TABLE "TRANSFER_NOTE_ITEMS" (
  "transfer_note_item_id" SERIAL NOT NULL,
  "transfer_note_id" INTEGER NOT NULL,
  "product_id" INTEGER NOT NULL,
  "batch_id" INTEGER NOT NULL,
  "quantity" INTEGER NOT NULL,
  CONSTRAINT "TRANSFER_NOTE_ITEMS_pkey" PRIMARY KEY ("transfer_note_item_id"),
  CONSTRAINT "TRANSFER_NOTE_ITEMS_quantity_check" CHECK ("quantity" > 0),
  CONSTRAINT "TRANSFER_NOTE_ITEMS_note_fk" FOREIGN KEY ("transfer_note_id") REFERENCES "TRANSFER_NOTES"("transfer_note_id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TRANSFER_NOTE_ITEMS_product_fk" FOREIGN KEY ("product_id") REFERENCES "PRODUCTS"("product_id")
  ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "TRANSFER_NOTE_ITEMS_batch_fk" FOREIGN KEY ("batch_id") REFERENCES "BATCHES"("batch_id")
  ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "TRANSFER_NOTE_ITEMS_transfer_note_id_idx"
ON "TRANSFER_NOTE_ITEMS"("transfer_note_id");
