import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const appraisals = await prisma.appraisal.findMany({ orderBy: { data: "desc" } });
  return NextResponse.json(appraisals);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const p = (v: unknown) => (v ? parseFloat(v as string) : null);
  const appraisal = await prisma.appraisal.create({
    data: {
      data: body.data ? new Date(body.data) : null,
      wyrob: body.wyrob || null,
      liczbaKamieni: p(body.liczbaKamieni),
      kamienCentralnyCt: p(body.kamienCentralnyCt),
      kamieniBoczneCtTotal: p(body.kamieniBoczneCtTotal),
      parametry: body.parametry || null,
      cut: body.cut || null,
      fluo: body.fluo || null,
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
  return NextResponse.json(appraisal, { status: 201 });
}
