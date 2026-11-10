import { Router } from "express";
import { authenticate, requirePermission } from "../auth/auth.middleware";
import { BrandController } from "./brand.controller";

const router = Router();
const controller = new BrandController();

router.use(authenticate);

router.get("/", requirePermission("PRODUCT_VIEW"), (req, res, next) => controller.getList(req, res, next));
router.get("/:brandCode", requirePermission("PRODUCT_VIEW"), (req, res, next) => controller.getDetail(req, res, next));
router.post("/", requirePermission("BRAND_MANAGE"), (req, res, next) => controller.create(req, res, next));
router.put("/:brandCode", requirePermission("BRAND_MANAGE"), (req, res, next) => controller.update(req, res, next));
router.patch("/:brandCode/deactivate", requirePermission("BRAND_MANAGE"), (req, res, next) => controller.deactivate(req, res, next));
router.delete("/:brandCode", requirePermission("BRAND_MANAGE"), (req, res, next) => controller.remove(req, res, next));

export default router;
