import type { BadgeColor } from "@/components/ui";

type Labels<K extends string> = Record<K, { label: string; color: BadgeColor }>;

export const ORDER_STATUS: Labels<"todo" | "in_production" | "to_ship" | "done" | "on_hold" | "cancelled"> = {
  todo: { label: "Do zrobienia", color: "gray" },
  in_production: { label: "W produkcji", color: "blue" },
  to_ship: { label: "Do wysłania", color: "violet" },
  done: { label: "Zrealizowane", color: "green" },
  on_hold: { label: "Wstrzymane", color: "amber" },
  cancelled: { label: "Anulowane", color: "red" },
};

export const STAGE_STATUS: Labels<"todo" | "in_progress" | "done" | "blocked" | "skipped"> = {
  todo: { label: "Do zrobienia", color: "gray" },
  in_progress: { label: "W trakcie", color: "blue" },
  done: { label: "Gotowe", color: "green" },
  blocked: { label: "Problem", color: "red" },
  skipped: { label: "Pominięte", color: "gray" },
};

export const PAYMENT_STATUS: Labels<"to_pay" | "settling" | "paid"> = {
  to_pay: { label: "Do zapłaty", color: "amber" },
  settling: { label: "W rozliczeniu", color: "blue" },
  paid: { label: "Zapłacone", color: "green" },
};

export const DELIVERY_STATUS: Labels<
  "awaiting_delivery" | "preparing" | "awaiting_shipping" | "to_hand_over" | "on_hold" | "done" | "returned" | "cancelled" | "replacement"
> = {
  awaiting_delivery: { label: "Oczekuje na dostawę", color: "amber" },
  preparing: { label: "W przygotowaniu", color: "blue" },
  awaiting_shipping: { label: "Oczekuje na wysyłkę", color: "blue" },
  to_hand_over: { label: "Do przekazania", color: "violet" },
  on_hold: { label: "Odłożone", color: "gray" },
  done: { label: "Zrealizowane", color: "green" },
  returned: { label: "Zwrot", color: "red" },
  cancelled: { label: "Anulowane", color: "red" },
  replacement: { label: "Wymiana", color: "amber" },
};

export const STONE_PURPOSE: Labels<"sale" | "order" | "internal" | "return" | "cancelled" | "replacement"> = {
  sale: { label: "Na sprzedaż", color: "green" },
  order: { label: "Do zlecenia", color: "blue" },
  internal: { label: "Na potrzeby firmy", color: "gray" },
  return: { label: "Zwrot", color: "red" },
  cancelled: { label: "Anulowany", color: "red" },
  replacement: { label: "Wymiana", color: "amber" },
};

export const STONE_LOCATION: Labels<"in_transit" | "safe" | "workshop" | "contractor" | "client" | "sold" | "returned"> = {
  in_transit: { label: "W drodze", color: "amber" },
  safe: { label: "Sejf", color: "green" },
  workshop: { label: "Pracownia", color: "blue" },
  contractor: { label: "U podwykonawcy", color: "violet" },
  client: { label: "U klienta", color: "gray" },
  sold: { label: "Sprzedany", color: "gray" },
  returned: { label: "Zwrócony", color: "red" },
};

export const PRODUCT_STATUS: Labels<"in_stock" | "reserved" | "sold"> = {
  in_stock: { label: "Na stanie", color: "green" },
  reserved: { label: "Zarezerwowane", color: "amber" },
  sold: { label: "Sprzedane", color: "gray" },
};

export const TICKET_STATUS: Labels<"todo" | "in_progress" | "done" | "on_hold" | "cancelled"> = {
  todo: { label: "Do zrobienia", color: "gray" },
  in_progress: { label: "W trakcie", color: "blue" },
  done: { label: "Gotowe", color: "green" },
  on_hold: { label: "Wstrzymane", color: "amber" },
  cancelled: { label: "Anulowane", color: "red" },
};

export const LEAD_STATUS: Labels<"new" | "contacted" | "quoted" | "won" | "lost"> = {
  new: { label: "Nowy", color: "blue" },
  contacted: { label: "Kontakt", color: "violet" },
  quoted: { label: "Wycena wysłana", color: "amber" },
  won: { label: "Wygrany", color: "green" },
  lost: { label: "Utracony", color: "gray" },
};

export const CURRENCIES = ["PLN", "USD", "EUR"] as const;

export const COST_LINE_LABELS: Record<string, string> = {
  main_stone: "Kamień główny",
  side_stones: "Kamienie boczne",
  metal: "Metal",
  design: "Projekt",
  print3d: "Wydruk 3D",
  casting: "Odlew",
  setting: "Oprawa",
  finishing: "Wykończenie",
  engraving: "Grawer",
  rhodium: "Rodowanie",
  certificate: "Certyfikat",
  shipping: "Wysyłka",
  warranty: "Gwarancja / serwis",
  other: "Inne",
};

export const options = <K extends string>(l: Labels<K>) =>
  (Object.keys(l) as K[]).map((k) => ({ value: k, label: l[k].label }));

export const recordOptions = (r: Record<string, string>) => Object.entries(r).map(([value, label]) => ({ value, label }));
