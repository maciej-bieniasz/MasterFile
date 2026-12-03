/**
 * Import jednorazowy eksportu xlsx arkusza „Diamond Appraiser Master File”.
 * Plik jest wyłącznie CZYTANY. Zakładki prywatne (tato, umowa zlecenie, subskrypcje)
 * nie są nawet otwierane: ich zawartość nie trafia do raportu ani do bazy.
 */
import ExcelJS from "exceljs";
import { normalizeCertificate, normalizeName, normalizePhone, parseStoneDescription } from "@/domain/text";
import { dec, moneyDiff, netFromGross, sum } from "@/domain/decimal";

export const PRIVATE_SHEETS = ["tato", "umowa zlecenie", "subskrypcje"];
const SKIPPED_SHEETS: Record<string, string> = {
  linki: "notatki",
  prompty: "notatki",
  www: "notatki",
  "to buy": "notatki",
  eventy: "notatki",
  "hotele lux krk": "notatki",
  konkurencja: "notatki",
  pakowanie: "notatki",
  "melee cennikct": "cennik (parametry kalkulatora)",
  "master stones": "cennik (parametry kalkulatora)",
  "wycena biżuterii - kalkulator": "kalkulator – parametry w Ustawieniach",
  "wycena diamentu - kalkulator": "kalkulator",
  "kalkulator marży": "kalkulator",
  marża: "reguły marży już w bazie (seed)",
  obrączki: "kalkulator",
  catawiki: "kalkulator",
  "skup złota": "kalkulator (bez rejestru transakcji)",
  "stan magazynowy": "kopia „sprzedaż 2025” – pominięta",
};

export type Warning = { sheet: string; cell?: string; message: string };
type Src = { sheet: string; row: number };
export type ClientRef = { name: string; email: string | null; phone: string | null; b2b: boolean; key: string };

export interface StagedOrder {
  src: Src;
  client: ClientRef | null;
  orderDate: string | null;
  deadline: string | null;
  completedAt: string | null;
  priority: string | null;
  purchaseType: string | null;
  highPotential: boolean | null;
  status: "todo" | "in_production" | "done" | "on_hold" | "cancelled";
  currentStage: string | null;
  designer: string | null;
  setter: string | null;
  alloy: number | null;
  goldColor: string | null;
  designDescription: string | null;
  spec: Record<string, string | null>;
  mainStoneDescription: string | null;
  mainStoneCarat: string | null;
  sideStonesDescription: string | null;
  sideStonesCarat: string | null;
  certificate: string | null;
  certKey: string | null;
  clientSuppliedMetal: boolean;
  castingGrams: string | null;
  finishedGrams: string | null;
  costs: { type: string; description: string; amount: string }[];
  metalCost: string | null;
  totalCostNet: string | null;
  revenueNet: string | null;
  grossProfit: string | null;
  invoices: { type: string; number: string }[];
  reviewStatus: string | null;
  driveNo: string | null;
  /** pipeline!H „Order #”: Sheets zapisał numer NN/MM/RRRR jako datę – odtwarzamy wyświetlany tekst. */
  orderNo: string | null;
  internalNotes: string | null;
  /** pipeline!Y = FILTER(...) bez wartości w eksporcie: koszt kamienia odtwarzany z dopasowanego zakupu. */
  stoneCostMissing: boolean;
}

export interface StagedPurchase {
  src: Src;
  supplier: string | null;
  supplierOrderNo: string | null;
  purchaseDate: string | null;
  currency: "USD" | "EUR" | "PLN";
  price: string;
  fxRate: string;
  costPln: string;
  paymentStatus: "to_pay" | "settling" | "paid";
  paymentAccount: string | null;
  deliveryStatus: string | null;
  settlementCode: string | null;
  documents: { type: string; number: string }[];
  notes: string | null;
  stone: {
    kind: string;
    description: string | null;
    shape: string | null;
    carat: string | null;
    color: string | null;
    clarity: string | null;
    lab: string | null;
    certificateNo: string | null;
    purpose: string;
    location: string;
    forOrder: boolean;
  };
  recipient: ClientRef | null;
  sale: { revenueNet: string; profit: string | null; invoiceNo: string | null } | null;
}

export interface StagedProduct {
  src: Src;
  name: string;
  sku: string | null;
  marketingName: string | null;
  productType: string | null;
  collection: string | null;
  priceTier: string | null;
  goldColor: string | null;
  size: string | null;
  gold585Grams: string | null;
  gold750Grams: string | null;
  onWebsite: boolean;
  links: { label: string; url: string }[];
  status: "in_stock" | "sold";
  salePriceGross: string | null;
  targetMarginMultiplier: string | null;
  totalCostNet: string | null;
  costs: { type: string; description: string; amount: string }[];
  description: string;
}

