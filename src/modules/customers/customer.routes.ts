import { Router } from "express";
import { CustomerController } from "./customer.controller";

const router = Router();
const controller = new CustomerController();

router.get("/", (req, res, next) => controller.getList(req, res, next));
router.post("/", (req, res, next) => controller.create(req, res, next));
router.get("/:customerCode", (req, res, next) => controller.getDetail(req, res, next));

export default router;