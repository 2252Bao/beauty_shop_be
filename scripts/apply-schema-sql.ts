/**
 * Dựng bảng từ prisma/schema.sql bằng Prisma Client — thay cho `npx prisma db push` trên máy mà
 * Windows Application Control chặn schema-engine của Prisma. Database chưa có thì tạo; đã có bảng thì dừng.
 *   npm run db:apply-sql
 * Sinh lại schema.sql khi đổi schema.prisma (cần Docker hoặc máy chạy được schema-engine):
 *   npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script > prisma/schema.sql
 */
import "dotenv/config";
import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";

async function ensureDatabase(url: string) {
  const u = new URL(url);
  const dbName = decodeURIComponent(u.pathname.slice(1));
  u.pathname = "/postgres";
  const admin = new PrismaClient({ datasources: { db: { url: u.toString() } } });
  try {
    const rows = await admin.$queryRaw<{ n: number }[]>`SELECT 1 AS n FROM pg_database WHERE datname = ${dbName}`;
    if (rows.length === 0) {
      if (!/^[A-Za-z0-9_]+$/.test(dbName)) throw new Error(`Tên database không hợp lệ: ${dbName}`);
      await admin.$executeRawUnsafe(`CREATE DATABASE "${dbName}"`);
      console.log(`Đã tạo database ${dbName}`);
    }
  } finally {
    await admin.$disconnect();
  }
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Thiếu DATABASE_URL trong .env");
  await ensureDatabase(url);
  const prisma = new PrismaClient();
  try {
    const existing = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT COUNT(*)::bigint AS n FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'USERS'`;
    if (Number(existing[0].n) > 0) {
      console.log("Bảng đã tồn tại, bỏ qua. (Muốn dựng lại thì xóa database rồi chạy lại.)");
      return;
    }
    const sql = fs.readFileSync(path.join(__dirname, "../prisma/schema.sql"), "utf-8");
    const statements = sql.split(/;\s*(?:\r?\n|$)/).map((s) => s.replace(/^\s*--.*$/gm, "").trim()).filter(Boolean);
    await prisma.$transaction(statements.map((s) => prisma.$executeRawUnsafe(s)));
    console.log(`Đã dựng ${statements.length} câu lệnh schema.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