export interface StagedAppraisal {
  src: Src;
  date: string | null;
  itemType: string | null;
  description: string | null;
  inputs: Record<string, unknown>;
  result: Record<string, string | null>;
  finalValue: string | null;
  reason: string | null;
}

export interface StagedTicket {
  src: Src;
  client: ClientRef | null;
  serviceType: string;
  item: string | null;
  priority: string | null;
  status: "todo" | "in_progress" | "done" | "on_hold" | "cancelled";
  receivedAt: string | null;
  deadline: string | null;
  revenueNet: string | null;
  notes: string | null;
}

export interface StagedFixedCost {
  src: Src;
  month: string;
  category: string;
  amountNet: string;
  description: string;
}

export interface StagedSafeStone {
  src: Src;
  description: string;
  certKey: string | null;
}

export interface Staged {
  sheets: { name: string; action: "import" | "skip" | "private"; reason?: string; rows?: number }[];
  clients: Map<string, ClientRef>;
  contractors: { name: string; specialty: string }[];
  orders: StagedOrder[];
  purchases: StagedPurchase[];
  products: StagedProduct[];
  appraisals: StagedAppraisal[];
  tickets: StagedTicket[];
  fixedCosts: StagedFixedCost[];
  safeStones: StagedSafeStone[];
  warnings: Warning[];
  reconciliation: { label: string; sheet: string; app: string }[];
}

/* ------------------------------ Odczyt komórek ----------------------------- */

type Prim = string | number | boolean | Date | null;

/** Wartość komórki: wynik formuły (ostatnie przeliczenie), tekst z richText/hiperłącza, błąd → null. */
function prim(v: ExcelJS.CellValue): Prim {
  if (v === null || v === undefined) return null;
  if (typeof v !== "object" || v instanceof Date) return v as Prim;
  if ("error" in v) return null;
  if ("richText" in v) return v.richText.map((t) => t.text).join("");
  if ("hyperlink" in v) return prim((v as ExcelJS.CellHyperlinkValue).text as ExcelJS.CellValue);
  if ("result" in v || "formula" in v || "sharedFormula" in v) {
    const r = (v as { result?: unknown }).result;
    if (r === undefined || r === null) return null;
    if (typeof r === "object" && !(r instanceof Date)) return "error" in (r as object) ? null : null;
    return r as Prim;
  }
  if ("text" in v) return prim((v as { text: ExcelJS.CellValue }).text);
  return null;
}

function isError(v: ExcelJS.CellValue) {
  if (!v || typeof v !== "object" || v instanceof Date) return false;
  if ("error" in v) return true;
  const r = (v as { result?: unknown }).result;
  return !!r && typeof r === "object" && !(r instanceof Date) && "error" in r;
}

const MONTHS_PL = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];

class Reader {
  constructor(
    private ws: ExcelJS.Worksheet,
    private warnings: Warning[],
  ) {}
  get name() {
    return this.ws.name.trim();
  }
  raw(addr: string) {
    return this.ws.getCell(addr).value;
  }
  warn(cell: string, message: string) {
    this.warnings.push({ sheet: this.name, cell, message });
  }
  v(col: string, row: number) {
    const raw = this.raw(`${col}${row}`);
    if (isError(raw)) this.warn(`${col}${row}`, "błąd formuły w arkuszu (#REF!/#DIV/0!) – pole puste");
    return prim(raw);
  }
  text(col: string, row: number): string | null {
    const p = this.v(col, row);
    if (p === null || p === "") return null;
    if (p instanceof Date) return Number.isNaN(p.getTime()) ? null : p.toISOString().slice(0, 10);
    const s = String(p).replace(/\s+/g, " ").trim();
    return s || null;
  }
  num(col: string, row: number): string | null {
    const p = this.v(col, row);
    if (p === null || p === "") return null;
    if (typeof p === "number") return Number.isFinite(p) ? dec(p).toDecimalPlaces(6).toFixed() : null;
    if (typeof p === "string") {
      const m = p.replace(/\s/g, "").replace(",", ".").match(/^-?\d+(\.\d+)?/);
      if (m) return m[0];
      return null;
    }
    return null;
  }
  date(col: string, row: number): string | null {
    const p = this.v(col, row);
    if (p instanceof Date) {
      if (Number.isNaN(p.getTime()) || p.getUTCFullYear() < 2000 || p.getUTCFullYear() > 2100) {
        this.warn(`${col}${row}`, "nieprawidłowa data – pole puste");
        return null;
      }
      return p.toISOString().slice(0, 10);
    }
    if (typeof p === "number" && p > 30000 && p < 80000) {
      // Numer seryjny (epoka 1899-12-30).
      return new Date(Date.UTC(1899, 11, 30) + p * 86400000).toISOString().slice(0, 10);
    }
    if (typeof p === "string") {
      const m = p.match(/^(\d{4})-(\d{2})-(\d{2})/) ?? null;
      if (m) return `${m[1]}-${m[2]}-${m[3]}`;
      const pl = p.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
      if (pl) return `${pl[3]}-${pl[2].padStart(2, "0")}-${pl[1].padStart(2, "0")}`;
    }
    return null;
  }
  bool(col: string, row: number): boolean {
    const p = this.v(col, row);
    return p === true || (typeof p === "string" && /^(true|tak|yes|x)$/i.test(p.trim()));
  }
  hyperlink(col: string, row: number): string | null {
    const raw = this.raw(`${col}${row}`);
    if (raw && typeof raw === "object" && "hyperlink" in raw) return (raw as ExcelJS.CellHyperlinkValue).hyperlink;
    const t = this.text(col, row);
    return t && /^https?:\/\//.test(t) ? t : null;
  }
  formula(col: string, row: number): string | null {
    const raw = this.raw(`${col}${row}`);
    return raw && typeof raw === "object" && "formula" in raw ? String((raw as ExcelJS.CellFormulaValue).formula) : null;
  }
  get lastRow() {
    return this.ws.rowCount;
  }
}

