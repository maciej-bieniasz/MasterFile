import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const expenses = await prisma.expense.findMany({ orderBy: { dataZakupu: "desc" } });
  return NextResponse.json(expenses);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const expense = await prisma.expense.create({
    data: {
      miesiac: body.miesiac || null,
      dataZakupu: body.dataZakupu ? new Date(body.dataZakupu) : null,
      nazwa: body.nazwa || null,
      nrFaktury: body.nrFaktury || null,
      kwota: body.kwota ? parseFloat(body.kwota) : null,
      kategoria: body.kategoria || null,
    },
  });
  return NextResponse.json(expense, { status: 201 });
}
