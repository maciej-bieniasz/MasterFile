import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const orders = await prisma.pipelineOrder.findMany({ orderBy: { dataZlecenia: "desc" } });
  return NextResponse.json(orders);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const order = await prisma.pipelineOrder.create({
    data: {
      klient: body.klient || null,
      email: body.email || null,
      telefon: body.telefon || null,
      projekt: body.projekt || null,
      katalogDriveNr: body.katalogDriveNr || null,
      numerZlecenia: body.numerZlecenia || null,
      dataZlecenia: body.dataZlecenia ? new Date(body.dataZlecenia) : null,
      priorytet: body.priorytet || null,
      zlotoPr: body.zlotoPr || null,
      proba: body.proba ? parseFloat(body.proba) : null,
      kamienCentralny: body.kamienCentralny || null,
      kamieniBoczne: body.kamieniBoczne || null,
      oprawa: body.oprawa || null,
      lapki: body.lapki ? parseFloat(body.lapki) : null,
      rozmiar: body.rozmiar || null,
      rozmiarKamienia: body.rozmiarKamienia || null,
      referenceImage: body.referenceImage || null,
      uwagi: body.uwagi || null,
      certyfikat: body.certyfikat || null,
      terminRealizacji: body.terminRealizacji ? new Date(body.terminRealizacji) : null,
      status: body.status || "w toku",
      totalKosztNetto: body.totalKosztNetto ? parseFloat(body.totalKosztNetto) : null,
      fakturaNettoklient: body.fakturaNettoklient ? parseFloat(body.fakturaNettoklient) : null,
      zyskNetto: body.zyskNetto ? parseFloat(body.zyskNetto) : null,
      faktura: body.faktura || null,
      dataRealizacji: body.dataRealizacji ? new Date(body.dataRealizacji) : null,
      masaOdlewu: body.masaOdlewu ? parseFloat(body.masaOdlewu) : null,
      masaPrzedOprawa: body.masaPrzedOprawa ? parseFloat(body.masaPrzedOprawa) : null,
      masaWyrobu: body.masaWyrobu ? parseFloat(body.masaWyrobu) : null,
      uwagi2: body.uwagi2 || null,
    },
  });
  return NextResponse.json(order, { status: 201 });
}