function monthToDate(month: string | null, year: number): string | null {
  if (!month) return null;
  const i = MONTHS_PL.indexOf(month.toLowerCase().trim());
  return i >= 0 ? `${year}-${String(i + 1).padStart(2, "0")}-01` : null;
}

function clientRef(staged: Staged, name: string | null, email: string | null, phone: string | null, b2b = false): ClientRef | null {
  if (!name) return null;
  const key = normalizeName(name);
  if (!key) return null;
  const existing = staged.clients.get(key);
  if (existing) {
    existing.email ??= email;
    existing.phone ??= normalizePhone(phone);
    existing.b2b ||= b2b;
    return existing;
  }
  const c: ClientRef = { name, email: email?.toLowerCase() ?? null, phone: normalizePhone(phone), b2b, key };
  staged.clients.set(key, c);
  return c;
}

const pick = <T,>(map: Record<string, T>, v: string | null): T | null => (v ? (map[v.toLowerCase().trim()] ?? null) : null);

/* ------------------------------- Mapowania --------------------------------- */

const PRIORITY: Record<string, string> = { urgent: "urgent", high: "high", medium: "medium", low: "low", "very low": "very_low" };
const GOLD_COLOR: Record<string, string> = {
  yellow: "yellow",
  white: "white",
  mix: "mix",
  pink: "rose",
  rose: "rose",
  platinum: "platinum",
  żółte: "yellow",
  białe: "white",
  różowe: "rose",
};
const REVIEW: Record<string, string> = {
  "n/a": "na",
  "opinia wystawiona": "done",
  todo: "todo",
  "prośba i wysłana": "request_1",
  "prośba ii wysłana": "request_2",
};
const PURCHASE_TYPE: Record<string, string> = {
  b2b: "b2b",
  engagement: "engagement",
  "self-purchase": "self_purchase",
  "gift milestone": "gift_milestone",
  "high-value collector": "high_value_collector",
  "wedding band": "wedding_band",
};
/** Status z pipeline!X → status zlecenia i bieżący etap produkcji. */
const PIPELINE_STATUS: Record<string, { status: StagedOrder["status"]; stage?: string }> = {
  zrealizowane: { status: "done" },
  cancelled: { status: "cancelled" },
  "on hold": { status: "on_hold" },
  todo: { status: "todo" },
  projektowanie: { status: "in_production", stage: "design" },
  "wydruk 3d": { status: "in_production", stage: "print3d" },
  odlew: { status: "in_production", stage: "casting" },
  oprawa: { status: "in_production", stage: "setting" },
  cechowanie: { status: "in_production", stage: "hallmark" },
};
const DELIVERY: Record<string, string> = {
  zrealizowane: "done",
  odłożone: "on_hold",
  zwrot: "returned",
  anulowane: "cancelled",
  "w przygotowaniu": "preparing",
  "oczekuje na dostawe": "awaiting_delivery",
  replacement: "replacement",
};
const SERVICE_TYPE: Record<string, string> = {
  "stone replacement": "stone_replacement",
  resizing: "resizing",
  appraisal: "appraisal",
  commission: "commission",
  refreshing: "refreshing",
  other: "other",
  "gold / diamond purchase": "purchase",
  repair: "repair",
};
const TICKET_STATUS: Record<string, StagedTicket["status"]> = {
  done: "done",
  "in progress": "in_progress",
  cancelled: "cancelled",
  todo: "todo",
  "on hold": "on_hold",
};
const PRODUCT_TYPE: Record<string, string> = {
  pierścionek: "ring",
  obrączka: "wedding_band",
  obrączki: "wedding_band",
  kolczyki: "earrings",
  naszyjnik: "pendant",
  wisiorek: "pendant",
  bransoletka: "bracelet",
};
/** Wiersze zakładki P&L (kolumna A) → kategoria kosztu stałego. */
const PNL_CATEGORY: [RegExp, string][] = [
  [/reklam/i, "ads_other"],
  [/seo|internet plus/i, "ads_other"],
  [/księgow/i, "accounting"],
  [/wynajem|lokal/i, "rent"],
  [/podatek/i, "other"],
  [/złoto/i, "other"],
  [/./, "salaries"],
];

