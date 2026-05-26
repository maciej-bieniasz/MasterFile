import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const body = await req.json();
  const order = await prisma.pipelineOrder.update({
    where: { id },
    data: {
      klient: body.klient || null,
      email: body.email || null,
      telefon: body.telefon || null,
      projekt: body.projekt || null,
      zlotoPr: body.zlotoPr || null,
      proba: body.proba ? parseFloat(body.proba) : null,
      kamienCentralny: body.kamienCentralny || null,
      kamieniBoczne: body.kamieniBoczne || null,
      oprawa: body.oprawa || null,
      uwagi: body.uwagi || null,
      certyfikat: body.certyfikat || null,
      status: body.status || null,
      totalKosztNetto: body.totalKosztNetto ? parseFloat(body.totalKosztNetto) : null,
      fakturaNettoklient: body.fakturaNettoklient ? parseFloat(body.fakturaNettoklient) : null,
      zyskNetto: body.zyskNetto ? parseFloat(body.zyskNetto) : null,
      faktura: body.faktura || null,
      masaOdlewu: body.masaOdlewu ? parseFloat(body.masaOdlewu) : null,
      masaWyrobu: body.masaWyrobu ? parseFloat(body.masaWyrobu) : null,
      uwagi2: body.uwagi2 || null,
    },
  });
  return NextResponse.json(order);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  await prisma.pipelineOrder.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
