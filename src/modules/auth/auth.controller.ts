import { Request, Response, NextFunction } from "express";
import { AuthService } from "./auth.service";

const authService = new AuthService();

export class AuthController {
  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.login(req.body.username, req.body.password);
      return res.status(200).json({
        success: true,
        message: "Đăng nhập thành công",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async refreshToken(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.refreshToken(req.body.refreshToken);
      return res.status(200).json({
        success: true,
        message: "Làm mới token thành công",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async changePassword(req: Request, res: Response, next: NextFunction) {
    try {
      await authService.changePassword(req.user!.userId, req.body.oldPassword, req.body.newPassword);
      return res.status(200).json({
        success: true,
        message: "Đổi mật khẩu thành công. Vui lòng đăng nhập lại",
        data: null,
      });
    } catch (error) {
      next(error);
    }
  }

  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      await authService.logout(req.user!.userId, req.body.refreshToken);
      return res.status(200).json({
        success: true,
        message: "Đăng xuất thành công",
        data: null,
      });
    } catch (error) {
      next(error);
    }
  }
}