/* --------------------------------- Parser ---------------------------------- */

export async function parseWorkbook(data: ArrayBuffer | Buffer, opts: { year?: number } = {}): Promise<Staged> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data as ArrayBuffer);
  const year = opts.year ?? new Date().getFullYear();
  const staged: Staged = {
    sheets: [],
    clients: new Map(),
    contractors: [],
    orders: [],
    purchases: [],
    products: [],
    appraisals: [],
    tickets: [],
    fixedCosts: [],
    safeStones: [],
    warnings: [],
    reconciliation: [],
  };
  const handlers: Record<string, (r: Reader) => number> = {
    pipeline: (r) => parsePipeline(r, staged),
    "sprzedaż 2025": (r) => parseSales(r, staged, 2025),
    "sprzedaż 2026": (r) => parseSales(r, staged, 2026),
    "biżuteria na sprzedaż": (r) => parseProducts(r, staged),
    ekspertyzy: (r) => parseAppraisals(r, staged),
    zlecenia: (r) => parseTickets(r, staged, year),
    "p&l": (r) => parsePnl(r, staged, year),
    podwykonawcy: (r) => parseContractors(r, staged),
    sejf: (r) => parseSafe(r, staged),
    "sales pipeline": () => 0,
  };

  for (const ws of wb.worksheets) {
    const name = ws.name.trim();
    const key = name.toLowerCase();
    if (PRIVATE_SHEETS.includes(key)) {
      staged.sheets.push({ name, action: "private", reason: "dane prywatne – nie importowane i nie czytane" });
      continue;
    }
    if (key === "sales pipeline") {
      staged.sheets.push({ name, action: "skip", reason: "brak nagłówków – leady wprowadź ręcznie w module Leady" });
      continue;
    }
    const h = handlers[key];
    if (!h) {
      staged.sheets.push({ name, action: "skip", reason: SKIPPED_SHEETS[key] ?? "nieznana zakładka – pominięta" });
      continue;
    }
    const rows = h(new Reader(ws, staged.warnings));
    staged.sheets.push({ name, action: "import", rows });
  }
  linkStonesToOrders(staged);
  return staged;
}

/** Numer zamówienia z pipeline!H jako tekst „DD/MM/RRRR” (tak jak widać w arkuszu). */
function orderNoOf(r: Reader, row: number): string | null {
  const iso = r.date("H", row);
  if (iso) {
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  }
  return r.text("H", row);
}

