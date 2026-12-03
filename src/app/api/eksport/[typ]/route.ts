import { and, desc, eq, isNull } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { clients, products, stonePurchases, stones, suppliers, workshopOrders } from "@/db/schema";
import { STONE_CATEGORY_LABELS } from "@/domain/pricing";
import { todayIso } from "@/domain/workflow";
import { DELIVERY_STATUS, ORDER_STATUS, PAYMENT_STATUS, PRODUCT_STATUS, STONE_LOCATION, STONE_PURPOSE } from "@/lib/labels";
import { audit } from "@/server/audit";
import { currentUser } from "@/server/auth/dal";
import { can, canExport, seesClients } from "@/server/auth/policy";
import { pnl, REVENUE_STREAMS, type Stream } from "@/server/finance";
import { fileResponse, toCsv, toXlsx, type Col, type Sheet } from "@/server/export";
import { currentStages } from "@/server/orders";
import { sum } from "@/domain/decimal";
import { ordersOwnerFilter } from "@/server/order-access";

const MONTHS = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];

export async function GET(req: NextRequest, ctx: RouteContext<"/api/eksport/[typ]">) {
  const { typ } = await ctx.params;
  const user = await currentUser();
  if (!user || !canExport(user, typ)) return new Response("Brak dostępu", { status: 403 });
  const money = can(user, "orders.finance");
  const format = req.nextUrl.searchParams.get("format") === "csv" ? "csv" : "xlsx";
  const { db } = await getDb();
  let sheet: Sheet;

  switch (typ) {
    case "klienci": {
      const rows = await db.select().from(clients).where(isNull(clients.deletedAt)).orderBy(clients.name);
      sheet = {
        name: "Klienci",
        columns: [
          { header: "Nazwa", key: "name", width: 30 },
          { header: "Typ", key: "type", width: 6 },
          { header: "E-mail", key: "email", width: 28 },
          { header: "Telefon", key: "phone" },
          { header: "NIP", key: "taxId" },
          { header: "Źródło", key: "source" },
          { header: "Zgoda marketingowa", key: "consent" },
          { header: "Utworzony", key: "created", date: true },
        ],
        rows: rows.map((c) => ({ ...c, type: c.type.toUpperCase(), consent: c.marketingConsent ? "tak" : "nie", created: c.createdAt.toISOString() })),
      };
      break;
    }
    case "zlecenia": {
      const owner = ordersOwnerFilter(user);
      const rows = await db
        .select({ o: workshopOrders, client: clients.name })
        .from(workshopOrders)
        .leftJoin(clients, eq(clients.id, workshopOrders.clientId))
        .where(and(isNull(workshopOrders.deletedAt), owner ? eq(workshopOrders.ownerId, owner) : undefined))
        .orderBy(desc(workshopOrders.number));
      const stages = await currentStages(db, rows.map((r) => r.o.id));
      const cols: Col[] = [
        { header: "Numer", key: "number", width: 14 },
        // Bez dostępu do klientów kolumny nie ma (pusta sugerowałaby „zlecenia bez klienta”).
        ...(seesClients(user) ? [{ header: "Klient", key: "client", width: 26 } as Col] : []),
        { header: "Data zamówienia", key: "orderDate", date: true },
        { header: "Termin", key: "deadline", date: true },
        { header: "Status", key: "status", width: 14 },
        { header: "Etap", key: "stage" },
        { header: "Projekt", key: "designDescription", width: 40 },
        { header: "Stop", key: "alloy", width: 6 },
        { header: "Kamień główny", key: "mainStoneDescription", width: 30 },
        { header: "Masa odlewu g", key: "castingGrams", money: true },
        { header: "Masa wyrobu g", key: "finishedGrams", money: true },
      ];
      if (money)
        cols.push(
          { header: "Przychód netto", key: "revenueNet", money: true },
          { header: "Koszt metalu", key: "metalCost", money: true },
          { header: "Koszt całkowity", key: "totalCostNet", money: true },
          { header: "Zysk brutto", key: "grossProfit", money: true },
          { header: "GM", key: "grossMargin", money: true },
          { header: "Faktury", key: "invoices" },
          { header: "Data realizacji", key: "completedAt", date: true },
        );
      sheet = {
        name: "Zlecenia pracowni",
        columns: cols,
        rows: rows.map((r) => ({
          ...r.o,
          client: seesClients(user) ? r.client : undefined,
          clientId: seesClients(user) ? r.o.clientId : undefined,
          status: ORDER_STATUS[r.o.status].label,
          stage: stages.get(r.o.id)?.label ?? "",
          invoices: r.o.invoices.map((i) => i.number).join(", "),
        })),
      };
      break;
    }
    case "zakupy": {
      const rows = await db
        .select({ p: stonePurchases, supplier: suppliers.name })
        .from(stonePurchases)
        .leftJoin(suppliers, eq(suppliers.id, stonePurchases.supplierId))
        .where(isNull(stonePurchases.deletedAt))
        .orderBy(desc(stonePurchases.purchaseDate));
      sheet = {
        name: "Zakupy kamieni",
        columns: [
          { header: "Data", key: "purchaseDate", date: true },
          { header: "Dostawca", key: "supplier" },
          { header: "Nr zamówienia", key: "supplierOrderNo" },
          { header: "Waluta", key: "currency", width: 7 },
          { header: "Cena", key: "price", money: true },
          { header: "Wysyłka", key: "shippingFee", money: true },
          { header: "Kurs", key: "fxRate", money: true },
          { header: "Koszt PLN", key: "costPln", money: true },
          { header: "Płatność", key: "payment" },
          { header: "Dostawa", key: "delivery" },
          { header: "Kod rozliczenia", key: "settlementCode", width: 8 },
          { header: "Dokumenty", key: "docs", width: 30 },
        ],
        rows: rows.map((r) => ({
          ...r.p,
          supplier: r.supplier,
          payment: r.p.paymentStatus ? PAYMENT_STATUS[r.p.paymentStatus].label : "",
          delivery: r.p.deliveryStatus ? DELIVERY_STATUS[r.p.deliveryStatus].label : "",
          docs: r.p.documents.map((d) => d.number).join(", "),
        })),
      };
      break;
    }
    case "kamienie": {
      const rows = await db
        .select({ s: stones, order: workshopOrders.number })
        .from(stones)
        .leftJoin(workshopOrders, eq(workshopOrders.id, stones.orderId))
        .where(isNull(stones.deletedAt))
        .orderBy(desc(stones.createdAt));
      sheet = {
        name: "Magazyn kamieni",
        columns: [
          { header: "Opis", key: "description", width: 36 },
          { header: "Rodzaj", key: "kind" },
          { header: "Szlif", key: "shape" },
          { header: "ct", key: "carat", money: true },
          { header: "Barwa", key: "color", width: 7 },
          { header: "Czystość", key: "clarity", width: 8 },
          { header: "Certyfikat", key: "certificateNo" },
          { header: "Przeznaczenie", key: "purpose" },
          { header: "Lokalizacja", key: "location" },
          { header: "Zlecenie", key: "order" },
          ...(money ? [{ header: "Koszt PLN", key: "costPln", money: true }] : []),
        ],
        rows: rows.map((r) => ({
          ...r.s,
          order: r.order,
          kind: STONE_CATEGORY_LABELS[r.s.kind],
          purpose: STONE_PURPOSE[r.s.purpose].label,
          location: STONE_LOCATION[r.s.location].label,
        })),
      };
      break;
    }
    case "produkty": {
      const rows = await db.select().from(products).where(isNull(products.deletedAt)).orderBy(products.name);
      sheet = {
        name: "Biżuteria",
        columns: [
          { header: "Nazwa", key: "name", width: 30 },
          { header: "SKU", key: "sku" },
          { header: "Kolekcja", key: "collection" },
          { header: "Półka", key: "priceTier" },
          { header: "Złoto 585 g", key: "gold585Grams", money: true },
          { header: "Złoto 750 g", key: "gold750Grams", money: true },
          { header: "Status", key: "status" },
          { header: "Cena brutto", key: "salePriceGross", money: true },
          ...(money ? [{ header: "Koszt netto", key: "totalCostNet", money: true }] : []),
          { header: "Sprzedany", key: "soldAt", date: true },
        ],
        rows: rows.map((p) => ({ ...p, status: PRODUCT_STATUS[p.status].label })),
      };
      break;
    }
    case "pnl": {
      if (!can(user, "export.finance")) return new Response("Brak dostępu", { status: 403 });
      const year = Number(req.nextUrl.searchParams.get("rok") ?? new Date().getFullYear());
      const months = await pnl(db, year);
      const line = (label: string, get: (m: (typeof months)[number]) => string) => ({
        label,
        ...Object.fromEntries(months.map((m) => [`m${m.month}`, get(m)])),
        total: sum(...months.map(get)).toFixed(2),
      });
      const streams = Object.keys(REVENUE_STREAMS) as Stream[];
      const cats = [...new Set(months.flatMap((m) => Object.keys(m.fixed)))];
      sheet = {
        name: `P&L ${year}`,
        columns: [{ header: "Pozycja", key: "label", width: 32 }, ...MONTHS.map((m, i) => ({ header: m, key: `m${i + 1}`, money: true })), { header: "Razem", key: "total", money: true }],
        rows: [
          ...streams.map((s) => line(REVENUE_STREAMS[s], (m) => m.revenue[s])),
          line("Przychód netto", (m) => m.revenueTotal),
          ...streams.map((s) => line(`Koszt: ${REVENUE_STREAMS[s]}`, (m) => m.cogs[s])),
          line("Zysk brutto", (m) => m.grossProfit),
          ...cats.map((c) => line(c, (m) => m.fixed[c] ?? "0")),
          line("Koszty stałe", (m) => m.fixedTotal),
          line("Wynik netto", (m) => m.net),
        ],
      };
      break;
    }
    default:
      return new Response("Nieznany eksport", { status: 404 });
  }

  await audit(db, { userId: user.id, entityType: "export", entityId: typ, action: "export", diff: { format, rows: sheet.rows.length } });
  const filename = `${typ}-${todayIso()}.${format}`;
  return format === "csv" ? fileResponse(toCsv(sheet), filename, "csv") : fileResponse(await toXlsx([sheet]), filename, "xlsx");
}

