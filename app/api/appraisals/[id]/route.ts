import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const body = await req.json();
  const p = (v: unknown) => (v ? parseFloat(v as string) : null);
  const appraisal = await prisma.appraisal.update({
    where: { id },
    data: {
      wyrob: body.wyrob || null,
      kamienCentralnyCt: p(body.kamienCentralnyCt),
      parametry: body.parametry || null,
      cut: body.cut || null,
      valuePerCtUsd: p(body.valuePerCtUsd),
      kursUsd: p(body.kursUsd),
      masaZlota: p(body.masaZlota),
      proba: p(body.proba),
      cenaZlotaUncja: p(body.cenaZlotaUncja),
      kosztPracyJubilerskiej: p(body.kosztPracyJubilerskiej),
      marza: p(body.marza),
      kwotaFinal: p(body.kwotaFinal),
      komentarz: body.komentarz || null,
    },
  });
  return NextResponse.json(appraisal);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  await prisma.appraisal.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