function parsePipeline(r: Reader, s: Staged) {
  let n = 0;
  for (let row = 2; row <= r.lastRow; row++) {
    const clientName = r.text("A", row);
    const design = r.text("D", row);
    if (!clientName && !design) continue;
    n++;
    const statusRaw = r.text("X", row);
    const st = pick(PIPELINE_STATUS, statusRaw);
    if (statusRaw && !st) r.warn(`X${row}`, `nieznany status „${statusRaw}” → do zrobienia`);
    const purchaseRaw = r.text("AV", row);
    const alloyRaw = r.num("L", row);
    const costs: StagedOrder["costs"] = [];
    const cost = (col: string, type: string, description: string) => {
      const v = r.num(col, row);
      if (v && Number(v) !== 0) costs.push({ type, description, amount: v });
    };
    cost("Y", "stone", "Kamień główny (z arkusza)");
    cost("Z", "stone", "Kamienie boczne (z arkusza)");
    cost("AB", "design", "Projekt");
    cost("AC", "setting", "Oprawa");
    const stoneCostMissing = !!r.raw(`Y${row}`) && !r.num("Y", row);
    const revenue = r.num("AE", row);
    const total = r.num("AD", row);
    const invoices = (r.text("AG", row) ?? "")
      .split(/[\s,;]+/)
      .filter((x) => x && !/^n\/?a$/i.test(x))
      .map((number) => ({ type: /^PROF|^PF/i.test(number) ? "proforma" : "invoice", number }));
    const cert = r.text("V", row);
    s.orders.push({
      src: { sheet: r.name, row },
      client: clientRef(s, clientName, r.text("B", row), r.text("C", row), purchaseRaw?.toLowerCase() === "b2b"),
      orderDate: r.date("I", row), // H to numer zamówienia, nie data (pipeline!W liczy termin tylko z I)
      deadline: r.date("W", row),
      completedAt: r.date("AH", row),
      priority: pick(PRIORITY, r.text("J", row)),
      purchaseType: purchaseRaw ? (pick(PURCHASE_TYPE, purchaseRaw) ?? purchaseRaw) : null,
      highPotential: r.text("AW", row) ? /^yes|tak$/i.test(r.text("AW", row)!) : null,
      status: st?.status ?? "todo",
      currentStage: st?.stage ?? null,
      designer: r.text("E", row),
      setter: r.text("F", row),
      alloy: alloyRaw && [585, 750, 950].includes(Number(alloyRaw)) ? Number(alloyRaw) : null,
      goldColor: pick(GOLD_COLOR, r.text("K", row)),
      designDescription: design,
      spec: {
        setting: r.text("Q", row),
        prongs: r.text("R", row),
        size: r.text("S", row),
        referenceImage: r.hyperlink("T", row) ?? r.text("T", row),
        comments: [r.text("U", row), r.text("AN", row)].filter(Boolean).join(" · ") || null,
      },
      mainStoneDescription: r.text("M", row),
      mainStoneCarat: r.num("N", row),
      sideStonesDescription: r.text("O", row),
      sideStonesCarat: r.num("P", row),
      certificate: cert && !/^n\/?a$/i.test(cert) ? cert : null,
      certKey: normalizeCertificate(cert)?.key ?? null,
      clientSuppliedMetal: r.bool("AR", row),
      castingGrams: r.num("AI", row),
      finishedGrams: r.num("AK", row),
      costs,
      metalCost: r.num("AA", row),
      totalCostNet: total,
      revenueNet: revenue,
      grossProfit: revenue !== null && total !== null ? moneyDiff(revenue, total) : r.num("AF", row),
      invoices,
      reviewStatus: pick(REVIEW, r.text("AS", row)),
      driveNo: r.text("G", row),
      orderNo: orderNoOf(r, row),
      internalNotes: r.text("AO", row),
      stoneCostMissing,
    });
  }
  return n;
}

function stoneKind(r: Reader, row: number, desc: string | null): string {
  const flag = (c: string) => Number(r.num(c, row) ?? 0) > 0;
  if (flag("E")) return "natural";
  if (flag("F")) return "lab";
  if (flag("G")) return "melee_natural";
  if (flag("H")) return "melee_lab";
  if (flag("I")) return /ruby|rubin|sapphire|szafir|emerald|szmaragd/i.test(desc ?? "") && !/\bEmerald\s+\d/i.test(desc ?? "") ? "gemstone_big_three" : "gemstone";
  return /\bLG\b|lab/i.test(desc ?? "") ? "lab" : "natural";
}

