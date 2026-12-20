ALTER TABLE "ORDERS"
  ADD COLUMN "payment_provider" VARCHAR(30),
  ADD COLUMN "payment_code" VARCHAR(64),
  ADD COLUMN "payment_transaction_id" VARCHAR(100),
  ADD COLUMN "payment_status" VARCHAR(30);

CREATE UNIQUE INDEX "ORDERS_payment_code_key" ON "ORDERS"("payment_code");
CREATE UNIQUE INDEX "ORDERS_payment_transaction_id_key" ON "ORDERS"("payment_transaction_id");
