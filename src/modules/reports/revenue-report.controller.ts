import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import * as XLSX from "xlsx";
import {
  employeePerformanceQuerySchema,
  executiveDashboardQuerySchema,
  orderHistoryQuerySchema,
} from "./revenue-report.schema";
import { RevenueReportService } from "./revenue-report.service";

const service = new RevenueReportService();

export class RevenueReportController {
  async executiveDashboard(req: Request, res: Response, next: NextFunction) {
    try {
      const query = executiveDashboardQuerySchema.parse(req.query);
      const data = await service.getExecutiveDashboard(query);
      return res.status(200).json({ success: true, message: "Lấy báo cáo thành công", data });
    } catch (error) {
      if (error instanceof ZodError) {
        return next(Object.assign(new Error("Tham số báo cáo không hợp lệ"), {
          statusCode: 422,
          errorCode: "REP_DATE_RANGE_INVALID",
        }));
      }
      return next(error);
    }
  }

  async orderHistory(req: Request, res: Response, next: NextFunction) {
    try {
      const query = orderHistoryQuerySchema.parse(req.query);
      const data = await service.getOrderHistory(query);
      return res.status(200).json({ success: true, message: "Lấy lịch sử đơn hàng thành công", data });
    } catch (error) {
      if (error instanceof ZodError) {
        return next(Object.assign(new Error("Tham số lịch sử đơn hàng không hợp lệ"), {
          statusCode: 422,
          errorCode: "COMMON_VALIDATION_FAILED",
        }));
      }
      return next(error);
    }
  }

  async orderDetail(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await service.getOrderDetail(String(req.params.orderCode));
      return res.status(200).json({ success: true, message: "Lấy chi tiết đơn hàng thành công", data });
    } catch (error) {
      return next(error);
    }
  }

  async employeePerformance(req: Request, res: Response, next: NextFunction) {
    try {
      const query = employeePerformanceQuerySchema.parse(req.query);
      const data = await service.getEmployeePerformance(String(req.params.employeeCode), query);
      return res.status(200).json({ success: true, message: "Lấy hiệu suất nhân viên thành công", data });
    } catch (error) {
      if (error instanceof ZodError) {
        return next(Object.assign(new Error("Tham số hiệu suất nhân viên không hợp lệ"), {
          statusCode: 422,
          errorCode: "COMMON_VALIDATION_FAILED",
        }));
      }
      return next(error);
    }
  }

  async exportExecutiveDashboard(req: Request, res: Response, next: NextFunction) {
    try {
      if (req.query.format !== "xlsx") {
        return next(Object.assign(new Error("Chỉ hỗ trợ định dạng XLSX"), {
          statusCode: 422,
          errorCode: "COMMON_VALIDATION_FAILED",
        }));
      }
      const query = executiveDashboardQuerySchema.parse(req.query);
      const data = await service.getExecutiveDashboard(query);
      const rows = [
        { metric: "Doanh thu", value: data.revenue_summary.revenue },
        { metric: "Tăng trưởng so với kỳ trước", value: data.revenue_summary.growth_rate_vs_previous },
        { metric: "Số đơn", value: data.revenue_summary.order_count },
        { metric: "Lợi nhuận gộp ước tính", value: data.revenue_summary.estimated_gross_profit },
        { metric: "Tỷ suất lợi nhuận gộp", value: data.revenue_summary.gross_profit_margin },
        ...data.category_breakdown.map((item) => ({
          metric: item.category_name,
          value: item.revenue,
        })),
      ];
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), "Dashboard");
      const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", 'attachment; filename="bao-cao-doanh-thu.xlsx"');
      return res.status(200).send(buffer);
    } catch (error) {
      return next(error);
    }
  }

  async exportOrderHistory(req: Request, res: Response, next: NextFunction) {
    try {
      if (req.query.format !== "xlsx") {
        return next(Object.assign(new Error("Chỉ hỗ trợ định dạng XLSX"), {
          statusCode: 422,
          errorCode: "COMMON_VALIDATION_FAILED",
        }));
      }
      const query = orderHistoryQuerySchema.parse({ ...req.query, page: "1", page_size: "100" });
      const data = await service.getOrderHistory(query);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(data.items), "Orders");
      const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", 'attachment; filename="lich-su-don-hang.xlsx"');
      return res.status(200).send(buffer);
    } catch (error) {
      return next(error);
    }
  }
}