function parseSales(r: Reader, s: Staged, year: 2025 | 2026) {
  const c = year === 2025
    ? { cert: null, forOrder: null, photo: "Q", recipient: "R", tracking: "S", status: "T", settlement: "U", proforma: "V", invoice: "W", comment: "X" }
    : { cert: "Q", forOrder: "R", photo: "S", recipient: "T", tracking: null, status: "U", settlement: "V", proforma: "X", invoice: "Y", comment: "Z" };
  let n = 0;
  let sheetProfit = dec(0);
  for (let row = 3; row <= r.lastRow; row++) {
    const desc = r.text("P", row);
    const foreign = r.num("D", row);
    let costPln = r.num("C", row);
    if (!desc && !foreign && !costPln) continue;
    if (costPln && dec(costPln).isZero() && foreign && !dec(foreign).isZero()) {
      // C = 0 przy kwocie w walucie: kurs wyszedłby 0 – traktujemy koszt PLN jak brakujący.
      r.warn(`C${row}`, "koszt PLN = 0 przy kwocie w walucie – kurs nieznany");
      costPln = null;
    }
    n++;
    const formula = r.formula("C", row);
    let fx = costPln && foreign && !dec(foreign).isZero() ? dec(costPln).div(foreign) : null;
    if (!costPln && foreign) {
      // C bez wyniku: kurs z komórki nagłówka użytej w formule (A1..D1) albo średni dla waluty.
      const ref = formula?.match(/\$?([A-D])\$?1\b/)?.[1];
      const head = ref ? r.num(ref, 1) : null;
      fx = head && !dec(head).isZero() ? dec(head) : null;
      if (fx) costPln = dec(foreign).mul(fx).toFixed(2);
      r.warn(`C${row}`, "koszt PLN bez wartości w eksporcie – przeliczony z kursu z nagłówka");
    }
    const currency: "USD" | "EUR" | "PLN" = !foreign ? "PLN" : fx && fx.gt("4.05") ? "EUR" : "USD";
    if (!costPln) {
      r.warn(`C${row}`, "brak kosztu – wiersz zaimportowany z kosztem 0");
      costPln = "0";
    }
    const statusRaw = r.text(c.status, row);
    const delivery = pick(DELIVERY, statusRaw);
    if (statusRaw && !delivery) r.warn(`${c.status}${row}`, `nieznany status zamówienia „${statusRaw}”`);
    const payRaw = r.text("M", row)?.toLowerCase() ?? null;
    const forOrder = c.forOrder ? r.bool(c.forOrder, row) : false;
    const certRaw = (c.cert && r.text(c.cert, row)) || null;
    const parsed = parseStoneDescription(desc);
    const cert = normalizeCertificate(certRaw) ?? normalizeCertificate(desc);
    const revenue = r.num("J", row);
    const profit = r.num("K", row);
    if (profit) sheetProfit = sheetProfit.plus(profit);
    const cancelled = delivery === "cancelled" || delivery === "returned";
    const sale = !forOrder && !cancelled && revenue && dec(revenue).gt(0);
    const purpose = delivery === "returned" ? "return" : delivery === "cancelled" ? "cancelled" : delivery === "replacement" ? "replacement" : forOrder ? "order" : "sale";
    const location =
      delivery === "returned" || delivery === "cancelled"
        ? "returned"
        : delivery === "awaiting_delivery"
          ? "in_transit"
          : sale && delivery === "done"
            ? "sold"
            : forOrder
              ? "workshop"
              : "safe";
    const docs = [
      ...(r.text(c.proforma, row) ? [{ type: "proforma", number: r.text(c.proforma, row)! }] : []),
      ...(r.text(c.invoice, row) ? [{ type: "invoice", number: r.text(c.invoice, row)! }] : []),
    ];
    const recipientName = r.text(c.recipient, row);
    s.purchases.push({
      src: { sheet: r.name, row },
      supplier: r.text("L", row),
      supplierOrderNo: r.text("O", row),
      purchaseDate: r.date("B", row) ?? monthToDate(r.text("A", row), year),
      currency,
      price: foreign ?? costPln,
      fxRate: currency === "PLN" ? "1" : (fx ?? dec(1)).toFixed(4), // jak kolumna fx_rate numeric(14,4)
      costPln: dec(costPln).toFixed(2),
      paymentStatus: payRaw?.startsWith("zapłac") ? "paid" : payRaw?.startsWith("w rozlicz") ? "settling" : "to_pay",
      paymentAccount: r.text("N", row),
      deliveryStatus: delivery,
      settlementCode: r.text(c.settlement, row),
      documents: docs,
      notes: [r.text(c.comment, row), c.tracking && r.text(c.tracking, row) ? `tracking: ${r.text(c.tracking, row)}` : null, payRaw && !payRaw.startsWith("zapłac") ? r.text("M", row) : null]
        .filter(Boolean)
        .join(" · ") || null,
      stone: {
        kind: stoneKind(r, row, desc),
        description: desc,
        shape: parsed.shape ?? null,
        carat: parsed.carat ?? null,
        color: parsed.color ?? null,
        clarity: parsed.clarity ?? null,
        lab: cert?.lab ?? parsed.lab ?? null,
        certificateNo: cert?.key ?? null,
        purpose,
        location,
        forOrder,
      },
      recipient: clientRef(s, recipientName, null, null),
      sale: sale ? { revenueNet: revenue!, profit, invoiceNo: docs.find((d) => d.type === "invoice")?.number ?? null } : null,
    });
  }
  s.reconciliation.push({ label: `Zysk ze sprzedaży kamieni ${year} (suma kolumny K – wszystkie wiersze)`, sheet: sheetProfit.toFixed(2), app: "" });
  return n;
}

function parseProducts(r: Reader, s: Staged) {
  let n = 0;
  for (let row = 4; row <= r.lastRow; row++) {
    const name = r.text("F", row);
    if (!name) continue;
    n++;
    const costs: StagedProduct["costs"] = [];
    const cost = (col: string, type: string, description: string) => {
      const v = r.num(col, row);
      if (v && Number(v) !== 0) costs.push({ type, description, amount: v });
    };
    cost("Z", "stone", "Kamień centralny");
    cost("AA", "stone", "Kamienie boczne");
    cost("AH", "design", "Projekt");
    cost("AI", "labour", "Wykonanie");
    cost("AJ", "casting", "Odlew");
    cost("AK", "warranty", "Gwarancja / serwis");
    const status = r.text("W", row)?.toLowerCase();
    const link = r.hyperlink("B", row);
    const video = r.hyperlink("C", row);
    s.products.push({
      src: { sheet: r.name, row },
      name,
      sku: r.text("Y", row),
      marketingName: r.text("X", row),
      productType: pick(PRODUCT_TYPE, r.text("E", row)) ?? (r.text("E", row) ? "other" : null),
      collection: r.text("P", row)?.toLowerCase() ?? null,
      priceTier: r.text("Q", row)?.toLowerCase() ?? null,
      goldColor: pick(GOLD_COLOR, r.text("N", row)),
      size: r.text("K", row),
      gold585Grams: r.num("L", row),
      gold750Grams: r.num("M", row),
      onWebsite: r.bool("D", row),
      links: [...(link ? [{ label: "Link", url: link }] : []), ...(video ? [{ label: "Wideo 360", url: video }] : [])],
      status: status === "sprzedane" ? "sold" : "in_stock",
      salePriceGross: r.num("T", row) ?? r.num("O", row),
      targetMarginMultiplier: r.num("R", row),
      totalCostNet: r.num("AL", row),
      costs,
      description: [r.text("G", row), r.text("H", row), r.text("I", row), r.text("J", row)].filter(Boolean).join(" · "),
    });
  }
  return n;
}

