import prisma from "../../config/prisma";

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
    gender?: string | null;
    address?: string | null;
    skinType?: string | null;
    note?: string | null;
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
        email: data.email,
        dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : null,
        gender: data.gender,
        address: data.address,
        skinType: data.skinType,
        note: data.note,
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
}