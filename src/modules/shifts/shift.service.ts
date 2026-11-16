import { Prisma } from "@prisma/client";
import { randomUUID } from "crypto";
import prisma from "../../config/prisma";

function shiftResponse(shift: {
  id: number;
  cashierId: number;
  openedAt: Date;
  openingCash: Prisma.Decimal;
  status: string;
}) {
  return {
    shiftId: shift.id,
    cashierId: shift.cashierId,
    openedAt: shift.openedAt,
    openingCash: shift.openingCash.toNumber(),
    status: shift.status,
  };
}

function createShiftError(statusCode: number, errorCode: string, message: string) {
  return Object.assign(new Error(message), { statusCode, errorCode });
}

export class ShiftService {
  async getCurrentShift(cashierId: number) {
    const shift = await prisma.cashierShift.findFirst({
      where: { cashierId, status: "OPEN" },
      orderBy: { openedAt: "desc" },
      select: { id: true, cashierId: true, openedAt: true, openingCash: true, status: true },
    });

    return {
      hasOpenShift: shift !== null,
      shift: shift ? shiftResponse(shift) : null,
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
          select: { id: true, cashierId: true, openedAt: true, openingCash: true, status: true },
        });
        return shiftResponse(shift);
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
}
