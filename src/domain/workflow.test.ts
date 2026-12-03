import { describe, expect, it } from "vitest";
import { addDays, currentStage, deriveOrderStatus, orderNumber } from "./workflow";

const s = (stage: string, status: "todo" | "in_progress" | "done" | "blocked" | "skipped") => ({ stage, status });

describe("status zlecenia z etapów", () => {
  it("nic nie rozpoczęte → do zrobienia", () => {
    expect(deriveOrderStatus("todo", [s("design", "todo"), s("casting", "todo")])).toBe("todo");
  });
  it("coś w trakcie → w produkcji", () => {
    expect(deriveOrderStatus("todo", [s("design", "done"), s("casting", "todo")])).toBe("in_production");
    expect(deriveOrderStatus("todo", [s("design", "blocked")])).toBe("in_production");
  });
  it("wszystko poza wysyłką gotowe → do wysłania", () => {
    expect(deriveOrderStatus("in_production", [s("design", "done"), s("setting", "skipped"), s("shipping", "todo")])).toBe("to_ship");
  });
  it("wszystko gotowe → zrealizowane", () => {
    expect(deriveOrderStatus("to_ship", [s("design", "done"), s("shipping", "done")])).toBe("done");
  });
  it("wstrzymane i anulowane nie są nadpisywane", () => {
    expect(deriveOrderStatus("on_hold", [s("design", "done")])).toBe("on_hold");
    expect(deriveOrderStatus("cancelled", [s("design", "done")])).toBe("cancelled");
  });
  it("zlecenie z importu bez etapów zachowuje status zrealizowane", () => {
    expect(deriveOrderStatus("done", [])).toBe("done");
  });
});

describe("pomocnicze", () => {
  it("bieżący etap wg kolejności", () => {
    expect(
      currentStage([
        { seq: 20, status: "todo" as const, id: "b" },
        { seq: 10, status: "done" as const, id: "a" },
      ])?.id,
    ).toBe("b");
  });
  it("termin domyślny +35 dni (pipeline!W)", () => {
    expect(addDays("2026-02-17", 35)).toBe("2026-03-24");
  });
  it("numer zlecenia", () => {
    expect(orderNumber(2026, 7)).toBe("PR-2026-0007");
  });
});
