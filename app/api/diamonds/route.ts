import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const diamonds = await prisma.diamondPrice.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json(diamonds);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const p = parseFloat;
  const diamond = await prisma.diamondPrice.create({
    data: {
      dealer: body.dealer || null,
      shape: body.shape || null,
      carat: body.carat ? p(body.carat) : null,
      color: body.color || null,
      clarity: body.clarity || null,
      cut: body.cut || null,
      polish: body.polish || null,
      symmetry: body.symmetry || null,
      cert: body.cert || null,
      fluo: body.fluo || null,
      culet: body.culet || null,
      price: body.price ? p(body.price) : null,
      avgPricePerCt: body.carat && body.price ? p(body.price) / p(body.carat) : null,
      comment: body.comment || null,
    },
  });
  return NextResponse.json(diamond, { status: 201 });
}
