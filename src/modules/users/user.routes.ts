import { Router } from "express";
import { authenticate, requireAdmin } from "../auth/auth.middleware";
import { UserController } from "./user.controller";

const router = Router();
const controller = new UserController();

router.get("/me", authenticate, (req, res, next) => controller.getMe(req, res, next));
router.get("/", authenticate, requireAdmin, (req, res, next) => controller.getList(req, res, next));
router.post("/", authenticate, requireAdmin, (req, res, next) => controller.create(req, res, next));
router.patch("/:username/unlock", authenticate, requireAdmin, (req, res, next) =>
  controller.unlock(req, res, next),
);

export default router;
