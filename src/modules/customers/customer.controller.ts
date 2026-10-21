import { Request, Response, NextFunction } from "express";
import { CustomerService } from "./customer.service";
import { createCustomerSchema, listCustomersQuerySchema } from "./customer.schema";

const customerService = new CustomerService();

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
      const customer = await customerService.createCustomer(validatedData);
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
}