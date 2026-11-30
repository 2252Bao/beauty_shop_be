import prisma from "../../config/prisma";
import { writeAudit, type AuditContext } from "../../utils/audit";

function serviceError(statusCode: number, errorCode: string, message: string) {
  return Object.assign(new Error(message), { statusCode, errorCode });
}

export class CustomerService {
  async getCustomers(query: { keyword?: string; tierId?: number; page?: number; pageSize?: number }) {
    const page = Number(query.page) || 1;
    const pageSize = Number(query.pageSize) || 20;
    const skip = (page - 1) * pageSize;

    const where: any = {};
    if (query.tierId) where.tierId = Number(query.tierId);
    if (query.keyword) {
      where.OR = [
        { customerCode: { contains: query.keyword, mode: "insensitive" } },
        { fullName: { contains: query.keyword, mode: "insensitive" } },
        { phoneNumber: { contains: query.keyword } },
      ];
    }

    const [items, totalItems] = await Promise.all([
      prisma.customer.findMany({
        where,
        skip,
        take: pageSize,
        include: {
          tier: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.customer.count({ where }),
    ]);

    return { items, page, pageSize, totalItems };
  }

  async createCustomer(data: {
    fullName: string;
    phoneNumber: string;
    email?: string | null;
    dateOfBirth?: string | null;
    gender?: "MALE" | "FEMALE" | "OTHER" | null;
    address?: string | null;
    skinType?: string | null;
  }) {
    // 1. Kiểm tra trùng SĐT (phoneNumber là unique)
    const existed = await prisma.customer.findUnique({
      where: { phoneNumber: data.phoneNumber },
    });
    if (existed) {
      const err: any = new Error("Số điện thoại đã tồn tại");
      err.statusCode = 409;
      err.errorCode = "CUS_PHONE_DUPLICATED";
      throw err;
    }
    if (data.email) {
      const existedEmail = await prisma.customer.findFirst({
        where: { email: data.email },
        select: { id: true },
      });
      if (existedEmail) {
        throw serviceError(409, "CUS_EMAIL_DUPLICATED", "Email đã tồn tại");
      }
    }

    // 2. Lấy hạng mặc định BRONZE
    let defaultTier = await prisma.customerTier.findFirst({
      where: { tierCode: "BRONZE" },
    });
    if (!defaultTier) {
      defaultTier = await prisma.customerTier.findFirst({
        orderBy: { minSpend: "asc" },
      });
    }

    if (!defaultTier) {
      const err: any = new Error("Chưa có cấu hình hạng thẻ khách hàng (CustomerTier) trong hệ thống");
      err.statusCode = 500;
      err.errorCode = "TIER_NOT_CONFIGURED";
      throw err;
    }

    // 3. Tự sinh mã khách hàng KH0001, KH0002...
    const count = await prisma.customer.count();
    const customerCode = `KH${String(count + 1).padStart(4, "0")}`;

    return prisma.customer.create({
      data: {
        customerCode,
        fullName: data.fullName,
        phoneNumber: data.phoneNumber,
        email: data.email ?? null,
        dateOfBirth: data.dateOfBirth ? new Date(`${data.dateOfBirth}T00:00:00.000Z`) : null,
        gender: data.gender ?? null,
        address: data.address ?? null,
        skinType: data.skinType ?? null,
        tierId: defaultTier.id,
        rewardPoints: 0,
        totalSpent: 0,
        status: "ACTIVE",
      },
      include: {
        tier: true,
      },
    });
  }

  async getCustomerByCode(customerCode: string) {
    const customer = await prisma.customer.findUnique({
      where: { customerCode },
      include: {
        tier: true,
        pointHistories: {
          take: 10,
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!customer) {
      const err: any = new Error("Không tìm thấy khách hàng");
      err.statusCode = 404;
      err.errorCode = "CUS_NOT_FOUND";
      throw err;
    }

    return customer;
  }

  async updateCustomer(
    customerCode: string,
    data: {
      fullName?: string;
      phoneNumber?: string;
      email?: string | null;
      dateOfBirth?: string | null;
      gender?: "MALE" | "FEMALE" | "OTHER" | null;
      address?: string | null;
      skinType?: string | null;
    },
    ctx: AuditContext,
  ) {
    const before = await prisma.customer.findUnique({
      where: { customerCode },
      include: { tier: true },
    });
    if (!before) throw serviceError(404, "CUS_NOT_FOUND", "Không tìm thấy khách hàng");

    if (data.phoneNumber) {
      const duplicated = await prisma.customer.findFirst({
        where: { phoneNumber: data.phoneNumber, id: { not: before.id } },
        select: { id: true },
      });
      if (duplicated) throw serviceError(409, "CUS_PHONE_DUPLICATED", "Số điện thoại đã tồn tại");
    }

    if (data.email) {
      const duplicated = await prisma.customer.findFirst({
        where: { email: data.email, id: { not: before.id } },
        select: { id: true },
      });
      if (duplicated) throw serviceError(409, "CUS_EMAIL_DUPLICATED", "Email đã tồn tại");
    }

    const updated = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.update({
        where: { id: before.id },
        data: {
          ...(data.fullName !== undefined ? { fullName: data.fullName } : {}),
          ...(data.phoneNumber !== undefined ? { phoneNumber: data.phoneNumber } : {}),
          ...(data.email !== undefined ? { email: data.email } : {}),
          ...(data.dateOfBirth !== undefined
            ? { dateOfBirth: data.dateOfBirth ? new Date(`${data.dateOfBirth}T00:00:00.000Z`) : null }
            : {}),
          ...(data.gender !== undefined ? { gender: data.gender } : {}),
          ...(data.address !== undefined ? { address: data.address } : {}),
          ...(data.skinType !== undefined ? { skinType: data.skinType } : {}),
        },
        include: { tier: true },
      });
      await writeAudit(tx, ctx, {
        action: "UPDATE_CUSTOMER",
        module: "CUSTOMER",
        entityType: "Customer",
        entityId: customer.id,
        details: { before, after: customer },
      });
      return customer;
    });

    return updated;
  }

  async setCustomerStatus(
    customerCode: string,
    status: "ACTIVE" | "INACTIVE",
    forceLock: boolean,
    ctx: AuditContext,
  ) {
    const before = await prisma.customer.findUnique({
      where: { customerCode },
      include: { tier: true },
    });
    if (!before) throw serviceError(404, "CUS_NOT_FOUND", "Không tìm thấy khách hàng");

    if (status === "INACTIVE" && !forceLock) {
      const pendingCount = await prisma.order.count({
        where: {
          customerId: before.id,
          status: { in: ["DRAFT", "WAITING_FOR_PAYMENT"] },
        },
      });
      if (pendingCount > 0) {
        throw serviceError(
          409,
          "CUS_HAS_PENDING_ORDERS",
          "Khách hàng còn đơn chưa xử lý xong, cần xác nhận để tiếp tục khóa",
        );
      }
    }

    return prisma.$transaction(async (tx) => {
      const customer = await tx.customer.update({
        where: { id: before.id },
        data: { status },
        include: { tier: true },
      });
      await writeAudit(tx, ctx, {
        action: status === "ACTIVE" ? "UNLOCK_CUSTOMER" : "LOCK_CUSTOMER",
        module: "CUSTOMER",
        entityType: "Customer",
        entityId: customer.id,
        details: { forceLock: status === "INACTIVE" ? forceLock : undefined, beforeStatus: before.status, afterStatus: status },
      });
      return { customerCode: customer.customerCode, status: customer.status };
    });
  }
}