import assert from "node:assert/strict";
import { after, test } from "node:test";
import { assertSepayWebhookKey, paymentCodeOf, transferPaymentOf } from "../src/api/payment-lib";

const original = {
  mode: process.env.SEPAY_PAYMENT_MODE,
  bank: process.env.SEPAY_BANK_CODE,
  account: process.env.SEPAY_BANK_ACCOUNT,
  name: process.env.SEPAY_ACCOUNT_NAME,
  key: process.env.SEPAY_WEBHOOK_API_KEY,
  allowSandbox: process.env.SEPAY_ALLOW_UNAUTHENTICATED_WEBHOOK,
};
after(() => {
  for (const [key, value] of Object.entries(original)) {
    const environmentKey = {
      mode: "SEPAY_PAYMENT_MODE",
      bank: "SEPAY_BANK_CODE",
      account: "SEPAY_BANK_ACCOUNT",
      name: "SEPAY_ACCOUNT_NAME",
      key: "SEPAY_WEBHOOK_API_KEY",
      allowSandbox: "SEPAY_ALLOW_UNAUTHENTICATED_WEBHOOK",
    }[key];
    if (value === undefined) delete process.env[environmentKey];
    else process.env[environmentKey] = value;
  }
});

test("VietQR uses an order-specific payment code and sandbox amount", () => {
  process.env.SEPAY_PAYMENT_MODE = "sandbox";
  process.env.SEPAY_BANK_CODE = "MB";
  process.env.SEPAY_BANK_ACCOUNT = "0900000000";
  process.env.SEPAY_ACCOUNT_NAME = "BEAUTY SHOP";
  const payment = transferPaymentOf("HD202612200001", 125000);
  assert.equal(payment.code, "BSHD202612200001");
  assert.equal(paymentCodeOf("hd-2026"), "BSHD2026");
  assert.equal(payment.mode, "sandbox");
  assert.match(payment.qrUrl, /MB-0900000000/);
  assert.match(payment.qrUrl, /amount=125000/);
  assert.match(payment.qrUrl, /addInfo=BSHD202612200001/);
});

test("SePay webhook requires the configured API key", () => {
  process.env.SEPAY_WEBHOOK_API_KEY = "test-secret";
  assert.doesNotThrow(() => assertSepayWebhookKey("Apikey test-secret"));
  assert.throws(() => assertSepayWebhookKey("Apikey wrong"), /Webhook SePay/);
  assert.throws(() => assertSepayWebhookKey(undefined), /Webhook SePay/);

  process.env.SEPAY_PAYMENT_MODE = "sandbox";
  process.env.SEPAY_ALLOW_UNAUTHENTICATED_WEBHOOK = "true";
  assert.doesNotThrow(() => assertSepayWebhookKey(undefined));
});
