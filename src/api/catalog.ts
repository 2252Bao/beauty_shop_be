import fs from "fs";
import path from "path";
import crypto from "crypto";
import multer from "multer";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma";
import { HttpError, filterOf, keywordOf, notFound, num, ok, paginate, pageArgs, parseBody } from "../core/http";
import type { Route } from "../core/router";
import { hasPermission } from "../domain/permissions";
import { disposeProductStockForDeactivate } from "./disposals";

export const UPLOAD_ROOT = path.resolve(process.cwd(), "uploads");
const PRODUCT_UPLOAD_DIR = path.join(UPLOAD_ROOT, "products");
/** Ảnh được phục vụ ở `/api/uploads/...` (đi qua proxy `/api` của Vite). */
export const UPLOAD_URL_PREFIX = "/api/uploads";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_FILES_PER_UPLOAD = 5;
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(PRODUCT_UPLOAD_DIR, { recursive: true });
      cb(null, PRODUCT_UPLOAD_DIR);
    },
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${path.extname(file.originalname).toLowerCase()}`),
  }),
});

const skinTypes = ["ALL_SKIN_TYPES", "OILY", "DRY", "COMBINATION", "SENSITIVE", "NORMAL"] as const;
const units = ["days", "months", "years"] as const;

const productFields = {
  productName: z.string().trim().min(1, "Vui lòng nhập tên sản phẩm"),
  categoryCode: z.string().trim().min(1, "Vui lòng chọn danh mục"),
  brandCode: z.string().trim().min(1, "Vui lòng chọn thương hiệu"),
  unit: z.string().trim().min(1, "Vui lòng nhập đơn vị tính"),
  volume: z.string().trim().optional(),
  skinType: z.union([z.enum(skinTypes), z.array(z.enum(skinTypes)).min(1)]).optional(),
  retailPrice: z.number({ error: "Giá bán phải là số" }).positive("Giá bán phải lớn hơn 0"),
  taxRate: z.number({ error: "Thuế suất phải là số" }).min(0, "Thuế suất không được âm"),
  minStockAlert: z.number().int().min(0).optional(),
  barcode: z.string().trim().optional(),
  packagingDetail: z.string().optional(),
  shelfLifeMonths: z.number().int().positive().nullable().optional(),
  shelfLifeValue: z.number().int().positive().nullable().optional(),
  shelfLifeUnit: z.enum(units).nullable().optional(),
  expiryWarningDays: z.number().int().min(0).max(3650).optional(),
  expiryWarningValue: z.number().int().min(0).optional(),
  expiryWarningUnit: z.enum(units).optional(),
  description: z.string().optional(),
};
const createProductSchema = z.object({
  ...productFields,
  sku: z.string().trim().min(1, "Vui lòng nhập SKU"),
  images: z.array(z.string()).optional(),
});
const updateProductSchema = z.object(productFields);
const destroyForDeactivateSchema = z.object({
  reasonCode: z.enum(["EXPIRED", "NEAR_EXPIRY", "DAMAGED", "RECALL"], { error: "Vui lòng chọn mã lý do xuất hủy hợp lệ" }),
  reason: z.string().trim().min(1, "Vui lòng nhập diễn giải lý do xuất hủy"),
});

export const productInclude = {
  category: true,
  brand: true,
  images: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
  batches: { select: { onHandQty: true, warehouseQuantity: true } },
} satisfies Prisma.ProductInclude;
export type ProductRow = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

// Cột skin_type là mảng; API vẫn trả như cũ: 1 loại → chuỗi, nhiều loại → mảng, rỗng → "ALL_SKIN_TYPES".
const encodeSkin = (v: string | string[] | undefined) => (v === undefined ? undefined : Array.isArray(v) ? v : [v]);
const decodeSkin = (v: string[]) => {
  const parts = v.filter(Boolean);
  if (parts.length === 0) return "ALL_SKIN_TYPES";
  return parts.length > 1 ? parts : parts[0];
};

/** Trường hạn dùng/cận hạn của sản phẩm (dạng FE), dùng cho cảnh báo lô. */
export function expiryFieldsOf(p: {
  expiryWarningDays: number | null; expiryWarningValue: number | null; expiryWarningUnit: string | null;
}) {
  return {
    expiryWarningDays: p.expiryWarningDays ?? 60,
    expiryWarningValue: p.expiryWarningValue ?? undefined,
    expiryWarningUnit: (p.expiryWarningUnit ?? undefined) as "days" | "months" | "years" | undefined,
  };
}

/** `ProductItem` của FE. */
export function toProductItem(p: ProductRow) {
  const images = p.images.map((img) => ({ imageId: img.id, url: img.url }));
  // Tồn kệ = tổng tồn - tồn kho (giống mock FE `withNames`); tính tại chỗ, chưa dùng hàm chung của stock-lib.
  const currentStock = p.batches.reduce((s, b) => s + b.onHandQty, 0);
  const warehouseQuantity = p.batches.reduce((s, b) => s + b.warehouseQuantity, 0);
  return {
    id: p.id,
    sku: p.sku,
    productName: p.productName,
    categoryCode: p.category.categoryCode,
    categoryName: p.category.categoryName,
    brandCode: p.brand.brandCode,
    brandName: p.brand.brandName,
    unit: p.unit,
    volume: p.volume ?? undefined,
    packagingDetail: p.packagingDetail ?? undefined,
    skinType: decodeSkin(p.skinType),
    retailPrice: num(p.retailPrice),
    taxRate: num(p.taxRate),
    minStockAlert: p.minStockAlert,
    currentStock,
    warehouseQuantity,
    displayQuantity: currentStock - warehouseQuantity,
    barcode: p.barcode ?? undefined,
    shelfLifeMonths: p.shelfLifeMonths,
    shelfLifeValue: p.shelfLifeValue,
    shelfLifeUnit: p.shelfLifeUnit as "days" | "months" | "years" | null,
    ...expiryFieldsOf(p),
    description: p.description ?? undefined,
    imageUrl: images[0]?.url ?? p.imageUrl ?? null,
    images,
    isSellable: p.isSellable,
    status: p.status as "ACTIVE" | "DISCONTINUED",
  };
}

export async function findProduct(sku: string): Promise<ProductRow> {
  const found = await prisma.product.findFirst({ where: { sku: { equals: sku, mode: "insensitive" } }, include: productInclude });
  if (!found) throw notFound("PROD_NOT_FOUND", "Không tìm thấy sản phẩm");
  return found;
}

async function findCategory(code: string) {
  const found = await prisma.category.findFirst({ where: { categoryCode: { equals: code, mode: "insensitive" } } });
  if (!found) throw notFound("PROD_CATEGORY_NOT_FOUND", "Không tìm thấy danh mục");
  return found;
}

async function findBrand(code: string) {
  const found = await prisma.brand.findFirst({ where: { brandCode: { equals: code, mode: "insensitive" } } });
  if (!found) throw notFound("PROD_BRAND_NOT_FOUND", "Không tìm thấy thương hiệu");
  return found;
}

async function assertBarcodeUnique(barcode: string | undefined, exceptId?: number) {
  if (!barcode) return;
  const dup = await prisma.product.findFirst({ where: { barcode, ...(exceptId ? { id: { not: exceptId } } : {}) } });
  if (dup) throw new HttpError(409, "PROD_BARCODE_DUPLICATED", "Mã vạch đã tồn tại");
}

function removeUploadedFiles(files: Express.Multer.File[]) {
  for (const f of files) fs.promises.unlink(f.path).catch(() => undefined);
}

const productRoutes: Route[] = [
  {
    method: "GET",
    path: "/products",
    permission: "PRODUCT_VIEW",
    handler: async ({ query }) => {
      const kw = keywordOf(query);
      const brandCode = filterOf(query, "brandCode");
      const categoryCode = filterOf(query, "categoryCode");
      const status = filterOf(query, "status");
      const where: Prisma.ProductWhereInput = {
        ...(kw ? {
          OR: [
            { productName: { contains: kw, mode: "insensitive" } },
            { sku: { contains: kw, mode: "insensitive" } },
            { barcode: { contains: kw, mode: "insensitive" } },
            { brand: { brandName: { contains: kw, mode: "insensitive" } } },
          ],
        } : {}),
        ...(brandCode ? { brand: { brandCode } } : {}),
        ...(categoryCode ? { category: { categoryCode } } : {}),
        ...(status && status !== "LOW_STOCK" ? { status } : {}),
      };
      if (status === "LOW_STOCK") {
        const rows = await prisma.product.findMany({ where, include: productInclude, orderBy: { id: "desc" } });
        const items = rows.map(toProductItem).filter((p) => p.currentStock <= (p.minStockAlert ?? 10));
        return ok(paginate(items, query), "Lấy danh sách sản phẩm thành công");
      }
      const { page, pageSize, skip, take } = pageArgs(query);
      const [rows, totalItems] = await Promise.all([
        prisma.product.findMany({ where, include: productInclude, orderBy: { id: "desc" }, skip, take }),
        prisma.product.count({ where }),
      ]);
      return ok({ items: rows.map(toProductItem), page, pageSize, totalItems }, "Lấy danh sách sản phẩm thành công");
    },
  },
  {
    method: "GET",
    path: "/products/:sku",
    permission: "PRODUCT_VIEW",
    handler: async ({ params }) => ok(toProductItem(await findProduct(params.sku))),
  },
  {
    method: "POST",
    path: "/products",
    permission: "PRODUCT_MANAGE",
    handler: async ({ body }) => {
      const input = parseBody(createProductSchema, body);
      const sku = input.sku.toUpperCase();
      if (await prisma.product.findFirst({ where: { sku: { equals: sku, mode: "insensitive" } } })) {
        throw new HttpError(409, "PROD_SKU_DUPLICATED", "SKU đã tồn tại");
      }
      const category = await findCategory(input.categoryCode);
      const brand = await findBrand(input.brandCode);
      await assertBarcodeUnique(input.barcode);
      const images = input.images ?? [];
      const created = await prisma.product.create({
        data: {
          sku,
          productName: input.productName,
          categoryId: category.id,
          brandId: brand.id,
          unit: input.unit,
          volume: input.volume || null,
          skinType: encodeSkin(input.skinType) ?? ["ALL_SKIN_TYPES"],
          retailPrice: input.retailPrice,
          taxRate: input.taxRate,
          minStockAlert: input.minStockAlert ?? 5,
          barcode: input.barcode || null,
          packagingDetail: input.packagingDetail || null,
          shelfLifeMonths: input.shelfLifeMonths ?? null,
          shelfLifeValue: input.shelfLifeValue ?? null,
          shelfLifeUnit: input.shelfLifeUnit ?? null,
          expiryWarningDays: input.expiryWarningDays ?? 60,
          expiryWarningValue: input.expiryWarningValue ?? null,
          expiryWarningUnit: input.expiryWarningUnit ?? null,
          description: input.description || null,
          imageUrl: images[0] ?? null,
          isSellable: true,
          status: "ACTIVE",
          images: { create: images.map((url, i) => ({ url, sortOrder: i })) },
        },
        include: productInclude,
      });
      return ok(toProductItem(created), "Thêm sản phẩm thành công", 201);
    },
  },
  {
    method: "PUT",
    path: "/products/:sku",
    permission: "PRODUCT_MANAGE",
    handler: async ({ params, body }) => {
      const input = parseBody(updateProductSchema, body);
      const target = await findProduct(params.sku);
      const category = await findCategory(input.categoryCode);
      const brand = await findBrand(input.brandCode);
      await assertBarcodeUnique(input.barcode, target.id);
      // Như mock: gửi kiểu cũ (shelfLifeMonths / expiryWarningDays) mà không kèm cặp mới thì xóa cặp mới.
      const shelfLifeValue = input.shelfLifeValue === undefined
        ? input.shelfLifeMonths !== undefined ? null : target.shelfLifeValue : input.shelfLifeValue;
      const shelfLifeUnit = input.shelfLifeUnit === undefined
        ? input.shelfLifeMonths !== undefined ? null : target.shelfLifeUnit : input.shelfLifeUnit;
      const expiryWarningValue = input.expiryWarningValue === undefined
        ? input.expiryWarningDays !== undefined ? null : target.expiryWarningValue : input.expiryWarningValue;
      const expiryWarningUnit = input.expiryWarningUnit === undefined
        ? input.expiryWarningDays !== undefined ? null : target.expiryWarningUnit : input.expiryWarningUnit;
      const updated = await prisma.product.update({
        where: { id: target.id },
        data: {
          productName: input.productName,
          categoryId: category.id,
          brandId: brand.id,
          unit: input.unit,
          volume: input.volume ?? target.volume,
          skinType: encodeSkin(input.skinType) ?? target.skinType,
          retailPrice: input.retailPrice,
          taxRate: input.taxRate,
          minStockAlert: input.minStockAlert ?? target.minStockAlert,
          barcode: input.barcode || null,
          packagingDetail: input.packagingDetail ?? target.packagingDetail,
          shelfLifeMonths: input.shelfLifeMonths === undefined ? target.shelfLifeMonths : input.shelfLifeMonths,
          shelfLifeValue,
          shelfLifeUnit,
          expiryWarningDays: input.expiryWarningDays ?? target.expiryWarningDays ?? 60,
          expiryWarningValue,
          expiryWarningUnit,
          description: input.description ?? target.description,
        },
        include: productInclude,
      });
      return ok(toProductItem(updated), "Cập nhật sản phẩm thành công");
    },
  },
  {
    method: "PATCH",
    path: "/products/:sku/deactivate",
    permission: "PRODUCT_MANAGE",
    handler: async ({ params, body, permissions, user, now }) => {
      // Như mock FE mới: chỉ người có quyền duyệt xuất hủy (Quản lý, Chủ cửa hàng) được ngừng kinh doanh.
      if (!hasPermission(permissions, "STOCK_DISPOSAL_APPROVE")) {
        throw new HttpError(403, "AUTH_FORBIDDEN", "Nhân viên kho không có quyền xuất hủy & ngừng kinh doanh sản phẩm");
      }
      const target = await findProduct(params.sku);
      const currentStock = target.batches.reduce((s, b) => s + b.onHandQty, 0);
      if (currentStock > 0) {
        const rawDisposal = body && typeof body === "object" && "disposal" in body ? (body as { disposal?: unknown }).disposal : undefined;
        if (!rawDisposal) throw new HttpError(409, "PROD_HAS_STOCK", "Sản phẩm còn tồn kho, không thể ngừng kinh doanh");
        const disposalInput = parseBody(destroyForDeactivateSchema, rawDisposal);
        const result = await disposeProductStockForDeactivate({
          productId: target.id, reasonCode: disposalInput.reasonCode, reason: disposalInput.reason, canApprove: true, user, now,
        });
        const after = await prisma.product.findUniqueOrThrow({ where: { id: target.id } });
        const message = result.disposalStatus === "APPROVED"
          ? `Đã xuất hủy tồn kho (${result.disposalCode}) và ngừng kinh doanh sản phẩm`
          : `Đã lập phiếu xuất hủy ${result.disposalCode} chờ Quản lý duyệt; sản phẩm sẽ tự động ngừng kinh doanh sau khi duyệt`;
        return ok({ sku: target.sku, status: after.status, ...result }, message);
      }
      await prisma.product.update({ where: { id: target.id }, data: { status: "DISCONTINUED" } });
      return ok({ sku: target.sku, status: "DISCONTINUED" }, "Ngừng kinh doanh sản phẩm thành công");
    },
  },
  {
    method: "PATCH",
    path: "/products/:sku/restore",
    permission: "PRODUCT_MANAGE",
    handler: async ({ params, permissions }) => {
      if (!hasPermission(permissions, "STOCK_DISPOSAL_APPROVE")) {
        throw new HttpError(403, "AUTH_FORBIDDEN", "Nhân viên kho không có quyền khôi phục trạng thái kinh doanh sản phẩm");
      }
      const target = await findProduct(params.sku);
      await prisma.product.update({ where: { id: target.id }, data: { status: "ACTIVE" } });
      return ok({ sku: target.sku, status: "ACTIVE" }, "Khôi phục sản phẩm thành công");
    },
  },
  {
    method: "POST",
    path: "/products/:sku/images",
    permission: "PRODUCT_MANAGE",
    before: [upload.array("files", 20)],
    handler: async ({ params, req }) => {
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      if (files.length === 0 || files.length > MAX_FILES_PER_UPLOAD
        || files.some((f) => !ALLOWED_IMAGE_TYPES.includes(f.mimetype) || f.size > MAX_FILE_SIZE_BYTES)) {
        removeUploadedFiles(files);
        throw new HttpError(422, "PROD_IMAGE_INVALID", "File không đúng định dạng hoặc vượt quá dung lượng");
      }
      let target: ProductRow;
      try {
        target = await findProduct(params.sku);
      } catch (err) {
        removeUploadedFiles(files);
        throw err;
      }
      const start = target.images.reduce((m, i) => Math.max(m, i.sortOrder), -1) + 1;
      await prisma.productImage.createMany({
        data: files.map((f, i) => ({ productId: target.id, url: `${UPLOAD_URL_PREFIX}/products/${f.filename}`, sortOrder: start + i })),
      });
      const images = await prisma.productImage.findMany({ where: { productId: target.id }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
      await prisma.product.update({ where: { id: target.id }, data: { imageUrl: images[0]?.url ?? null } });
      return ok({ sku: target.sku, images: images.map((i) => ({ imageId: i.id, url: i.url })) }, "Tải lên hình ảnh thành công", 201);
    },
  },
  {
    method: "DELETE",
    path: "/products/:sku/images/:imageId",
    permission: "PRODUCT_MANAGE",
    handler: async ({ params }) => {
      const target = await findProduct(params.sku);
      const image = target.images.find((i) => i.id === Number(params.imageId));
      if (!image) throw notFound("PROD_IMAGE_NOT_FOUND", "Không tìm thấy hình ảnh");
      await prisma.productImage.delete({ where: { id: image.id } });
      const remaining = target.images.filter((i) => i.id !== image.id);
      await prisma.product.update({ where: { id: target.id }, data: { imageUrl: remaining[0]?.url ?? null } });
      if (image.url.startsWith(`${UPLOAD_URL_PREFIX}/`)) {
        fs.promises.unlink(path.join(UPLOAD_ROOT, image.url.slice(UPLOAD_URL_PREFIX.length + 1))).catch(() => undefined);
      }
      return ok(null, "Xóa hình ảnh thành công");
    },
  },
];

/** Danh mục và thương hiệu có cùng bộ API. */
function codeNameRoutes(kind: "category" | "brand"): Route[] {
  const isCat = kind === "category";
  const resource = isCat ? "/categories" : "/brands";
  const codeKey = isCat ? "categoryCode" : "brandCode";
  const nameKey = isCat ? "categoryName" : "brandName";
  const label = isCat ? "danh mục" : "thương hiệu";
  const prefix = isCat ? "PROD_CATEGORY" : "PROD_BRAND";
  const createSchema = z.object({
    [codeKey]: z.string().trim().min(1, "Vui lòng nhập mã"),
    [nameKey]: z.string().trim().min(1, "Vui lòng nhập tên"),
    description: z.string().trim().optional(),
  });
  const updateSchema = z.object({
    [nameKey]: z.string().trim().min(1, "Vui lòng nhập tên"),
    description: z.string().trim().optional(),
  });
  // Category và Brand có cùng hình dạng cột; dùng delegate chung.
  const model = (isCat ? prisma.category : prisma.brand) as unknown as typeof prisma.category;
  type Row = { id: number; categoryCode?: string; brandCode?: string; categoryName?: string; brandName?: string; description: string | null; status: string };
  const codeOf = (r: Row) => String((r as Record<string, unknown>)[codeKey]);
  const fkWhere = (id: number): Prisma.ProductWhereInput => (isCat ? { categoryId: id } : { brandId: id });

  const toItem = async (r: Row) => ({
    id: r.id,
    [codeKey]: codeOf(r),
    [nameKey]: (r as Record<string, unknown>)[nameKey],
    description: r.description ?? undefined,
    status: r.status,
    productCount: await prisma.product.count({ where: { ...fkWhere(r.id), status: "ACTIVE" } }),
  });
  const find = async (code: string): Promise<Row> => {
    const found = await model.findFirst({ where: { [codeKey]: { equals: code, mode: "insensitive" } } as never });
    if (!found) throw notFound(`${prefix}_NOT_FOUND`, `Không tìm thấy ${label}`);
    return found as unknown as Row;
  };

  return [
    {
      method: "GET",
      path: resource,
      permission: "PRODUCT_VIEW",
      handler: async ({ query }) => {
        const kw = keywordOf(query);
        const status = filterOf(query, "status");
        const where = {
          ...(kw ? { OR: [{ [codeKey]: { contains: kw, mode: "insensitive" } }, { [nameKey]: { contains: kw, mode: "insensitive" } }] } : {}),
          ...(status ? { status } : {}),
        };
        const { page, pageSize, skip, take } = pageArgs(query);
        const [rows, totalItems] = await Promise.all([
          model.findMany({ where: where as never, orderBy: { id: "desc" }, skip, take }),
          model.count({ where: where as never }),
        ]);
        const items = await Promise.all((rows as unknown as Row[]).map(toItem));
        return ok({ items, page, pageSize, totalItems }, `Lấy danh sách ${label} thành công`);
      },
    },
    {
      method: "GET",
      path: `${resource}/:code`,
      permission: "PRODUCT_VIEW",
      handler: async ({ params }) => ok(await toItem(await find(params.code))),
    },
    {
      method: "POST",
      path: resource,
      permission: "PRODUCT_MANAGE",
      handler: async ({ body }) => {
        const input = parseBody(createSchema, body) as Record<string, string | undefined>;
        const code = String(input[codeKey]).toUpperCase();
        const dup = await model.findFirst({ where: { [codeKey]: { equals: code, mode: "insensitive" } } as never });
        if (dup) throw new HttpError(409, `${prefix}_DUPLICATED`, `Mã ${label} đã tồn tại`);
        const created = await model.create({
          data: { [codeKey]: code, [nameKey]: input[nameKey], description: input.description || null, status: "ACTIVE" } as never,
        });
        return ok(await toItem(created as unknown as Row), `Thêm ${label} thành công`, 201);
      },
    },
    {
      method: "PUT",
      path: `${resource}/:code`,
      permission: "PRODUCT_MANAGE",
      handler: async ({ params, body }) => {
        const input = parseBody(updateSchema, body) as Record<string, string | undefined>;
        const target = await find(params.code);
        const updated = await model.update({
          where: { id: target.id },
          data: { [nameKey]: input[nameKey], description: input.description || null } as never,
        });
        return ok(await toItem(updated as unknown as Row), `Cập nhật ${label} thành công`);
      },
    },
    {
      method: "PATCH",
      path: `${resource}/:code/deactivate`,
      permission: "PRODUCT_MANAGE",
      handler: async ({ params }) => {
        const target = await find(params.code);
        const inUse = await prisma.product.count({ where: { ...fkWhere(target.id), status: "ACTIVE" } });
        if (inUse > 0) {
          throw new HttpError(409, `${prefix}_HAS_PRODUCTS`,
            `${label[0].toUpperCase()}${label.slice(1)} còn sản phẩm đang kinh doanh, không thể ngừng sử dụng`);
        }
        await model.update({ where: { id: target.id }, data: { status: "INACTIVE" } });
        return ok({ [codeKey]: codeOf(target), status: "INACTIVE" }, `Ngừng sử dụng ${label} thành công`);
      },
    },
    {
      method: "PATCH",
      path: `${resource}/:code/restore`,
      permission: "PRODUCT_MANAGE",
      handler: async ({ params }) => {
        const target = await find(params.code);
        await model.update({ where: { id: target.id }, data: { status: "ACTIVE" } });
        return ok({ [codeKey]: codeOf(target), status: "ACTIVE" }, `Khôi phục ${label} thành công`);
      },
    },
  ];
}

export const catalogRoutes: Route[] = [...productRoutes, ...codeNameRoutes("category"), ...codeNameRoutes("brand")];
