import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const body = await req.json();
  const p = (v: unknown) => (v ? parseFloat(v as string) : null);
  const diamond = await prisma.diamondPrice.update({
    where: { id },
    data: {
      dealer: body.dealer || null,
      shape: body.shape || null,
      carat: p(body.carat),
      color: body.color || null,
      clarity: body.clarity || null,
      cut: body.cut || null,
      polish: body.polish || null,
      symmetry: body.symmetry || null,
      cert: body.cert || null,
      fluo: body.fluo || null,
      price: p(body.price),
      avgPricePerCt: body.carat && body.price ? parseFloat(body.price) / parseFloat(body.carat) : null,
      comment: body.comment || null,
    },
  });
  return NextResponse.json(diamond);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  await prisma.diamondPrice.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
