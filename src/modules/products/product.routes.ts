import { Router } from "express";
import { authenticate, requirePermission } from "../auth/auth.middleware";
import { ProductController } from "./product.controller";

const router = Router();
const controller = new ProductController();

router.use(authenticate);

router.get("/", requirePermission("PRODUCT_VIEW"), (req, res, next) => controller.getList(req, res, next));
router.get("/:sku", requirePermission("PRODUCT_VIEW"), (req, res, next) => controller.getDetail(req, res, next));
router.post("/", requirePermission("PRODUCT_MANAGE"), (req, res, next) => controller.create(req, res, next));
router.put("/:sku", requirePermission("PRODUCT_MANAGE"), (req, res, next) => controller.update(req, res, next));
router.patch("/:sku/discontinue", requirePermission("PRODUCT_MANAGE"), (req, res, next) => controller.discontinue(req, res, next));
router.patch("/:sku/reactivate", requirePermission("PRODUCT_MANAGE"), (req, res, next) => controller.reactivate(req, res, next));

export default router;
