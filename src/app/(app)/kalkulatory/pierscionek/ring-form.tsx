"use client";

import { SortableTable } from "@/components/sortable-table";
import { Select } from "@/components/listbox";
import { useActionState } from "react";
import { STONE_CATEGORIES, STONE_CATEGORY_LABELS } from "@/domain/pricing/margin";
import { formatNum, formatPct, formatPln } from "@/lib/format";
import { quoteRingAction, type RingQuoteState } from "../../actions";

const VARIANTS = [
  { value: "II", label: "II – pracownia, marża w surowcu" },
  { value: "workshop", label: "Pracownia – złoto ×1,5" },
  { value: "I", label: "I – marża 100% na całości" },
];

const RATING: Record<string, { label: string; cls: string }> = {
  reject: { label: "< 3 000 zł zysku – nie przyjmujemy / podnosimy cenę", cls: "bg-red-100 text-red-900" },
  standard: { label: "3 000–7 000 zł – standard", cls: "bg-stone-100 text-stone-900" },
  attractive: { label: "> 7 000 zł – atrakcyjne", cls: "bg-emerald-100 text-emerald-900" },
  high_value: { label: "> 20 000 zł – high-value", cls: "bg-emerald-200 text-emerald-950" },
};

function Field({ label, name, defaultValue, suffix }: { label: string; name: string; defaultValue?: string; suffix?: string }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-stone-600">{label}</span>
      <span className="flex items-center gap-1">
        <input
          name={name}
          defaultValue={defaultValue}
          inputMode="decimal"
          className="w-full rounded border border-line bg-white px-2 py-1.5 tabular-nums"
        />
        {suffix && <span className="text-xs text-stone-500">{suffix}</span>}
      </span>
    </label>
  );
}

function StoneFields({ prefix, title, defaultCategory }: { prefix: string; title: string; defaultCategory: string }) {
  return (
    <fieldset className="grid grid-cols-1 gap-3 rounded border border-stone-200 p-3 sm:grid-cols-3">
      <legend className="px-1 text-sm font-medium">{title}</legend>
      <label className="flex flex-col gap-1 text-sm">
        <span className="eyebrow">Kategoria</span>
        <Select
          name={`${prefix}Category`}
          label="Kategoria"
          defaultValue={defaultCategory}
          allowEmpty={false}
          options={STONE_CATEGORIES.map((c) => ({ value: c, label: STONE_CATEGORY_LABELS[c] }))}
        />
      </label>
      <Field label="Masa" name={`${prefix}Carat`} suffix="ct" />
      <Field label="Cena zakupu netto" name={`${prefix}PriceUsd`} suffix="USD" />
    </fieldset>
  );
}

export function RingQuoteForm({ clients }: { clients: { value: string; label: string }[] | null }) {
  const [state, action, pending] = useActionState<RingQuoteState, FormData>(quoteRingAction, {});
  const r = state.result;

  return (
    <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
      <form action={action} className="space-y-4 border border-line bg-white p-5">
        <label className="flex flex-col gap-1 text-sm">
          <span className="eyebrow">Wariant wyceny</span>
          <Select name="variant" label="Wariant wyceny" defaultValue="II" allowEmpty={false} options={VARIANTS.map((v) => ({ value: v.value, label: v.label }))} />
        </label>
        <StoneFields prefix="center" title="Kamień centralny" defaultCategory="natural" />
        <StoneFields prefix="side" title="Kamienie boczne" defaultCategory="melee_natural" />
        <fieldset className="grid grid-cols-2 gap-3 rounded border border-stone-200 p-3 sm:grid-cols-3">
          <legend className="px-1 text-sm font-medium">Metal i robocizna</legend>
          <Field label="Złoto 585" name="gold585Grams" suffix="g" />
          <Field label="Złoto 750" name="gold750Grams" suffix="g" />
          <Field label="Projekt + wydruk 3D" name="design" defaultValue="500" suffix="zł" />
          <Field label="Odlew" name="casting" defaultValue="100" suffix="zł" />
          <Field label="Oprawa + wykończenie" name="setting" defaultValue="700" suffix="zł" />
          <Field label="Rodowanie" name="rhodium" defaultValue="0" suffix="zł" />
        </fieldset>
        {clients && (
          <label className="flex flex-col gap-1 text-sm">
            <span className="eyebrow">Klient (opcjonalnie, do zapisu wyceny)</span>
            <Select name="clientId" label="Klient" options={clients} emptyLabel="– bez klienta –" />
          </label>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            disabled={pending}
            className="inline-flex items-center justify-center border border-taupe bg-taupe px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white transition-colors hover:border-ink hover:bg-ink disabled:opacity-50"
          >
            {pending ? "Liczę…" : "Policz wycenę"}
          </button>
          <button
            name="save"
            value="1"
            disabled={pending}
            className="inline-flex items-center justify-center border border-ink bg-transparent px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink transition-colors hover:bg-ink hover:text-white disabled:opacity-50"
          >
            Policz i zapisz z parametrami
          </button>
        </div>
      </form>

      <section className="space-y-3 border border-line bg-white p-5" aria-live="polite">
        <h2 className="text-xl text-ink">Wynik</h2>
        {state.error && <p className="border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{state.error}</p>}
        {!r && !state.error && <p className="text-sm text-stone-500">Uzupełnij dane i kliknij „Policz wycenę”.</p>}
        {r && (
          <>
            <SortableTable
              compact
              columns={[
                { key: "l", label: "Pozycja" },
                { key: "c", label: "Koszt", align: "right" },
                { key: "p", label: "W cenie", align: "right" },
              ]}
              rows={r.lines
                .filter((l) => Number(l.cost) !== 0)
                .map((l) => ({
                  id: l.label,
                  cells: [l.label, formatPln(l.cost), formatPln(l.price)],
                  keys: [l.label.toLocaleLowerCase("pl"), Number(l.cost), Number(l.price)],
                }))}
            />
            <dl className="grid grid-cols-2 gap-y-1 border-t border-stone-200 pt-2 text-sm">
              <dt>Koszty netto</dt>
              <dd className="text-right tabular-nums">{formatPln(r.costNet)}</dd>
              <dt>Cena netto</dt>
              <dd className="text-right tabular-nums">{formatPln(r.priceNet)}</dd>
              <dt className="font-semibold">Cena brutto</dt>
              <dd className="text-right text-lg font-semibold tabular-nums">{formatPln(r.priceGross)}</dd>
              <dt>Zysk netto</dt>
              <dd className="text-right tabular-nums">{formatPln(r.profitNet)}</dd>
              <dt>Marża (GM%)</dt>
              <dd className="text-right tabular-nums">{formatPct(r.grossMargin)}</dd>
            </dl>
            <p className={`rounded px-2 py-1 text-sm ${RATING[r.rating].cls}`}>{RATING[r.rating].label}</p>
            <p className="text-xs text-stone-500">
              Parametry: USD {formatNum(r.params.usdPln, 4)}, złoto czyste {formatPln(r.params.gold999PerGram)}/g
              (notowanie z {r.params.date}), reguły marży: {r.params.rules}.
            </p>
            {r.quoteId && <p className="border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">Wycena zapisana razem z parametrami z dnia wyceny.</p>}
          </>
        )}
      </section>
    </div>
  );
}
