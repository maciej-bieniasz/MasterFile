import { prisma } from "@/lib/prisma";
import UstawieniaClient from "./UstawieniaClient";

export default async function UstawieniaPage() {
  const users = await prisma.user.findMany({
    select: { id: true, name: true, email: true, role: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  const subscriptions = await prisma.subscription.findMany({ orderBy: { createdAt: "desc" } });
  const suppliers = await prisma.supplier.findMany({ orderBy: { createdAt: "desc" } });

  return <UstawieniaClient users={users} subscriptions={subscriptions} suppliers={suppliers} />;
}
