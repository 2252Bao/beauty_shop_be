import { Router } from "express";
import { AuthController } from "./auth.controller";
import { authenticate } from "./auth.middleware";

const router = Router();
const controller = new AuthController();

router.post("/login", (req, res, next) => controller.login(req, res, next));
router.post("/refresh-token", (req, res, next) => controller.refreshToken(req, res, next));
router.post("/change-password", authenticate, (req, res, next) => controller.changePassword(req, res, next));
router.post("/logout", authenticate, (req, res, next) => controller.logout(req, res, next));

export default router;