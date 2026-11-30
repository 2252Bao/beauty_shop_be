import "dotenv/config";

import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import authRoutes from "./modules/auth/auth.routes";
import auditLogRoutes from "./modules/audit-logs/audit-log.routes";
import customerRoutes from "./modules/customers/customer.routes";
import inventoryCheckRoutes from "./modules/inventory-checks/inventory-check.routes";
import inventoryRoutes from "./modules/inventory/inventory.routes";
import loyaltyRoutes from "./modules/loyalty/loyalty.routes";
import orderRoutes from "./modules/orders/order.routes";
import returnRoutes from "./modules/returns/return.routes";
import returnPolicyRoutes from "./modules/returns/return-policy.routes";
import shiftRoutes from "./modules/shifts/shift.routes";
import rbacRoutes from "./modules/rbac/rbac.routes";
import supplierRoutes from "./modules/suppliers/supplier.routes";
import purchaseOrderRoutes from "./modules/purchase-orders/purchase-order.routes";
import reportRoutes from "./modules/reports/report.routes";
import userRoutes from "./modules/users/user.routes";
import brandRoutes from "./modules/brands/brand.routes";
import categoryRoutes from "./modules/categories/category.routes";
import productRoutes from "./modules/products/product.routes";
import disposalRoutes from "./modules/disposals/disposal.routes";
import promotionRoutes from "./modules/promotions/promotion.routes";

import prisma from "./config/prisma";

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Endpoint kiểm tra hệ thống
app.get("/api/health", async (_req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ success: true, status: "ok", database: "up" });
  } catch {
    res.status(503).json({ success: false, status: "degraded", database: "down" });
  }
});

// 2. GẮN CÁC ROUTE NGHIỆP VỤ TẠI ĐÂY (trước 404)
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/audit-logs", auditLogRoutes);
app.use("/api/v1/customers", customerRoutes);
app.use("/api/v1/inventory-checks", inventoryCheckRoutes);
app.use("/api/v1/inventory", inventoryRoutes);
app.use("/api/v1/loyalty-config", loyaltyRoutes);
app.use("/api/v1/orders", orderRoutes);
app.use("/api/v1/returns", returnRoutes);
app.use("/api/v1/return-policies", returnPolicyRoutes);
app.use("/api/v1/shifts", shiftRoutes);
app.use("/api/v1/disposals", disposalRoutes);
app.use("/api/v1/users", userRoutes);
app.use("/api/v1/rbac", rbacRoutes);
app.use("/api/v1/categories", categoryRoutes);
app.use("/api/v1/brands", brandRoutes);
app.use("/api/v1/products", productRoutes);
app.use("/api/v1/suppliers", supplierRoutes);
app.use("/api/v1/purchase-orders", purchaseOrderRoutes);
app.use("/api/v1/reports", reportRoutes);
app.use("/api/v1/vouchers", promotionRoutes);
app.use("/api/v1/promotions", promotionRoutes);

// Middleware xử lý 404 (Không tìm thấy route)
app.use((_req: Request, res: Response) => {
  res.status(404).json({ success: false, message: "Not Found" });
});

// Middleware bắt lỗi tập trung (Bao gồm lỗi Zod validation và Database)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);

  // Xử lý nếu là lỗi Validate Zod
  if (typeof err === "object" && err !== null && "name" in err && (err as any).name === "ZodError") {
    const issues = "issues" in err && Array.isArray(err.issues) ? err.issues : [];
    return res.status(422).json({
      success: false,
      errorCode: "VALIDATION_ERROR",
      message: issues[0]?.message ?? "Dữ liệu không hợp lệ",
    });
  }

  // Xử lý lỗi nghiệp vụ có gán statusCode
  const customErr = err as { statusCode?: number; errorCode?: string; message?: string };
  const statusCode = customErr.statusCode ?? 500;
  const message = err instanceof Error ? err.message : (customErr.message ?? "Internal Server Error");

  res.status(statusCode).json({
    success: false,
    errorCode: customErr.errorCode ?? "INTERNAL_SERVER_ERROR",
    message,
  });
});

const PORT = Number(process.env.PORT ?? 3000);

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});

export default app;