import { Router } from "express";
import { authenticate, requirePermission } from "../auth/auth.middleware";
import { CategoryController } from "./category.controller";

const router = Router();
const controller = new CategoryController();

router.use(authenticate);

router.get("/", requirePermission("PRODUCT_VIEW"), (req, res, next) => controller.getList(req, res, next));
router.get("/:categoryCode", requirePermission("PRODUCT_VIEW"), (req, res, next) => controller.getDetail(req, res, next));
router.post("/", requirePermission("CATEGORY_MANAGE"), (req, res, next) => controller.create(req, res, next));
router.put("/:categoryCode", requirePermission("CATEGORY_MANAGE"), (req, res, next) => controller.update(req, res, next));
router.patch("/:categoryCode/deactivate", requirePermission("CATEGORY_MANAGE"), (req, res, next) => controller.deactivate(req, res, next));
router.delete("/:categoryCode", requirePermission("CATEGORY_MANAGE"), (req, res, next) => controller.remove(req, res, next));

export default router;