function parseAppraisals(r: Reader, s: Staged) {
  let n = 0;
  for (let row = 2; row <= r.lastRow; row++) {
    const item = r.text("B", row);
    if (!item) continue;
    n++;
    const ct = dec(r.num("D", row)).plus(dec(r.num("E", row)));
    const perCt = dec(r.num("I", row));
    const fineness = Number(r.num("M", row) ?? 0);
    const grams = r.num("L", row) ?? "0";
    const stonesValue = r.num("K", row);
    const metalValue = r.num("S", row);
    const labour = r.num("T", row);
    const base = sum(...[stonesValue, metalValue, labour].map((v) => v ?? "0"));
    s.appraisals.push({
      src: { sheet: r.name, row },
      date: r.date("A", row),
      itemType: item,
      description: [r.text("F", row), r.text("G", row) && `szlif ${r.text("G", row)}`, r.text("H", row) && `fluo ${r.text("H", row)}`].filter(Boolean).join(", ") || null,
      inputs: {
        stonesUsd: perCt.mul(ct).toFixed(2),
        gold585Grams: fineness === 585 ? grams : "0",
        gold750Grams: fineness === 750 ? grams : "0",
        platinum950Grams: fineness === 950 ? grams : "0",
        labour: labour ?? "0",
        marginPct: dec(r.num("U", row)).mul(100).toFixed(),
        adjustments: {},
        stonesDescription: [r.num("C", row) && `${r.num("C", row)} szt.`, r.num("D", row) && `centralny ${r.num("D", row)} ct`, r.num("E", row) && `boczne ${r.num("E", row)} ct`, r.text("F", row)]
          .filter(Boolean)
          .join(", "),
        legacy: { usdPln: r.num("J", row), goldOz: r.num("N", row) },
      },
      result: { stonesValue, metalValue, baseValue: base.toFixed(2), adjustmentsValue: "0", marketValue: r.num("V", row), commissionValue: null, pawnMin: null, pawnMax: null, replacementValue: null },
      finalValue: r.num("W", row),
      reason: r.text("X", row),
    });
  }
  return n;
}

function parseTickets(r: Reader, s: Staged, year: number) {
  let n = 0;
  let warnedYear = false;
  for (let row = 2; row <= r.lastRow; row++) {
    const client = r.text("A", row);
    const type = r.text("D", row);
    if (!client && !type) continue;
    n++;
    const received = r.date("H", row) ?? monthToDate(r.text("H", row), year);
    if (!r.date("H", row) && received && !warnedYear) {
      r.warn("H", `daty jako nazwy miesięcy – przyjęto rok ${year}`);
      warnedYear = true;
    }
    const net = r.num("K", row) ?? netFromGross(r.num("J", row), "0.23");
    const statusRaw = r.text("G", row);
    s.tickets.push({
      src: { sheet: r.name, row },
      client: clientRef(s, client, r.text("B", row), r.text("C", row)),
      serviceType: pick(SERVICE_TYPE, type) ?? "other",
      item: r.text("E", row),
      priority: pick(PRIORITY, r.text("F", row)),
      status: pick(TICKET_STATUS, statusRaw) ?? "todo",
      receivedAt: received,
      deadline: r.date("I", row),
      revenueNet: net,
      notes: [r.text("L", row) && `wynik: ${r.text("L", row)}`, r.text("M", row)].filter(Boolean).join(" · ") || null,
    });
  }
  return n;
}

