import assert from "node:assert/strict";
import { after, test } from "node:test";
import { PrismaClient } from "@prisma/client";

const api = process.env.CONCURRENCY_TEST_API;
const database = process.env.DATABASE_URL;
const password = process.env.SEED_COMMON_PASSWORD;
const webhookKey = process.env.SEPAY_WEBHOOK_API_KEY;
if (!api || !database || !password || !webhookKey || !new URL(database).pathname.startsWith("/beauty_concurrency_test_")) {
  throw new Error("Run against an isolated beauty_concurrency_test_* database with API, password and webhook key");
}
const prisma = new PrismaClient();
after(async () => { await prisma.$disconnect(); });

test("SePay sandbox webhook completes only the matching bank transfer once", async () => {
  const login = await fetch(`${api}/api/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "cashier01", password }),
  });
  assert.equal(login.status, 200);
  const credentials = await login.json() as { data: { accessToken: string } };
  const authorization = `Bearer ${credentials.data.accessToken}`;
  const currentShift = await fetch(`${api}/api/v1/shifts/current`, { headers: { authorization } });
  const shiftBody = await currentShift.json() as { data: { shift: unknown } };
  if (!shiftBody.data.shift) {
    const open = await fetch(`${api}/api/v1/shifts/open`, {
      method: "POST",
      headers: { authorization, "content-type": "application/json" },
      body: JSON.stringify({ openingCash: 0 }),
    });
    assert.equal(open.status, 201);
  }

  const productsResponse = await fetch(`${api}/api/v1/pos/products?pageSize=24`, { headers: { authorization } });
  assert.equal(productsResponse.status, 200);
  const products = await productsResponse.json() as { data: { items: { id: number }[] } };
  assert.ok(products.data.items.length > 0);
  const cart = {
    items: [{ productId: products.data.items[0].id, quantity: 1 }],
    customerId: null,
    voucherCode: null,
    pointsRequested: 0,
  };
  const create = await fetch(`${api}/api/v1/orders/complete`, {
    method: "POST",
    headers: { authorization, "content-type": "application/json" },
    body: JSON.stringify({ ...cart, paymentMethod: "BANK_TRANSFER" }),
  });
  assert.equal(create.status, 201);
  const created = await create.json() as {
    data: {
      id: number;
      status: string;
      payment: { code: string; amount: number; mode: string };
    };
  };
  assert.equal(created.data.status, "PENDING_PAYMENT");
  assert.equal(created.data.payment.mode, "sandbox");
  assert.equal(await prisma.orderDetail.count({ where: { orderId: created.data.id } }), 0);
  assert.equal(await prisma.stockMovement.count({ where: { referenceType: "SALE", referenceId: created.data.id } }), 0);

  const webhook = (id: number, amount: number) => fetch(`${api}/api/v1/payments/sepay/webhook`, {
    method: "POST",
    headers: { authorization: `Apikey ${webhookKey}`, "content-type": "application/json" },
    body: JSON.stringify({
      id,
      content: `Thanh toan ${created.data.payment.code}`,
      transferType: "in",
      transferAmount: amount,
      referenceCode: `TEST-${id}`,
    }),
  });
  const wrong = await webhook(910001, created.data.payment.amount - 1);
  assert.equal(wrong.status, 200);
  assert.equal((await wrong.json() as { data: { reason: string } }).data.reason, "AMOUNT_MISMATCH");
  assert.equal((await prisma.order.findUniqueOrThrow({ where: { id: created.data.id } })).status, "PENDING_PAYMENT");

  const paid = await webhook(910002, created.data.payment.amount);
  assert.equal(paid.status, 200);
  const finalized = await prisma.order.findUniqueOrThrow({ where: { id: created.data.id } });
  assert.equal(finalized.status, "COMPLETED");
  assert.equal(finalized.paymentTransactionId, "910002");
  assert.ok(await prisma.orderDetail.count({ where: { orderId: created.data.id } }) > 0);

  const duplicate = await webhook(910002, created.data.payment.amount);
  assert.equal(duplicate.status, 200);
  assert.equal((await duplicate.json() as { data: { reason: string } }).data.reason, "ALREADY_PROCESSED");
});
