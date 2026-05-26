import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const sales = await prisma.sale.findMany({ orderBy: { dataZamowienia: "desc" } });
  return NextResponse.json(sales);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const sale = await prisma.sale.create({
    data: {
      miesiac: body.miesiac || null,
      dataZamowienia: body.dataZamowienia ? new Date(body.dataZamowienia) : null,
      kosztPln: body.kosztPln ? parseFloat(body.kosztPln) : null,
      kosztEur: body.kosztEur ? parseFloat(body.kosztEur) : null,
      natDiamond: body.natDiamond ? parseFloat(body.natDiamond) : 0,
      labGrown: body.labGrown ? parseFloat(body.labGrown) : 0,
      przychodNetto: body.przychodNetto ? parseFloat(body.przychodNetto) : null,
      zysk: body.zysk ? parseFloat(body.zysk) : null,
      dostawca: body.dostawca || null,
      statusPlatnosci: body.statusPlatnosci || null,
      konto: body.konto || null,
      nrZamowienia: body.nrZamowienia || null,
      przedmiotZamowienia: body.przedmiotZamowienia || null,
      certyfikat: body.certyfikat || null,
      odbiorca: body.odbiorca || null,
      statusZamowienia: body.statusZamowienia || null,
      rozliczenie: body.rozliczenie || null,
      proforma: body.proforma || null,
      faktura: body.faktura || null,
      komentarz: body.komentarz || null,
    },
  });
  return NextResponse.json(sale, { status: 201 });
}
