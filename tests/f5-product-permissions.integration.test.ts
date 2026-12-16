import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { PrismaClient } from "@prisma/client";

const api = process.env.CONCURRENCY_TEST_API;
const database = process.env.DATABASE_URL;
const password = process.env.SEED_COMMON_PASSWORD;
if (!api || !database || !password || !new URL(database).pathname.startsWith("/beauty_concurrency_test_")) {
  throw new Error("Run only against an isolated beauty_concurrency_test_* database with CONCURRENCY_TEST_API and SEED_COMMON_PASSWORD");
}
const prisma = new PrismaClient();
after(async () => { await prisma.$disconnect(); });

test("API responses are not cached and only managers and admins can deactivate products", async () => {
  const [category, brand] = await Promise.all([prisma.category.findFirstOrThrow(), prisma.brand.findFirstOrThrow()]);
  const suffix = randomUUID();
  const managerProduct = await prisma.product.create({
    data: { sku: `F5-M-${suffix}`, productName: "Permission test", categoryId: category.id, brandId: brand.id, retailPrice: 1000 },
  });
  const adminProduct = await prisma.product.create({
    data: { sku: `F5-A-${suffix}`, productName: "Permission test", categoryId: category.id, brandId: brand.id, retailPrice: 1000 },
  });
  const anonymous = await fetch(`${api}/api/v1/products`);
  assert.equal(anonymous.status, 401);
  assert.equal(anonymous.headers.get("cache-control"), "no-store");

  for (const [username, expected] of [["inventory01", 403], ["cashier01", 403], ["manager01", 200], ["admin", 200]] as const) {
    const login = await fetch(`${api}/api/v1/auth/login`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    assert.equal(login.status, 200);
    const credentials = await login.json() as { data: { accessToken: string } };
    const sku = username === "admin" ? adminProduct.sku : managerProduct.sku;
    const authorization = `Bearer ${credentials.data.accessToken}`;
    const lookup = await fetch(`${api}/api/v1/products/${sku}`, { headers: { authorization } });
    assert.equal(lookup.status, 200, "API must point at the isolated test database");
    const result = await fetch(`${api}/api/v1/products/${sku}/deactivate`, {
      method: "PATCH",
      headers: { authorization, "content-type": "application/json" },
      body: "{}",
    });
    assert.equal(result.status, expected, username);
    assert.equal(result.headers.get("cache-control"), "no-store");
  }
  const products = await prisma.product.findMany({ where: { id: { in: [managerProduct.id, adminProduct.id] } } });
  assert.ok(products.every((product) => product.status === "DISCONTINUED"));
});
