import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import * as XLSX from "xlsx";
import PDFDocument from "pdfkit";
import {
  comparisonQuerySchema,
  productReportQuerySchema,
  purchasesReportQuerySchema,
  reportDateQuerySchema,
  reportExportQuerySchema,
  salesReportQuerySchema,
} from "./revenue-report.schema";
import { ContractReportService } from "./contract-report.service";

const service = new ContractReportService();

function validationError(errorCode: string, message: string) {
  return Object.assign(new Error(message), { statusCode: 422, errorCode });
}

export class ContractReportController {
  async revenue(req: Request, res: Response, next: NextFunction) {
    try {
      const query = reportDateQuerySchema.parse(req.query);
      return res.status(200).json({ success: true, message: "Lấy báo cáo thành công", data: await service.getRevenue(query) });
    } catch (error) {
      return next(error instanceof ZodError
        ? validationError("REP_DATE_RANGE_INVALID", "Ngày bắt đầu không được lớn hơn ngày kết thúc")
        : error);
    }
  }

  async sales(req: Request, res: Response, next: NextFunction) {
    try {
      const query = salesReportQuerySchema.parse(req.query);
      return res.status(200).json({ success: true, message: "Lấy báo cáo thành công", data: await service.getSales(query) });
    } catch (error) {
      return next(error instanceof ZodError
        ? validationError("REP_DATE_RANGE_INVALID", "Ngày bắt đầu không được lớn hơn ngày kết thúc")
        : error);
    }
  }

  async purchases(req: Request, res: Response, next: NextFunction) {
    try {
      const query = purchasesReportQuerySchema.parse(req.query);
      return res.status(200).json({ success: true, message: "Lấy báo cáo thành công", data: await service.getPurchases(query) });
    } catch (error) {
      return next(error instanceof ZodError
        ? validationError("REP_DATE_RANGE_INVALID", "Ngày bắt đầu không được lớn hơn ngày kết thúc")
        : error);
    }
  }

  async products(req: Request, res: Response, next: NextFunction) {
    try {
      const query = productReportQuerySchema.parse(req.query);
      return res.status(200).json({ success: true, message: "Lấy báo cáo thành công", data: await service.getProducts(query) });
    } catch (error) {
      return next(error instanceof ZodError
        ? validationError("REP_DATE_RANGE_INVALID", "Ngày bắt đầu không được lớn hơn ngày kết thúc")
        : error);
    }
  }

  async customers(req: Request, res: Response, next: NextFunction) {
    try {
      const query = reportDateQuerySchema.parse(req.query);
      return res.status(200).json({ success: true, message: "Lấy báo cáo thành công", data: await service.getCustomers(query) });
    } catch (error) {
      return next(error instanceof ZodError
        ? validationError("REP_DATE_RANGE_INVALID", "Ngày bắt đầu không được lớn hơn ngày kết thúc")
        : error);
    }
  }

  async dashboard(req: Request, res: Response, next: NextFunction) {
    try {
      return res.status(200).json({ success: true, message: "Lấy dashboard thành công", data: await service.getDashboard() });
    } catch (error) {
      return next(error);
    }
  }

  async comparison(req: Request, res: Response, next: NextFunction) {
    try {
      const query = comparisonQuerySchema.parse(req.query);
      const data = await service.getComparison(String(req.params.reportType), query);
      return res.status(200).json({ success: true, message: "Lấy báo cáo so sánh thành công", data });
    } catch (error) {
      return next(error instanceof ZodError
        ? validationError("REP_DATE_RANGE_INVALID", "Ngày bắt đầu không được lớn hơn ngày kết thúc")
        : error);
    }
  }

  async exportReport(req: Request, res: Response, next: NextFunction) {
    try {
      const query = reportExportQuerySchema.parse(req.query);
      const reportType = String(req.params.reportType);
      let data: unknown;
      if (reportType === "revenue") data = await service.getRevenue(query);
      else if (reportType === "sales") data = await service.getSales(salesReportQuerySchema.parse(query));
      else if (reportType === "purchases") data = await service.getPurchases(purchasesReportQuerySchema.parse(query));
      else if (reportType === "products") data = await service.getProducts(productReportQuerySchema.parse(query));
      else if (reportType === "customers") data = await service.getCustomers(query);
      else if (reportType === "dashboard") data = await service.getDashboard();
      else throw validationError("REP_REPORT_TYPE_INVALID", "Loại báo cáo không hợp lệ");

      if (query.format === "XLSX") {
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([data as object]), reportType);
        const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        res.setHeader("Content-Disposition", `attachment; filename="bao-cao-${reportType}.xlsx"`);
        return res.status(200).send(buffer);
      }

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="bao-cao-${reportType}.pdf"`);
      const doc = new PDFDocument();
      doc.pipe(res);
      doc.fontSize(16).text(`Bao cao ${reportType}`, { align: "center" });
      doc.moveDown();
      doc.fontSize(10).text(JSON.stringify(data, null, 2), { lineGap: 2 });
      doc.end();
    } catch (error) {
      return next(error instanceof ZodError
        ? validationError("COMMON_VALIDATION_FAILED", "Thiếu hoặc sai dữ liệu export")
        : error);
    }
  }
}
