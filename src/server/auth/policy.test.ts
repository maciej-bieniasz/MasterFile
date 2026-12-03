import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  ACTIONS,
  ALL_STAFF_PERMISSIONS,
  DEFAULT_STAFF_PERMISSIONS,
  PERMISSIONS,
  can,
  canExport,
  parsePermissions,
  seesAllOrders,
  type Action,
} from "./policy";

const ADMIN_ONLY: Action[] = ["rates.write", "margins.write", "settings.write", "import", "users.manage", "audit.read", "dictionaries.write"];
/** Polityka sprzed uprawnień per pracownik – obecni pracownicy mają zachować dokładnie ten dostęp. */
const OLD_STAFF_DENY = new Set<Action>([...ADMIN_ONLY, "finance.read", "finance.write", "export.finance", "portal.use"]);
const keys = PERMISSIONS.map((p) => p.key);
const staff = (permissions: readonly string[]) => ({ role: "staff" as const, permissions });

describe("uprawnienia", () => {
  it("admin: wszystko poza portalem podwykonawcy, niezależnie od listy uprawnień", () => {
    for (const a of ACTIONS) expect(can({ role: "admin", permissions: [] }, a), a).toBe(a !== "portal.use");
    expect(seesAllOrders({ role: "admin", permissions: [] })).toBe(true);
  });

  it("podwykonawca: tylko portal, nawet z zaznaczonymi uprawnieniami", () => {
    for (const a of ACTIONS) expect(can({ role: "contractor", permissions: keys }, a), a).toBe(a === "portal.use");
    expect(seesAllOrders({ role: "contractor", permissions: keys })).toBe(false);
  });

  it("obecny pracownik (pełny zestaw z migracji) ma dokładnie dotychczasowy dostęp", () => {
    for (const a of ACTIONS) expect(can(staff(ALL_STAFF_PERMISSIONS), a), a).toBe(!OLD_STAFF_DENY.has(a));
    expect(seesAllOrders(staff(ALL_STAFF_PERMISSIONS))).toBe(true);
  });

  it("nowy pracownik: tylko własne zlecenia, bez kwot", () => {
    const s = staff(DEFAULT_STAFF_PERMISSIONS);
    expect(can(s, "orders.read")).toBe(true);
    expect(can(s, "orders.write")).toBe(true);
    expect(seesAllOrders(s)).toBe(false);
    expect(can(s, "orders.finance")).toBe(false);
    expect(can(s, "clients.read")).toBe(false);
    expect(can(s, "finance.read")).toBe(false);
  });

  it("pracownik bez uprawnień nie może nic; brak użytkownika też nie", () => {
    for (const a of ACTIONS) expect(can(staff([]), a), a).toBe(false);
    expect(can(null, "orders.read")).toBe(false);
    expect(can(undefined, "orders.read")).toBe(false);
  });

  it("kwoty w zleceniach i finanse firmy to osobne uprawnienia", () => {
    expect(can(staff(["orders.own", "orders.finance"]), "orders.finance")).toBe(true);
    expect(can(staff(["orders.own", "orders.finance"]), "finance.read")).toBe(false);
    expect(can(staff(["finance"]), "finance.read")).toBe(true);
    expect(can(staff(["finance"]), "export.finance")).toBe(true);
    expect(can(staff(["finance"]), "orders.finance")).toBe(false);
  });

  it("property: żaden zestaw uprawnień nie daje pracownikowi akcji tylko dla admina ani portalu", () => {
    fc.assert(
      fc.property(fc.subarray(keys), (perms) => {
        for (const a of [...ADMIN_ONLY, "portal.use" as const]) expect(can(staff(perms), a)).toBe(false);
      }),
    );
  });

  it("property: więcej uprawnień nigdy nie odbiera dostępu (monotoniczność)", () => {
    fc.assert(
      fc.property(fc.subarray(keys), fc.subarray(keys), (a, b) => {
        for (const act of ACTIONS) if (can(staff(a), act)) expect(can(staff([...a, ...b]), act)).toBe(true);
      }),
    );
  });

  it("parsePermissions: tylko znane klucze, bez duplikatów; śmieci → pusta lista", () => {
    expect(parsePermissions(["orders.own", "orders.own", "hack", "finance"])).toEqual(["orders.own", "finance"]);
    expect(parsePermissions(null)).toEqual([]);
    expect(parsePermissions("orders.all")).toEqual(["orders.all"]);
    expect(parsePermissions([1, {}, "clients"])).toEqual(["clients"]);
  });

  it("eksport wymaga też dostępu do danego modułu (samo „eksport” nie wystarcza)", () => {
    const onlyExport = staff(["export"]);
    for (const typ of ["klienci", "zlecenia", "zakupy", "kamienie", "produkty", "pnl", "klient"]) expect(canExport(onlyExport, typ), typ).toBe(false);
    expect(canExport(staff(["export", "clients"]), "klienci")).toBe(true);
    expect(canExport(staff(["export", "clients"]), "klient")).toBe(true);
    expect(canExport(staff(["export", "orders.own"]), "zlecenia")).toBe(true);
    expect(canExport(staff(["export", "stones"]), "zakupy")).toBe(true);
    expect(canExport(staff(["export", "stones"]), "kamienie")).toBe(true);
    expect(canExport(staff(["export", "products"]), "produkty")).toBe(true);
    expect(canExport(staff(["export", "clients"]), "pnl")).toBe(false);
    expect(canExport(staff(["finance"]), "pnl")).toBe(true);
    expect(canExport(staff(keys), "nieznany")).toBe(false);
    for (const typ of ["klienci", "zlecenia", "zakupy", "kamienie", "produkty", "pnl", "klient"]) expect(canExport({ role: "admin", permissions: [] }, typ)).toBe(true);
    expect(canExport({ role: "contractor", permissions: keys }, "klienci")).toBe(false);
  });
});
