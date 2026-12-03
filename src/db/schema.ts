/**
 * Schemat bazy wg docs/architektura.md, rozdz. 2.
 * Kwoty: numeric(14,2) PLN, kursy numeric(14,4), masy numeric(10,3).
 * Wartości liczone (koszt PLN, GP, GM%…) zapisuje warstwa domenowa przy zapisie.
 */
import { sql } from "drizzle-orm";
import {
  check,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { PERMISSIONS } from "../server/auth/policy";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const deletedAt = () => timestamp("deleted_at", { withTimezone: true });
const money = (name: string) => numeric(name, { precision: 14, scale: 2 });
const rate = (name: string) => numeric(name, { precision: 14, scale: 4 });
const weight = (name: string) => numeric(name, { precision: 10, scale: 3 });
/** Źródło rekordu z importu arkusza: { sheet, row } (FR-102). */
const importSource = () => jsonb("import_source").$type<{ sheet: string; row: number; raw?: unknown }>();

/* ----------------------------- Słowniki ------------------------------ */

export const roleEnum = pgEnum("role", ["admin", "staff", "contractor"]);
export const clientTypeEnum = pgEnum("client_type", ["b2c", "b2b"]);
export const currencyEnum = pgEnum("currency", ["PLN", "USD", "EUR"]);
export const stoneKindEnum = pgEnum("stone_kind", [
  "natural",
  "lab",
  "fancy_natural",
  "fancy_lab",
  "melee_natural",
  "melee_lab",
  "gemstone_big_three",
  "gemstone",
]);
export const stonePurposeEnum = pgEnum("stone_purpose", [
  "sale",
  "order",
  "internal",
  "return",
  "cancelled",
  "replacement",
]);
export const stoneLocationEnum = pgEnum("stone_location", [
  "in_transit",
  "safe",
  "workshop",
  "contractor",
  "client",
  "sold",
  "returned",
]);
export const paymentStatusEnum = pgEnum("payment_status", ["to_pay", "settling", "paid"]);
export const deliveryStatusEnum = pgEnum("delivery_status", [
  "awaiting_delivery",
  "preparing",
  "awaiting_shipping",
  "to_hand_over",
  "on_hold",
  "done",
  "returned",
  "cancelled",
  "replacement",
]);
export const stageStatusEnum = pgEnum("stage_status", ["todo", "in_progress", "done", "blocked", "skipped"]);
export const orderStatusEnum = pgEnum("order_status", [
  "todo",
  "in_production",
  "to_ship",
  "done",
  "on_hold",
  "cancelled",
]);
export const productStatusEnum = pgEnum("product_status", ["in_stock", "reserved", "sold"]);
export const ticketStatusEnum = pgEnum("ticket_status", ["todo", "in_progress", "done", "on_hold", "cancelled"]);
export const rateSourceEnum = pgEnum("rate_source", ["NBP", "manual", "import"]);
export const costLineOwnerEnum = pgEnum("cost_line_owner", ["order", "product"]);

/** Słownik ogólny edytowalny przez admina (statusy opinii, typy zakupu, kolekcje, półki, typy usług, kody rozliczeń). */
export const dictionaries = pgTable(
  "dictionaries",
  {
    id: id(),
    kind: text("kind").notNull(),
    code: text("code").notNull(),
    label: text("label").notNull(),
    description: text("description"),
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
  },
  (t) => [uniqueIndex("dictionaries_kind_code").on(t.kind, t.code)],
);

/** Etapy produkcji (konfigurowalna kolejność, FR-42). */
export const productionStages = pgTable("production_stages", {
  code: text("code").primaryKey(),
  label: text("label").notNull(),
  seq: integer("seq").notNull(),
  active: boolean("active").notNull().default(true),
});

/* --------------------------- Użytkownicy ----------------------------- */

export const users = pgTable(
  "users",
  {
    id: id(),
    email: text("email").notNull().unique(),
    name: text("name"),
    role: roleEnum("role").notNull().default("staff"),
    /** Uprawnienia pracownika (klucze z PERMISSIONS w server/auth/policy.ts); admin i podwykonawca ich nie używają. */
    permissions: text("permissions").array().notNull().default(sql`'{orders.own}'::text[]`),
    contractorId: uuid("contractor_id"),
    active: boolean("active").notNull().default(true),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("users_permissions_check", sql`${t.permissions} <@ ${sql.raw(`array[${PERMISSIONS.map((p) => `'${p.key}'`).join(", ")}]::text[]`)}`),
  ],
);

/* ----------------------- Dane podstawowe (FR-01..04) ------------------ */

export const clients = pgTable(
  "clients",
  {
    id: id(),
    type: clientTypeEnum("type").notNull().default("b2c"),
    name: text("name").notNull(),
    email: text("email"),
    phone: text("phone"),
    taxId: text("tax_id"),
    source: text("source"),
    marketingConsent: boolean("marketing_consent").notNull().default(false),
    notes: text("notes"),
    /** Klucz deduplikacji: nazwa bez wielkości liter, znaków diakrytycznych i spacji. */
    normalizedName: text("normalized_name").notNull(),
    anonymizedAt: timestamp("anonymized_at", { withTimezone: true }),
    importSource: importSource(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    index("clients_normalized_name").on(t.normalizedName),
    index("clients_email").on(t.email),
    index("clients_phone").on(t.phone),
  ],
);

export const suppliers = pgTable(
  "suppliers",
  {
    id: id(),
    name: text("name").notNull().unique(),
    defaultCurrency: currencyEnum("default_currency").notNull().default("USD"),
    defaultShippingFee: money("default_shipping_fee"),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("suppliers_default_shipping_fee_check", sql`${t.defaultShippingFee} >= 0`),
  ],
);

export const contractors = pgTable("contractors", {
  id: id(),
  name: text("name").notNull(),
  /** Kody etapów produkcji, które wykonuje. */
  specialties: text("specialties").array().notNull().default(sql`'{}'::text[]`),
  contact: text("contact"),
  /** Stawki: widoczne wyłącznie dla admina. */
  rates: jsonb("rates"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/* ---------------------- Parametry i reguły (FR-10..23) --------------- */

export const marketRates = pgTable(
  "market_rates",
  {
    id: id(),
    /** FX_USD, FX_EUR, XAU_999_PLN_G, XPT_999_PLN_G… */
    kind: text("kind").notNull(),
    rateDate: date("rate_date").notNull(),
    value: numeric("value", { precision: 14, scale: 4 }).notNull(),
    source: rateSourceEnum("source").notNull(),
    note: text("note"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
    createdBy: uuid("created_by"),
  },
  (t) => [
    uniqueIndex("market_rates_kind_date_source").on(t.kind, t.rateDate, t.source),
    check("market_rates_value_check", sql`${t.value} > 0`),
  ],
);

export const marginRuleSets = pgTable("margin_rule_sets", {
  id: id(),
  version: text("version").notNull().unique(),
  validFrom: date("valid_from").notNull(),
  note: text("note"),
  createdAt: createdAt(),
});

export const marginRules = pgTable(
  "margin_rules",
  {
    id: id(),
    ruleSetId: uuid("rule_set_id")
      .notNull()
      .references(() => marginRuleSets.id, { onDelete: "cascade" }),
    category: stoneKindEnum("category").notNull(),
    caratFrom: numeric("carat_from", { precision: 10, scale: 4 }),
    caratTo: numeric("carat_to", { precision: 10, scale: 4 }),
    multiplier: rate("multiplier").notNull(),
    multiplierB2b1to10: rate("multiplier_b2b_1_10"),
    multiplierB2b11to50: rate("multiplier_b2b_11_50"),
    multiplierB2b51plus: rate("multiplier_b2b_51_plus"),
  },
  (t) => [
    check("margin_rules_values_check", sql`${t.multiplier} > 0 and ${t.multiplierB2b1to10} > 0 and ${t.multiplierB2b11to50} > 0 and ${t.multiplierB2b51plus} > 0 and ${t.caratFrom} >= 0 and ${t.caratTo} >= 0 and ${t.caratFrom} <= ${t.caratTo}`),
  ],
);

/** Migawka parametrów użytych w wyliczeniu (FR-13). */
export const calcSnapshots = pgTable("calc_snapshots", {
  id: id(),
  /** { usdPln, eurPln, gold999PerGram, platinum999PerGram?, vatRate } + daty i źródła. */
  rates: jsonb("rates").notNull(),
  settings: jsonb("settings").notNull(),
  marginRuleSetId: uuid("margin_rule_set_id").references(() => marginRuleSets.id),
  createdAt: createdAt(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updatedAt(),
  updatedBy: uuid("updated_by"),
});

/* --------------------- Kamienie i zakupy (FR-30..36) ----------------- */

export const stonePurchases = pgTable(
  "stone_purchases",
  {
    id: id(),
    supplierId: uuid("supplier_id").references(() => suppliers.id),
    supplierOrderNo: text("supplier_order_no"),
    purchaseDate: date("purchase_date"),
    currency: currencyEnum("currency").notNull(),
    price: money("price").notNull(),
    shippingFee: money("shipping_fee").notNull().default("0"),
    fxRate: rate("fx_rate").notNull(),
    fxSource: rateSourceEnum("fx_source").notNull(),
    costPln: money("cost_pln").notNull(),
    paymentStatus: paymentStatusEnum("payment_status"),
    paymentAccount: text("payment_account"),
    deliveryStatus: deliveryStatusEnum("delivery_status"),
    settlementCode: text("settlement_code"),
    /** [{ type: "proforma" | "invoice", number }] */
    documents: jsonb("documents").$type<{ type: string; number: string }[]>().notNull().default([]),
    notes: text("notes"),
    importSource: importSource(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    check("stone_purchases_amounts_check", sql`${t.price} >= 0 and ${t.shippingFee} >= 0 and ${t.costPln} >= 0`),
    check("stone_purchases_fx_rate_check", sql`${t.fxRate} > 0`),
  ],
);

export const workshopOrders = pgTable(
  "workshop_orders",
  {
    id: id(),
    number: text("number").notNull().unique(),
    /**
     * Projektant zlecenia (konto pracownika; kolumna w bazie: owner_id). Pracownik z „własnymi zleceniami”
     * widzi zlecenia, w których jest projektantem albo setterem.
     */
    ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
    /** Setter zlecenia (konto pracownika) – razem z projektantem decyduje, kto widzi zlecenie. */
    setterId: uuid("setter_id").references(() => users.id, { onDelete: "set null" }),
    /** Numer referencyjny projektu (arkusz pipeline!G „Google Drive #”). */
    referenceNo: text("reference_no"),
    /** Numer zamówienia z arkusza (pipeline!H, np. „01/02/2026” = 1. zamówienie w lutym 2026). */
    orderNo: text("order_no"),
    clientId: uuid("client_id").references(() => clients.id),
    orderDate: date("order_date"),
    deadline: date("deadline"),
    priority: text("priority"),
    purchaseType: text("purchase_type"),
    highPotential: boolean("high_potential"),
    status: orderStatusEnum("status").notNull().default("todo"),
    /** 585 | 750 | 950 */
    alloy: integer("alloy"),
    goldColor: text("gold_color"),
    designDescription: text("design_description"),
    /** Specyfikacja techniczna widoczna dla podwykonawców: oprawa, łapki, rozmiar, komentarze. */
    spec: jsonb("spec").$type<Record<string, string | null>>().notNull().default({}),
    mainStoneDescription: text("main_stone_description"),
    mainStoneCarat: weight("main_stone_carat"),
    sideStonesDescription: text("side_stones_description"),
    sideStonesCarat: weight("side_stones_carat"),
    certificate: text("certificate"),
    clientSuppliedMetal: boolean("client_supplied_metal").notNull().default(false),
    castingGrams: weight("casting_grams"),
    finishedGrams: weight("finished_grams"),
    weightNote: text("weight_note"),
    metalCost: money("metal_cost"),
    totalCostNet: money("total_cost_net"),
    revenueNet: money("revenue_net"),
    vatRate: numeric("vat_rate", { precision: 5, scale: 4 }).notNull().default("0.23"),
    grossProfit: money("gross_profit"),
    grossMargin: numeric("gross_margin", { precision: 8, scale: 6 }),
    invoices: jsonb("invoices").$type<{ type: string; number: string }[]>().notNull().default([]),
    completedAt: date("completed_at"),
    reviewStatus: text("review_status"),
    driveUrl: text("drive_url"),
    internalNotes: text("internal_notes"),
    snapshotId: uuid("snapshot_id").references(() => calcSnapshots.id),
    importSource: importSource(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    index("workshop_orders_client").on(t.clientId),
    index("workshop_orders_owner").on(t.ownerId),
    index("workshop_orders_status").on(t.status),
    check("workshop_orders_alloy_check", sql`${t.alloy} in (585, 750, 950)`),
    check("workshop_orders_vat_rate_check", sql`${t.vatRate} between 0 and 1`),
    check("workshop_orders_weights_check", sql`${t.mainStoneCarat} >= 0 and ${t.sideStonesCarat} >= 0 and ${t.castingGrams} >= 0 and ${t.finishedGrams} >= 0`),
  ],
);

export const stones = pgTable(
  "stones",
  {
    id: id(),
    kind: stoneKindEnum("kind").notNull(),
    shape: text("shape"),
    carat: weight("carat"),
    pieces: integer("pieces").notNull().default(1),
    color: text("color"),
    clarity: text("clarity"),
    cut: text("cut"),
    polish: text("polish"),
    symmetry: text("symmetry"),
    fluorescence: text("fluorescence"),
    measurements: text("measurements"),
    lab: text("lab"),
    /** Numer certyfikatu znormalizowany (bez spacji, wielkie litery): unikalny, jeśli jest. */
    certificateNo: text("certificate_no").unique(),
    description: text("description"),
    purpose: stonePurposeEnum("purpose").notNull().default("sale"),
    location: stoneLocationEnum("location").notNull().default("in_transit"),
    clientOwned: boolean("client_owned").notNull().default(false),
    purchaseId: uuid("purchase_id").references(() => stonePurchases.id),
    /** Udział kamienia w koszcie zakupu (gdy zakup ma kilka kamieni). */
    costPln: money("cost_pln"),
    orderId: uuid("order_id").references(() => workshopOrders.id),
    productId: uuid("product_id"),
    importSource: importSource(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    index("stones_order").on(t.orderId),
    index("stones_purchase").on(t.purchaseId),
    check("stones_pieces_check", sql`${t.pieces} >= 1`),
    check("stones_amounts_check", sql`${t.carat} >= 0 and ${t.costPln} >= 0`),
  ],
);

export const stoneSales = pgTable(
  "stone_sales",
  {
    id: id(),
    stoneId: uuid("stone_id")
      .notNull()
      .references(() => stones.id),
    clientId: uuid("client_id").references(() => clients.id),
    saleDate: date("sale_date"),
    revenueNet: money("revenue_net").notNull(),
    vatRate: numeric("vat_rate", { precision: 5, scale: 4 }).notNull().default("0.23"),
    profit: money("profit"),
    settlementCode: text("settlement_code"),
    invoiceNo: text("invoice_no"),
    importSource: importSource(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("stone_sales_vat_rate_check", sql`${t.vatRate} between 0 and 1`),
  ],
);

/* ------------------------ Zlecenia pracowni (FR-40..53) -------------- */

export const orderStages = pgTable(
  "order_stages",
  {
    id: id(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => workshopOrders.id, { onDelete: "cascade" }),
    stage: text("stage")
      .notNull()
      .references(() => productionStages.code),
    seq: integer("seq").notNull(),
    contractorId: uuid("contractor_id").references(() => contractors.id),
    status: stageStatusEnum("status").notNull().default("todo"),
    dueDate: date("due_date"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    doneAt: timestamp("done_at", { withTimezone: true }),
    note: text("note"),
  },
  (t) => [index("order_stages_contractor").on(t.contractorId), index("order_stages_order").on(t.orderId)],
);

export const costLines = pgTable(
  "cost_lines",
  {
    id: id(),
    owner: costLineOwnerEnum("owner").notNull(),
    ownerId: uuid("owner_id").notNull(),
    type: text("type").notNull(),
    description: text("description"),
    amountNet: money("amount_net").notNull(),
    currency: currencyEnum("currency"),
    fxRate: rate("fx_rate"),
    stoneId: uuid("stone_id").references(() => stones.id),
    contractorId: uuid("contractor_id").references(() => contractors.id),
    /** Pozycja liczona automatycznie (kamień z magazynu, metal). */
    auto: boolean("auto").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index("cost_lines_owner").on(t.owner, t.ownerId),
    check("cost_lines_fx_rate_check", sql`${t.fxRate} > 0`),
  ],
);

/* ----------------------- Biżuteria na sprzedaż (FR-70..73) ----------- */

export const products = pgTable(
  "products",
  {
    id: id(),
    sku: text("sku").unique(),
    name: text("name").notNull(),
    marketingName: text("marketing_name"),
    productType: text("product_type"),
    collection: text("collection"),
    priceTier: text("price_tier"),
    goldColor: text("gold_color"),
    size: text("size"),
    gold585Grams: weight("gold_585_grams"),
    gold750Grams: weight("gold_750_grams"),
    onWebsite: boolean("on_website").notNull().default(false),
    links: jsonb("links").$type<{ label: string; url: string }[]>().notNull().default([]),
    status: productStatusEnum("status").notNull().default("in_stock"),
    soldToClientId: uuid("sold_to_client_id").references(() => clients.id),
    soldAt: date("sold_at"),
    salePriceGross: money("sale_price_gross"),
    targetMarginMultiplier: rate("target_margin_multiplier"),
    totalCostNet: money("total_cost_net"),
    snapshotId: uuid("snapshot_id").references(() => calcSnapshots.id),
    importSource: importSource(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    check("products_amounts_check", sql`${t.gold585Grams} >= 0 and ${t.gold750Grams} >= 0 and ${t.salePriceGross} >= 0 and ${t.targetMarginMultiplier} > 0`),
  ],
);

export const priceHistory = pgTable(
  "price_history",
  {
    id: id(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    priceGross: money("price_gross").notNull(),
    validFrom: date("valid_from").notNull(),
    reason: text("reason"),
  },
  (t) => [
    check("price_history_price_gross_check", sql`${t.priceGross} >= 0`),
  ],
);

/* ----------------------- Wyceny, ekspertyzy, serwis ------------------ */

export const quotes = pgTable("quotes", {
  id: id(),
  kind: text("kind").notNull(),
  clientId: uuid("client_id").references(() => clients.id),
  orderId: uuid("order_id").references(() => workshopOrders.id),
  inputs: jsonb("inputs").notNull(),
  result: jsonb("result").notNull(),
  snapshotId: uuid("snapshot_id")
    .notNull()
    .references(() => calcSnapshots.id),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: createdAt(),
});

export const appraisals = pgTable(
  "appraisals",
  {
    id: id(),
    number: text("number").notNull().unique(),
    clientId: uuid("client_id").references(() => clients.id),
    appraisalDate: date("appraisal_date"),
    itemType: text("item_type"),
    description: text("description"),
    inputs: jsonb("inputs").notNull().default({}),
    result: jsonb("result").notNull().default({}),
    finalValue: money("final_value"),
    finalValueReason: text("final_value_reason"),
    fee: money("fee"),
    snapshotId: uuid("snapshot_id").references(() => calcSnapshots.id),
    importSource: importSource(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    check("appraisals_amounts_check", sql`${t.finalValue} >= 0 and ${t.fee} >= 0`),
  ],
);

export const serviceTickets = pgTable(
  "service_tickets",
  {
    id: id(),
    clientId: uuid("client_id").references(() => clients.id),
    serviceType: text("service_type").notNull(),
    item: text("item"),
    priority: text("priority"),
    status: ticketStatusEnum("status").notNull().default("todo"),
    receivedAt: date("received_at"),
    deadline: date("deadline"),
    revenueNet: money("revenue_net"),
    payout: money("payout"),
    notes: text("notes"),
    importSource: importSource(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    check("service_tickets_payout_check", sql`${t.payout} >= 0`),
  ],
);

export const goldBuybacks = pgTable(
  "gold_buybacks",
  {
    id: id(),
    clientId: uuid("client_id").references(() => clients.id),
    buybackDate: date("buyback_date").notNull(),
    lines: jsonb("lines").$type<{ fineness: number; grams: string }[]>().notNull(),
    fineGrams: weight("fine_grams").notNull(),
    pricePerGram: money("price_per_gram").notNull(),
    buyRatio: rate("buy_ratio").notNull(),
    totalPaid: money("total_paid").notNull(),
    snapshotId: uuid("snapshot_id").references(() => calcSnapshots.id),
    createdAt: createdAt(),
  },
  (t) => [
    check("gold_buybacks_amounts_check", sql`${t.fineGrams} >= 0 and ${t.pricePerGram} >= 0 and ${t.buyRatio} >= 0 and ${t.totalPaid} >= 0`),
  ],
);

/* ----------------------------- Finanse ------------------------------- */

export const fixedCosts = pgTable(
  "fixed_costs",
  {
    id: id(),
    month: date("month").notNull(),
    category: text("category").notNull(),
    amountNet: money("amount_net").notNull(),
    vatRate: numeric("vat_rate", { precision: 5, scale: 4 }),
    description: text("description"),
    recurring: boolean("recurring").notNull().default(false),
    importSource: importSource(),
    createdAt: createdAt(),
  },
  (t) => [
    index("fixed_costs_month").on(t.month),
    check("fixed_costs_vat_rate_check", sql`${t.vatRate} between 0 and 1`),
  ],
);

export const manualPnlEntries = pgTable("manual_pnl_entries", {
  id: id(),
  month: date("month").notNull(),
  kind: text("kind").notNull(), // revenue | cost
  stream: text("stream").notNull(),
  amountNet: money("amount_net").notNull(),
  description: text("description"),
  createdAt: createdAt(),
});

/* -------------------------- Pliki, audyt, import --------------------- */

export const attachments = pgTable(
  "attachments",
  {
    id: id(),
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    storageKey: text("storage_key").notNull(),
    filename: text("filename").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    /** internal | contractor */
    visibility: text("visibility").notNull().default("internal"),
    uploadedBy: uuid("uploaded_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    index("attachments_entity").on(t.entityType, t.entityId),
    check("attachments_size_check", sql`${t.size} >= 0`),
  ],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    userId: uuid("user_id"),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    action: text("action").notNull(),
    diff: jsonb("diff"),
  },
  (t) => [index("audit_log_entity").on(t.entityType, t.entityId)],
);

export const importBatches = pgTable("import_batches", {
  id: id(),
  filename: text("filename").notNull(),
  fileHash: text("file_hash").notNull(),
  mode: text("mode").notNull(), // dry_run | commit
  status: text("status").notNull(),
  report: jsonb("report"),
  createdBy: uuid("created_by"),
  createdAt: createdAt(),
});

export const jobRuns = pgTable("job_runs", {
  id: id(),
  job: text("job").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  ok: boolean("ok"),
  message: text("message"),
});

/* --------------------------- Sesje i logowanie ------------------------ */

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 tokenu z ciasteczka (token w bazie nie jest przechowywany jawnie). */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    userAgent: text("user_agent"),
  },
  (t) => [index("sessions_user").on(t.userId)],
);

/** Jednorazowe linki logowania e-mail (magic link), ważne 15 minut. */
export const loginTokens = pgTable("login_tokens", {
  id: text("id").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/* ------------------------------- Leady -------------------------------- */

export const leads = pgTable("leads", {
  id: id(),
  name: text("name").notNull(),
  phone: text("phone"),
  email: text("email"),
  channel: text("channel"),
  need: text("need"),
  status: text("status").notNull().default("new"),
  clientId: uuid("client_id").references(() => clients.id),
  orderId: uuid("order_id").references(() => workshopOrders.id),
  notes: text("notes"),
  importSource: importSource(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: deletedAt(),
});
