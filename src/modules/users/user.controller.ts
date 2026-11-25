import type { NextFunction, Request, Response } from "express";
import { UserService } from "./user.service";
import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserRolesSchema,
  usernameParamSchema,
} from "./user.schema";

const userService = new UserService();

export class UserController {
  async getList(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listUsersQuerySchema.parse(req.query);
      const data = await userService.getUsers(query);
      return res.status(200).json({ success: true, message: "Lấy danh sách người dùng thành công", data });
    } catch (error) {
      return next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const input = createUserSchema.parse(req.body);
      const data = await userService.createUser(input);
      return res.status(201).json({ success: true, message: "Tạo tài khoản nhân viên thành công", data });
    } catch (error) {
      return next(error);
    }
  }

  async getMe(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await userService.getMe(req.user!.userId);
      return res.status(200).json({ success: true, message: "Lấy thông tin tài khoản thành công", data });
    } catch (error) {
      return next(error);
    }
  }

  async unlock(req: Request, res: Response, next: NextFunction) {
    try {
      const username = usernameParamSchema.parse(req.params.username);
      const data = await userService.unlock(username);
      return res.status(200).json({
        success: true,
        message: "Mở khóa tài khoản thành công",
        data,
      });
    } catch (error) {
      return next(error);
    }
  }

  async updateRoles(req: Request, res: Response, next: NextFunction) {
    try {
      const username = usernameParamSchema.parse(req.params.username);
      const input = updateUserRolesSchema.parse(req.body);
      const data = await userService.updateUserRoles(username, input, {
        userId: req.user!.userId,
        ip: req.ip,
      });
      return res.status(200).json({
        success: true,
        message: "Cập nhật vai trò tài khoản thành công",
        data,
      });
    } catch (error) {
      return next(error);
    }
  }
}
