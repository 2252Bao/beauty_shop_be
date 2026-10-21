import { Router } from "express";
import { authenticate, requireAdmin } from "../auth/auth.middleware";
import { RbacController } from "./rbac.controller";

const router = Router();
const controller = new RbacController();

router.use(authenticate, requireAdmin);
router.get("/roles", (req, res, next) => controller.getRoles(req, res, next));
router.get("/permissions", (req, res, next) => controller.getPermissions(req, res, next));
router.put("/roles/:roleId/permissions", (req, res, next) =>
  controller.updateRolePermissions(req, res, next),
);

export default router;
