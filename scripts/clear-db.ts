import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "../app/generated/prisma/client";
import * as dotenv from "dotenv";
dotenv.config();

async function main() {
  const url = process.env.DATABASE_URL ?? "file:prisma/dev.db";
  const authToken = process.env.TURSO_AUTH_TOKEN;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const prisma = new PrismaClient({ adapter: new PrismaLibSql({ url, ...(authToken ? { authToken } : {}) }) } as any);

  await prisma.pipelineOrder.deleteMany();
  await prisma.sale.deleteMany();
  await prisma.expense.deleteMany();
  await prisma.diamondPrice.deleteMany();
  await prisma.stockItem.deleteMany();
  await prisma.appraisal.deleteMany();
  await prisma.investment.deleteMany();
  await prisma.subscription.deleteMany();
  await prisma.supplier.deleteMany();

  console.log("✅ Database cleared");
  await prisma.$disconnect();
}

main().catch(console.error);
