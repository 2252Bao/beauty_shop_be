import { Request, Response, NextFunction } from "express";
import { CustomerService } from "./customer.service";
import {
  createCustomerSchema,
  customerCodeParamSchema,
  listCustomersQuerySchema,
  lockCustomerSchema,
  updateCustomerSchema,
} from "./customer.schema";

const customerService = new CustomerService();
const ctxOf = (req: Request) => ({ userId: req.user!.userId, ip: req.ip });

export class CustomerController {
  async getList(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listCustomersQuerySchema.parse(req.query);
      const result = await customerService.getCustomers(query);
      return res.status(200).json({
        success: true,
        message: "Lấy danh sách khách hàng thành công",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const validatedData = createCustomerSchema.parse(req.body);
      const phoneNumber = validatedData.phoneNumber ?? validatedData.phone;
      if (!phoneNumber) {
        throw Object.assign(new Error("Số điện thoại là bắt buộc"), {
          statusCode: 422,
          errorCode: "COMMON_VALIDATION_FAILED",
        });
      }
      const customer = await customerService.createCustomer({
        ...validatedData,
        phoneNumber,
      });
      return res.status(201).json({
        success: true,
        message: "Thêm khách hàng thành công",
        data: customer,
      });
    } catch (error) {
      next(error);
    }
  }

  async getDetail(req: Request, res: Response, next: NextFunction) {
    try {
      const customerCode = req.params.customerCode as string;
      const customer = await customerService.getCustomerByCode(customerCode);
      return res.status(200).json({
        success: true,
        message: "Lấy thông tin khách hàng thành công",
        data: customer,
      });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { customerCode } = customerCodeParamSchema.parse(req.params);
      const data = updateCustomerSchema.parse(req.body);
      const phoneNumber = data.phoneNumber ?? data.phone;
      const normalizedData = {
        fullName: data.fullName,
        phoneNumber,
        email: data.email,
        dateOfBirth: data.dateOfBirth,
        gender: data.gender,
        address: data.address,
        skinType: data.skinType,
      };
      const customer = await customerService.updateCustomer(customerCode, normalizedData, ctxOf(req));
      return res.status(200).json({
        success: true,
        message: "Cập nhật khách hàng thành công",
        data: customer,
      });
    } catch (error) {
      next(error);
    }
  }

  async lock(req: Request, res: Response, next: NextFunction) {
    try {
      const { customerCode } = customerCodeParamSchema.parse(req.params);
      const { forceLock } = lockCustomerSchema.parse(req.body);
      const customer = await customerService.setCustomerStatus(
        customerCode,
        "INACTIVE",
        forceLock,
        ctxOf(req),
      );
      return res.status(200).json({
        success: true,
        message: "Khóa tài khoản khách hàng thành công",
        data: customer,
      });
    } catch (error) {
      next(error);
    }
  }

  async unlock(req: Request, res: Response, next: NextFunction) {
    try {
      const { customerCode } = customerCodeParamSchema.parse(req.params);
      const customer = await customerService.setCustomerStatus(
        customerCode,
        "ACTIVE",
        true,
        ctxOf(req),
      );
      return res.status(200).json({
        success: true,
        message: "Khôi phục khách hàng thành công",
        data: customer,
      });
    } catch (error) {
      next(error);
    }
  }
}