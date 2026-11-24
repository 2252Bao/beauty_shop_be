require("dotenv/config");

const { Prisma, PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();
const commonPassword = process.env.SEED_COMMON_PASSWORD;

if (!commonPassword) {
  console.error("Missing SEED_COMMON_PASSWORD. Set it before running the seed.");
  process.exit(1);
}

const tiers = [
  { tierCode: "BRONZE", tierName: "Hạng Đồng", minSpend: 0, discountRate: 0, returnWindowDays: 3 },
  { tierCode: "SILVER", tierName: "Hạng Bạc", minSpend: 2000000, discountRate: 0.05, returnWindowDays: 7 },
  { tierCode: "GOLD", tierName: "Hạng Vàng", minSpend: 5000000, discountRate: 0.1, returnWindowDays: 15 },
  { tierCode: "DIAMOND", tierName: "Hạng Kim Cương", minSpend: 15000000, discountRate: 0.15, returnWindowDays: 30 },
];

const roles = [
  { roleCode: "ADMIN", roleName: "Quản trị viên hệ thống", description: "Toàn quyền cấu hình hệ thống", isSystem: true },
  { roleCode: "STORE_MANAGER", roleName: "Cửa hàng trưởng", description: "Quản lý doanh thu, nhân sự, kiểm kê", isSystem: true },
  { roleCode: "INVENTORY_STAFF", roleName: "Nhân viên kho", description: "Quản lý lô hàng, nhập kho, hủy hàng", isSystem: true },
  { roleCode: "CASHIER", roleName: "Nhân viên thu ngân", description: "Lập hóa đơn bán lẻ, xử lý đổi trả hàng", isSystem: true },
  { roleCode: "LEAD_CASHIER", roleName: "Thu ngân trưởng", description: "Duyệt các trường hợp đổi trả cần phê duyệt", isSystem: true },
];

const permissions = [
  { permissionCode: "USER_VIEW", permissionName: "Xem danh sách tài khoản", module: "USERS" },
  { permissionCode: "USER_CREATE", permissionName: "Tạo tài khoản nhân viên", module: "USERS" },
  { permissionCode: "RBAC_UPDATE", permissionName: "Cấu hình phân quyền động", module: "RBAC" },
  { permissionCode: "POS_CREATE_ORDER", permissionName: "Tạo hóa đơn bán hàng", module: "POS" },
  { permissionCode: "POS_PROCESS_RETURN", permissionName: "Xử lý đổi trả hàng", module: "POS" },
  { permissionCode: "POS_CLOSE_SHIFT", permissionName: "Kết toán đóng ca thu ngân", module: "POS" },
  { permissionCode: "INVENTORY_VIEW", permissionName: "Xem tồn kho theo lô date", module: "INVENTORY" },
  { permissionCode: "INVENTORY_CHECK", permissionName: "Tạo phiếu kiểm kê kho", module: "INVENTORY" },
  { permissionCode: "INVENTORY_IMPORT", permissionName: "Nhập hàng từ nhà cung cấp", module: "INVENTORY" },
  { permissionCode: "INVENTORY_DISPOSAL", permissionName: "Yêu cầu xuất hủy hàng hỏng/hết hạn", module: "INVENTORY" },
  { permissionCode: "CUSTOMER_VIEW", permissionName: "Xem thông tin khách hàng", module: "CUSTOMER" },
  { permissionCode: "CUSTOMER_MANAGE", permissionName: "Tạo mới và cập nhật khách hàng", module: "CUSTOMER" },
  { permissionCode: "PROMOTION_MANAGE", permissionName: "Thiết lập chương trình khuyến mãi", module: "PROMOTION" },
];

const rolePermissionCodes = {
  STORE_MANAGER: [
    "USER_VIEW", "POS_CREATE_ORDER", "POS_PROCESS_RETURN", "POS_CLOSE_SHIFT",
    "INVENTORY_VIEW", "INVENTORY_CHECK", "INVENTORY_IMPORT", "INVENTORY_DISPOSAL",
    "CUSTOMER_VIEW", "CUSTOMER_MANAGE", "PROMOTION_MANAGE",
  ],
  INVENTORY_STAFF: ["INVENTORY_VIEW", "INVENTORY_CHECK", "INVENTORY_IMPORT", "INVENTORY_DISPOSAL"],
  CASHIER: ["POS_CREATE_ORDER", "POS_PROCESS_RETURN", "POS_CLOSE_SHIFT", "CUSTOMER_VIEW", "CUSTOMER_MANAGE"],
  LEAD_CASHIER: ["POS_PROCESS_RETURN", "POS_CLOSE_SHIFT"],
};

const users = [
  {
    employeeCode: "NV0001",
    username: "admin",
    fullName: "Quản Trị Viên",
    email: "admin@beautyshop.example",
    phoneNumber: "0900000101",
    roleCode: "ADMIN",
    mustChangePassword: false,
  },
  {
    employeeCode: "NV0005",
    username: "leadcashier01",
    fullName: "Thu Ngân Trưởng",
    email: "leadcashier@example.com",
    phoneNumber: "0900000105",
    roleCode: "LEAD_CASHIER",
    mustChangePassword: true,
  },
  {
    employeeCode: "NV0002",
    username: "manager01",
    fullName: "Trần Cửa Hàng Trưởng",
    email: "manager@example.com",
    phoneNumber: "0900000102",
    roleCode: "STORE_MANAGER",
    mustChangePassword: true,
  },
  {
    employeeCode: "NV0003",
    username: "inventory01",
    fullName: "Lê Thủ Kho",
    email: "inventory@example.com",
    phoneNumber: "0900000103",
    roleCode: "INVENTORY_STAFF",
    mustChangePassword: true,
  },
  {
    employeeCode: "NV0004",
    username: "cashier01",
    fullName: "Nguyễn Thị Thu",
    email: "cashier@example.com",
    phoneNumber: "0900000104",
    roleCode: "CASHIER",
    mustChangePassword: false,
  },
];

async function seed() {
  const passwordHash = await bcrypt.hash(commonPassword, 10);

  await prisma.$transaction(async (tx) => {
    for (const tier of tiers) {
      await tx.customerTier.upsert({
        where: { tierCode: tier.tierCode },
        update: {
          tierName: tier.tierName,
          minSpend: tier.minSpend,
          discountRate: tier.discountRate,
          returnWindowDays: tier.returnWindowDays,
        },
        create: tier,
      });
    }

    for (const role of roles) {
      await tx.role.upsert({
        where: { roleCode: role.roleCode },
        update: { roleName: role.roleName, description: role.description, isSystem: role.isSystem },
        create: role,
      });
    }

    for (const permission of permissions) {
      await tx.permission.upsert({
        where: { permissionCode: permission.permissionCode },
        update: { permissionName: permission.permissionName, module: permission.module },
        create: permission,
      });
    }

    const dbRoles = await tx.role.findMany({ where: { roleCode: { in: roles.map(({ roleCode }) => roleCode) } } });
    const dbPermissions = await tx.permission.findMany();
    const roleByCode = new Map(dbRoles.map((role) => [role.roleCode, role]));
    const permissionByCode = new Map(dbPermissions.map((permission) => [permission.permissionCode, permission]));

    for (const role of dbRoles) {
      const permissionCodes = role.roleCode === "ADMIN"
        ? dbPermissions.map(({ permissionCode }) => permissionCode)
        : rolePermissionCodes[role.roleCode] ?? [];
      const rolePermissions = permissionCodes
        .map((permissionCode) => permissionByCode.get(permissionCode))
        .filter(Boolean)
        .map((permission) => ({ roleId: role.id, permissionId: permission.id }));
      if (rolePermissions.length) {
        await tx.rolePermission.createMany({ data: rolePermissions, skipDuplicates: true });
      }
    }

    for (const userData of users) {
      const role = roleByCode.get(userData.roleCode);
      if (!role) throw new Error(`Seed role missing: ${userData.roleCode}`);

      const { roleCode, ...data } = userData;
      const user = await tx.user.upsert({
        where: { username: data.username },
        update: {
          employeeCode: data.employeeCode,
          fullName: data.fullName,
          email: data.email,
          phoneNumber: data.phoneNumber,
          passwordHash,
          status: "ACTIVE",
          failedLoginCount: 0,
          lockedUntil: null,
          mustChangePassword: data.mustChangePassword,
        },
        create: {
          ...data,
          passwordHash,
          status: "ACTIVE",
          failedLoginCount: 0,
          lockedUntil: null,
        },
      });
      await tx.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId: role.id } },
        update: {},
        create: { userId: user.id, roleId: role.id },
      });
    }

    const bronze = await tx.customerTier.findUniqueOrThrow({ where: { tierCode: "BRONZE" } });
    const silver = await tx.customerTier.findUniqueOrThrow({ where: { tierCode: "SILVER" } });
    const customers = [
      {
        customerCode: "KH0001",
        phoneNumber: "0912345678",
        fullName: "Nguyễn Văn An",
        email: "an.nguyen@gmail.com",
        gender: "MALE",
        dateOfBirth: new Date("1998-05-20"),
        skinType: "OILY",
        address: "Quận 1, TP. Hồ Chí Minh",
        tierId: bronze.id,
        rewardPoints: 0,
        totalSpent: 0,
        status: "ACTIVE",
      },
      {
        customerCode: "KH0002",
        phoneNumber: "0988776655",
        fullName: "Trần Thị Mai",
        email: "mai.tran@gmail.com",
        gender: "FEMALE",
        dateOfBirth: new Date("2001-11-12"),
        skinType: "DRY",
        address: "TP. Thủ Đức, TP. Hồ Chí Minh",
        tierId: silver.id,
        rewardPoints: 120,
        totalSpent: 2400000,
        status: "ACTIVE",
      },
    ];

    for (const customer of customers) {
      const customerWithCode = await tx.customer.findUnique({
        where: { customerCode: customer.customerCode },
        select: { phoneNumber: true },
      });
      if (customerWithCode && customerWithCode.phoneNumber !== customer.phoneNumber) {
        throw new Error(`Customer code ${customer.customerCode} is already used by another phone number`);
      }

      await tx.customer.upsert({
        where: { phoneNumber: customer.phoneNumber },
        update: customer,
        create: customer,
      });
    }

    const admin = await tx.user.findUniqueOrThrow({ where: { username: "admin" } });
    await tx.systemSetting.upsert({
      where: { settingKey: "LOYALTY_AMOUNT_PER_POINT" },
      update: {
        settingValue: "100",
        description: "Số tiền VND quy đổi thành một điểm thưởng",
        updatedBy: admin.id,
      },
      create: {
        settingKey: "LOYALTY_AMOUNT_PER_POINT",
        settingValue: "100",
        description: "Số tiền VND quy đổi thành một điểm thưởng",
        updatedBy: admin.id,
      },
    });

    const activeDefaultReturnPolicy = await tx.returnPolicy.findFirst({
      where: { isDefault: true, status: "ACTIVE" },
      select: { id: true },
    });
    if (!activeDefaultReturnPolicy) {
      await tx.returnPolicy.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      });
      await tx.returnPolicy.create({
        data: {
          policyName: "Chính sách đổi trả mặc định",
          maxReturnDays: 7,
          isDefault: true,
          status: "ACTIVE",
        },
      });
    }

    const defaultReturnPolicy = await tx.returnPolicy.findFirstOrThrow({
      where: { isDefault: true, status: "ACTIVE" },
    });
    await tx.returnPolicy.update({
      where: { id: defaultReturnPolicy.id },
      data: { refundOtpThreshold: 500000 },
    });
    const returnPolicyRules = [
      {
        caseCode: "MANUFACTURER_DEFECT",
        caseName: "Lỗi từ nhà sản xuất",
        returnWindowDays: 7,
        useTierWindow: false,
        requireSealed: false,
        approverRole: null,
        refundMethod: "EXCHANGE_OR_REFUND",
      },
      {
        caseCode: "SKIN_ALLERGY",
        caseName: "Kích ứng da",
        returnWindowDays: 7,
        useTierWindow: false,
        requireSealed: false,
        approverRole: null,
        refundMethod: "EXCHANGE_OR_REFUND",
      },
      {
        caseCode: "CHANGE_OF_MIND",
        caseName: "Khách hàng đổi ý",
        returnWindowDays: null,
        useTierWindow: true,
        requireSealed: true,
        approverRole: "LEAD_CASHIER",
        refundMethod: "EXCHANGE_OR_REFUND",
      },
      {
        caseCode: "NEAR_EXPIRY_SALE",
        caseName: "Hàng sale cận date",
        returnWindowDays: 0,
        useTierWindow: false,
        requireSealed: false,
        approverRole: null,
        refundMethod: "NONE",
      },
    ];
    for (const rule of returnPolicyRules) {
      await tx.returnPolicyRule.upsert({
        where: {
          policyId_caseCode: { policyId: defaultReturnPolicy.id, caseCode: rule.caseCode },
        },
        update: rule,
        create: { policyId: defaultReturnPolicy.id, ...rule },
      });
    }
  }, { maxWait: 10000, timeout: 60000 });

  console.log("Seed completed: tiers, roles, permissions, five test accounts, two customers, loyalty config, and default return policy.");
}

seed()
  .catch((error) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      console.error("Seed stopped because a unique value conflicts with existing data; transaction changes were rolled back.");
    } else if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2028") {
      console.error("Seed transaction timed out; transaction changes were rolled back. Retry the seed.");
    } else {
      console.error("Seed failed:", error);
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
