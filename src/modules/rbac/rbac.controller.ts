import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { RbacService } from "./rbac.service";

const permissionIdsSchema = z.object({
  permissionIds: z.array(z.number().int().positive()),
});
const rbacService = new RbacService();

export class RbacController {
  async getRoles(_req: Request, res: Response, next: NextFunction) {
    try {
      const data = await rbacService.getRoles();
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  }

  async getPermissions(_req: Request, res: Response, next: NextFunction) {
    try {
      const data = await rbacService.getPermissions();
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  }

  async updateRolePermissions(req: Request, res: Response, next: NextFunction) {
    try {
      const { permissionIds } = permissionIdsSchema.parse(req.body);
      const roleId = Number(req.params.roleId);
      if (!Number.isInteger(roleId) || roleId <= 0) {
        throw Object.assign(new Error("Role không hợp lệ"), {
          statusCode: 422,
          errorCode: "COMMON_VALIDATION_FAILED",
        });
      }
      const data = await rbacService.updateRolePermissions(roleId, permissionIds);
      return res.status(200).json({
        success: true,
        message: "Cập nhật quyền hạn cho vai trò thành công",
        data,
      });
    } catch (error) {
      return next(error);
    }
  }
}
