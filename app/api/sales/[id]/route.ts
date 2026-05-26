import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const body = await req.json();
  const sale = await prisma.sale.update({
    where: { id },
    data: {
      miesiac: body.miesiac || null,
      kosztEur: body.kosztEur ? parseFloat(body.kosztEur) : null,
      przychodNetto: body.przychodNetto ? parseFloat(body.przychodNetto) : null,
      zysk: body.zysk ? parseFloat(body.zysk) : null,
      dostawca: body.dostawca || null,
      statusPlatnosci: body.statusPlatnosci || null,
      nrZamowienia: body.nrZamowienia || null,
      przedmiotZamowienia: body.przedmiotZamowienia || null,
      certyfikat: body.certyfikat || null,
      odbiorca: body.odbiorca || null,
      statusZamowienia: body.statusZamowienia || null,
      proforma: body.proforma || null,
      faktura: body.faktura || null,
      komentarz: body.komentarz || null,
    },
  });
  return NextResponse.json(sale);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  await prisma.sale.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
