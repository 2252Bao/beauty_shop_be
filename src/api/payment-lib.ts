import { z } from "zod";
import { HttpError } from "../core/http";

export type PaymentMode = "sandbox" | "live";

export interface TransferPayment {
  provider: "SEPAY";
  mode: PaymentMode;
  code: string;
  amount: number;
  qrUrl: string;
}

const bankConfig = () => {
  const mode: PaymentMode = process.env.SEPAY_PAYMENT_MODE === "live" ? "live" : "sandbox";
  const bankCode = process.env.SEPAY_BANK_CODE?.trim();
  const accountNumber = process.env.SEPAY_BANK_ACCOUNT?.trim();
  const accountName = process.env.SEPAY_ACCOUNT_NAME?.trim();
  if (!bankCode || !accountNumber || !accountName) {
    throw new HttpError(503, "PAYMENT_NOT_CONFIGURED", "Chưa cấu hình tài khoản ngân hàng SePay trong biến môi trường");
  }
  return { mode, bankCode, accountNumber, accountName };
};

export function paymentCodeOf(orderCode: string) {
  return `BS${orderCode}`.replace(/[^A-Z0-9]/gi, "").toUpperCase();
}

export function transferPaymentOf(orderCode: string, amount: number): TransferPayment {
  const config = bankConfig();
  const code = paymentCodeOf(orderCode);
  const query = new URLSearchParams({
    amount: String(Math.round(amount)),
    addInfo: code,
    accountName: config.accountName,
  });
  return {
    provider: "SEPAY",
    mode: config.mode,
    code,
    amount,
    qrUrl: `https://img.vietqr.io/image/${encodeURIComponent(config.bankCode)}-${encodeURIComponent(config.accountNumber)}-compact2.png?${query}`,
  };
}

export const sepayWebhookSchema = z.object({
  id: z.union([z.number(), z.string()]).transform(String),
  code: z.string().nullable().optional(),
  content: z.string().nullable().optional(),
  transferType: z.string(),
  transferAmount: z.number(),
  referenceCode: z.string().nullable().optional(),
  accountNumber: z.string().nullable().optional(),
});

export function assertSepayWebhookKey(authorization: string | undefined) {
  const expected = process.env.SEPAY_WEBHOOK_API_KEY?.trim();
  if (process.env.SEPAY_PAYMENT_MODE === "sandbox" && process.env.SEPAY_ALLOW_UNAUTHENTICATED_WEBHOOK === "true") {
    return;
  }
  if (!expected) throw new HttpError(503, "PAYMENT_NOT_CONFIGURED", "Chưa cấu hình SEPAY_WEBHOOK_API_KEY");
  const valid = authorization === `Apikey ${expected}`
    || authorization === `Bearer ${expected}`;
  if (!valid) throw new HttpError(401, "PAYMENT_WEBHOOK_INVALID", "Webhook SePay không hợp lệ");
}