function parsePnl(r: Reader, s: Staged, year: number) {
  const cols = ["C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N"];
  let n = 0;
  for (let row = 5; row <= 17; row++) {
    const label = r.text("A", row);
    if (!label) continue;
    const category = PNL_CATEGORY.find(([re]) => re.test(label))![1];
    cols.forEach((col, i) => {
      const v = r.num(col, row);
      if (!v && r.formula(col, row)) r.warn(`${col}${row}`, "formuła bez wyniku w eksporcie – kwota pominięta, wpisz ręcznie w Koszty stałe");
      if (!v || Number(v) === 0) return;
      s.fixedCosts.push({ src: { sheet: r.name, row }, month: `${year}-${String(i + 1).padStart(2, "0")}-01`, category, amountNet: v, description: label });
      n++;
    });
  }
  const total = sum(...cols.map((col) => r.num(col, 4) ?? "0"));
  s.reconciliation.push({ label: `Koszty stałe ${year} (P&L!C4:N4)`, sheet: total.toFixed(2), app: sum(...s.fixedCosts.map((f) => f.amountNet)).toFixed(2) });
  const profit = sum(...cols.map((col) => r.num(col, 24) ?? "0"));
  s.reconciliation.push({ label: `Zysk ${year} wpisany ręcznie (P&L!C24:N24)`, sheet: profit.toFixed(2), app: "patrz Finanse → P&L" });
  return n;
}

function parseContractors(r: Reader, s: Staged) {
  const cols: [string, string][] = [
    ["A", "casting"],
    ["F", "setting"],
    ["H", "design"],
  ];
  for (const [col, specialty] of cols) {
    for (let row = 2; row <= r.lastRow; row++) {
      const name = r.text(col, row);
      // Tylko krótkie nazwy (dłuższe komórki to notatki/adresy).
      if (name && name.length <= 30) s.contractors.push({ name, specialty });
    }
  }
  return s.contractors.length;
}

function parseSafe(r: Reader, s: Staged) {
  let n = 0;
  for (let row = 2; row <= r.lastRow; row++) {
    const desc = r.text("G", row);
    if (!desc) continue;
    const cert = normalizeCertificate(r.text("H", row)) ?? normalizeCertificate(desc);
    s.safeStones.push({ src: { sheet: r.name, row }, description: desc, certKey: cert?.key ?? null });
    n++;
  }
  return n;
}

/** Kamień z „realizacja wyrobu = TRUE” → zlecenie po certyfikacie, a gdy brak – po odbiorcy (zastępuje FILTER z pipeline!Y). */
function linkStonesToOrders(s: Staged) {
  for (const p of s.purchases) {
    if (!p.stone.forOrder) continue;
    const byCert = p.stone.certificateNo ? s.orders.find((o) => o.certKey === p.stone.certificateNo) : undefined;
    const byClient = !byCert && p.recipient ? s.orders.filter((o) => o.client?.key === p.recipient!.key) : [];
    if (!byCert && byClient.length !== 1) {
      s.warnings.push({
        sheet: p.src.sheet,
        cell: `R${p.src.row}`,
        message: byClient.length > 1 ? "kamień do zlecenia: kilka zleceń tego klienta – przypisz ręcznie" : "kamień do zlecenia: nie znaleziono zlecenia – przypisz ręcznie",
      });
    }
    (p as StagedPurchase & { orderRef?: StagedOrder }).orderRef = byCert ?? (byClient.length === 1 ? byClient[0] : undefined);
  }
  const linked = new Set(s.purchases.map(orderRefOf).filter(Boolean));
  const missing = s.orders.filter((o) => o.stoneCostMissing && !linked.has(o)).map((o) => o.src.row);
  if (missing.length)
    s.warnings.push({
      sheet: "pipeline",
      cell: `Y (${missing.length} wierszy)`,
      message: `koszt kamienia z FILTER (tylko Google) bez wartości i bez dopasowanego zakupu – zwykle kamień klienta lub bez zakupu; sprawdź wiersze: ${missing.join(", ")}`,
    });
}

export function orderRefOf(p: StagedPurchase): StagedOrder | undefined {
  return (p as StagedPurchase & { orderRef?: StagedOrder }).orderRef;
}

/** Podsumowanie do raportu (bez danych osobowych: tylko liczby, adresy komórek i komunikaty). */
export function summarize(s: Staged) {
  return {
    sheets: s.sheets,
    counts: {
      klienci: s.clients.size,
      podwykonawcy: s.contractors.length,
      zlecenia: s.orders.length,
      zakupyKamieni: s.purchases.length,
      sprzedazeKamieni: s.purchases.filter((p) => p.sale).length,
      kamienieDoZlecen: s.purchases.filter((p) => p.stone.forOrder).length,
      produkty: s.products.length,
      ekspertyzy: s.appraisals.length,
      serwis: s.tickets.length,
      kosztyStale: s.fixedCosts.length,
      kamienieWSejfie: s.safeStones.length,
    },
    warnings: s.warnings,
    reconciliation: s.reconciliation,
  };
}
export type ImportSummary = ReturnType<typeof summarize>;
