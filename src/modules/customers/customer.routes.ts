import { Router } from "express";
import { authenticate, requireAdmin, requirePermission } from "../auth/auth.middleware";
import { CustomerController } from "./customer.controller";

const router = Router();
const controller = new CustomerController();

router.use(authenticate);

router.get("/", requirePermission("CUSTOMER_VIEW"), (req, res, next) => controller.getList(req, res, next));
router.post("/", requirePermission("CUSTOMER_MANAGE"), (req, res, next) => controller.create(req, res, next));
router.get("/:customerCode", requirePermission("CUSTOMER_VIEW"), (req, res, next) => controller.getDetail(req, res, next));
router.put("/:customerCode", requirePermission("CUSTOMER_MANAGE"), (req, res, next) => controller.update(req, res, next));
router.patch("/:customerCode/lock", requireAdmin, (req, res, next) => controller.lock(req, res, next));
router.patch("/:customerCode/unlock", requireAdmin, (req, res, next) => controller.unlock(req, res, next));

export default router;