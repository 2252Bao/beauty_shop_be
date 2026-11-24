import { Prisma } from "@prisma/client";
import { randomUUID } from "crypto";
import prisma from "../../config/prisma";
import type { ShiftListQuery } from "./shift.schema";

type DbClient = typeof prisma | Prisma.TransactionClient;

function createShiftError(statusCode: number, errorCode: string, message: string) {
  return Object.assign(new Error(message), { statusCode, errorCode });
}

function money(value: Prisma.Decimal.Value) {
  return new Prisma.Decimal(value).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

async function getShiftTotals(db: DbClient, shiftId: number) {
  const shift = await db.cashierShift.findUnique({
    where: { id: shiftId },
    include: {
      orders: {
        where: { status: "COMPLETED" },
        select: { totalAmount: true, exchangeCreditAmount: true, paymentMethod: true },
      },
      cashMovements: { select: { type: true, returnId: true, amount: true } },
    },
  });
  if (!shift) throw createShiftError(404, "POS_SHIFT_NOT_FOUND", "Không tìm thấy ca làm việc");

  const cashSales = shift.orders
    .filter((order) => order.paymentMethod === "CASH")
    .reduce((sum, order) => sum.plus(
      order.totalAmount.greaterThan(order.exchangeCreditAmount)
        ? order.totalAmount.minus(order.exchangeCreditAmount)
        : money(0),
    ), money(0));
  const bankTransferSales = shift.orders
    .filter((order) => order.paymentMethod === "BANK_TRANSFER")
    .reduce((sum, order) => sum.plus(
      order.totalAmount.greaterThan(order.exchangeCreditAmount)
        ? order.totalAmount.minus(order.exchangeCreditAmount)
        : money(0),
    ), money(0));
  const cardSales = shift.orders
    .filter((order) => order.paymentMethod === "CARD")
    .reduce((sum, order) => sum.plus(
      order.totalAmount.greaterThan(order.exchangeCreditAmount)
        ? order.totalAmount.minus(order.exchangeCreditAmount)
        : money(0),
    ), money(0));
  const cashIn = shift.cashMovements
    .filter((movement) => movement.type === "CASH_IN")
    .reduce((sum, movement) => sum.plus(movement.amount), money(0));
  const cashOut = shift.cashMovements
    .filter((movement) => movement.type === "CASH_OUT" && movement.returnId === null)
    .reduce((sum, movement) => sum.plus(movement.amount), money(0));
  const cashRefunds = shift.cashMovements
    .filter((movement) => movement.type === "CASH_OUT" && movement.returnId !== null)
    .reduce((sum, movement) => sum.plus(movement.amount), money(0));
  const expectedCash = money(shift.openingCash.plus(cashSales).plus(cashIn).minus(cashOut).minus(cashRefunds));

  return {
    shift,
    totals: {
      openingCash: shift.openingCash.toNumber(),
      cashSales: money(cashSales).toNumber(),
      bankTransferSales: money(bankTransferSales).toNumber(),
      cardSales: money(cardSales).toNumber(),
      cashRefunds: money(cashRefunds).toNumber(),
      cashIn: money(cashIn).toNumber(),
      cashOut: money(cashOut).toNumber(),
      expectedCash: expectedCash.toNumber(),
      actualCash: shift.actualCash?.toNumber() ?? null,
      differenceAmount: shift.differenceAmount?.toNumber() ?? null,
      totalOrders: shift.orders.length,
    },
  };
}

export class ShiftService {
  async getCurrentShift(cashierId: number) {
    const shift = await prisma.cashierShift.findFirst({
      where: { cashierId, status: "OPEN" },
      orderBy: { openedAt: "desc" },
      select: { id: true, cashierId: true, shiftCode: true, openedAt: true, openingCash: true, status: true },
    });

    return {
      hasOpenShift: shift !== null,
      shift: shift
        ? {
          shiftId: shift.id,
          shiftCode: shift.shiftCode,
          cashierId: shift.cashierId,
          openedAt: shift.openedAt,
          openingCash: shift.openingCash.toNumber(),
          status: shift.status,
        }
        : null,
    };
  }

  async openShift(cashierId: number, openingCash: number) {
    try {
      return await prisma.$transaction(async (tx) => {
        const existing = await tx.cashierShift.findFirst({
          where: { cashierId, status: "OPEN" },
          select: { id: true },
        });
        if (existing) {
          throw createShiftError(
            409,
            "POS_SHIFT_ALREADY_OPEN",
            "Thu ngân đang có một ca làm việc chưa chốt",
          );
        }

        const now = new Date();
        const shift = await tx.cashierShift.create({
          data: {
            shiftCode: `S-${randomUUID().replace(/-/g, "").slice(0, 28)}`,
            cashierId,
            openedAt: now,
            openingCash: new Prisma.Decimal(openingCash),
            status: "OPEN",
          },
          select: { id: true, cashierId: true, shiftCode: true, openedAt: true, openingCash: true, status: true },
        });
        return {
          shiftId: shift.id,
          shiftCode: shift.shiftCode,
          cashierId: shift.cashierId,
          openedAt: shift.openedAt,
          openingCash: shift.openingCash.toNumber(),
          status: shift.status,
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError
        && (error.code === "P2034" || error.code === "P2002")
      ) {
        throw createShiftError(
          409,
          "POS_SHIFT_ALREADY_OPEN",
          "Thu ngân đang có một ca làm việc chưa chốt",
        );
      }
      throw error;
    }
  }

  async addCashMovement(
    shiftId: number,
    cashierId: number,
    input: { type: "CASH_IN" | "CASH_OUT"; amount: number; reason: string },
  ) {
    return prisma.$transaction(async (tx) => {
      const shift = await tx.cashierShift.findFirst({
        where: { id: shiftId, cashierId, status: "OPEN", closedAt: null },
        select: { id: true },
      });
      if (!shift) throw createShiftError(409, "POS_SHIFT_NOT_OPEN", "Ca làm việc không tồn tại hoặc đã chốt");
      const { totals } = await getShiftTotals(tx, shiftId);
      if (input.type === "CASH_OUT" && input.amount > totals.expectedCash) {
        throw createShiftError(422, "POS_SHIFT_CASH_NOT_ENOUGH", "Tiền mặt trong ca không đủ để hoàn");
      }

      const movement = await tx.cashMovement.create({
        data: {
          shiftId,
          createdBy: cashierId,
          type: input.type,
          amount: new Prisma.Decimal(input.amount),
          reason: input.reason,
        },
      });
      return {
        movementId: Number(movement.id),
        shiftId: movement.shiftId,
        type: movement.type,
        amount: movement.amount.toNumber(),
        reason: movement.reason,
        expectedCash: money(
          new Prisma.Decimal(totals.expectedCash)
            .plus(input.type === "CASH_IN" ? input.amount : -input.amount),
        ).toNumber(),
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async getSummary(shiftId: number, userId: number, canManage: boolean) {
    const where = canManage ? { id: shiftId } : { id: shiftId, cashierId: userId };
    const shift = await prisma.cashierShift.findFirst({ where, select: { id: true } });
    if (!shift) throw createShiftError(404, "POS_SHIFT_NOT_FOUND", "Không tìm thấy ca làm việc");
    const { shift: record, totals } = await getShiftTotals(prisma, shiftId);
    return {
      shiftId: record.id,
      shiftCode: record.shiftCode,
      cashierId: record.cashierId,
      openedAt: record.openedAt,
      closedAt: record.closedAt,
      status: record.status,
      ...totals,
    };
  }

  async closeShift(
    shiftId: number,
    cashierId: number,
    input: { actualCash: number; note?: string },
  ) {
    return prisma.$transaction(async (tx) => {
      const shift = await tx.cashierShift.findFirst({
        where: { id: shiftId, cashierId, status: "OPEN", closedAt: null },
        select: { id: true },
      });
      if (!shift) throw createShiftError(409, "POS_SHIFT_NOT_OPEN", "Ca làm việc không tồn tại hoặc đã chốt");
      const [pendingOrders, pendingReturns] = await Promise.all([
        tx.order.count({
          where: { shiftId, status: { in: ["DRAFT", "WAITING_FOR_PAYMENT"] } },
        }),
        tx.returnOrder.count({
          where: { shiftId, status: { in: ["WAITING_APPROVAL", "WAITING_FOR_REFUND"] } },
        }),
      ]);
      if (pendingOrders > 0 || pendingReturns > 0) {
        throw createShiftError(
          409,
          "POS_SHIFT_HAS_PENDING_TRANSACTIONS",
          "Không thể chốt ca khi còn đơn hàng hoặc phiếu đổi trả chưa xử lý",
        );
      }

      const { totals } = await getShiftTotals(tx, shiftId);
      const actualCash = money(input.actualCash);
      const differenceAmount = money(actualCash.minus(totals.expectedCash));
      const updated = await tx.cashierShift.updateMany({
        where: { id: shiftId, status: "OPEN", closedAt: null },
        data: {
          actualCash,
          expectedCash: new Prisma.Decimal(totals.expectedCash),
          differenceAmount,
          note: input.note ?? null,
          closedAt: new Date(),
          closedBy: cashierId,
          status: "CLOSED",
        },
      });
      if (updated.count !== 1) {
        throw createShiftError(409, "POS_SHIFT_NOT_OPEN", "Ca làm việc đã được chốt");
      }
      if (!differenceAmount.isZero() && !input.note?.trim()) {
        throw createShiftError(
          422,
          "POS_DIFFERENCE_NOTE_REQUIRED",
          "Có chênh lệch tiền mặt, bắt buộc nhập giải trình",
        );
      }
      return {
        shiftId,
        status: "CLOSED",
        expectedCash: totals.expectedCash,
        actualCash: actualCash.toNumber(),
        differenceAmount: differenceAmount.toNumber(),
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async list(query: ShiftListQuery) {
    const where: Prisma.CashierShiftWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.fromDate || query.toDate
        ? {
          openedAt: {
            ...(query.fromDate ? { gte: new Date(`${query.fromDate}T00:00:00.000Z`) } : {}),
            ...(query.toDate ? { lte: new Date(`${query.toDate}T23:59:59.999Z`) } : {}),
          },
        }
        : {}),
    };
    const [items, totalItems] = await Promise.all([
      prisma.cashierShift.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { openedAt: "desc" },
        include: { cashier: { select: { employeeCode: true, fullName: true } } },
      }),
      prisma.cashierShift.count({ where }),
    ]);
    return {
      items: items.map((shift) => ({
        shiftId: shift.id,
        shiftCode: shift.shiftCode,
        cashierId: shift.cashierId,
        cashierCode: shift.cashier.employeeCode,
        cashierName: shift.cashier.fullName,
        openedAt: shift.openedAt,
        closedAt: shift.closedAt,
        openingCash: shift.openingCash.toNumber(),
        expectedCash: shift.expectedCash?.toNumber() ?? null,
        actualCash: shift.actualCash?.toNumber() ?? null,
        differenceAmount: shift.differenceAmount?.toNumber() ?? null,
        status: shift.status,
      })),
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
    };
  }

  async getById(shiftId: number) {
    const { shift, totals } = await getShiftTotals(prisma, shiftId);
    const cashier = await prisma.user.findUniqueOrThrow({
      where: { id: shift.cashierId },
      select: { employeeCode: true, fullName: true },
    });
    const cashMovements = await prisma.cashMovement.findMany({
      where: { shiftId },
      orderBy: { createdAt: "asc" },
      include: { user: { select: { employeeCode: true, fullName: true } } },
    });
    return {
      shiftId: shift.id,
      shiftCode: shift.shiftCode,
      cashierId: shift.cashierId,
      cashierCode: cashier.employeeCode,
      cashierName: cashier.fullName,
      openedAt: shift.openedAt,
      closedAt: shift.closedAt,
      status: shift.status,
      ...totals,
      cashMovements: cashMovements.map((movement) => ({
        cashMovementId: Number(movement.id),
        type: movement.type,
        amount: movement.amount.toNumber(),
        reason: movement.reason,
        createdAt: movement.createdAt,
        createdBy: movement.user,
      })),
    };
  }
}
