// Giờ Việt Nam cho mọi phép tính theo giờ địa phương (giờ vàng khuyến mãi, ngày báo cáo)
process.env.TZ = process.env.TZ || "Asia/Ho_Chi_Minh";

import "dotenv/config";

import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import prisma from "./config/prisma";
import { apiRouter } from "./api";
import { UPLOAD_ROOT, UPLOAD_URL_PREFIX } from "./api/catalog";

const app = express();

app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

app.get("/api/health", async (_req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ success: true, status: "ok", database: "up" });
  } catch {
    res.status(503).json({ success: false, status: "degraded", database: "down" });
  }
});

// Ảnh sản phẩm đã tải lên
app.use(UPLOAD_URL_PREFIX, express.static(UPLOAD_ROOT, { fallthrough: false }));

app.use("/api/v1", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
}, apiRouter);

app.use((req: Request, res: Response) => {
  res.status(404).json({ success: false, errorCode: "COMMON_NOT_FOUND", message: `Không có API ${req.method} ${req.path}` });
});

// Lỗi ngoài router (JSON sai cú pháp, file tĩnh không có...)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const e = err as { type?: string; status?: number; statusCode?: number; message?: string };
  if (e?.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, errorCode: "COMMON_VALIDATION_FAILED", message: "Body không phải JSON hợp lệ" });
  }
  const status = e?.status ?? e?.statusCode ?? 500;
  if (status === 404) return res.status(404).json({ success: false, errorCode: "COMMON_NOT_FOUND", message: "Không tìm thấy tài nguyên" });
  console.error(err);
  return res.status(status).json({ success: false, errorCode: "COMMON_INTERNAL_ERROR", message: e?.message ?? "Lỗi máy chủ" });
});

const PORT = Number(process.env.PORT ?? 3000);
app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});

export default app;
