/**
 * Xuất dữ liệu mẫu của mock FE (SE100-FE/client/src/mocks) ra prisma/seed-data.json.
 * Chạy lại khi seed mock FE thay đổi:  npx tsx scripts/export-fe-seed.ts [đường-dẫn-tới-SE100-FE/client]
 */
import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";

async function main() {
  const feRoot = path.resolve(process.argv[2] ?? path.join(__dirname, "../../SE100-FE/client"));
  const dbModule = path.join(feRoot, "src/mocks/db.ts");
  const usersModule = path.join(feRoot, "src/mocks/seed/users.ts");
  const { buildSeed } = await import(pathToFileURL(dbModule).href);
  const { SEED_PASSWORD } = await import(pathToFileURL(usersModule).href);
  const now = new Date();
  const tables = buildSeed(now);
  const out = path.join(__dirname, "../prisma/seed-data.json");
  fs.writeFileSync(out, JSON.stringify({ generatedAt: now.toISOString(), seedPassword: SEED_PASSWORD, tables }, null, 1));
  const counts = Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, Array.isArray(v) ? v.length : Object.keys(v as object).length]));
  console.log("Đã ghi", out, counts);
}
main().catch((e) => { console.error(e); process.exit(1); });
