import { Checkbox, FieldGrid, NumberField, SelectField, TextField } from "@/components/fields";
import type { stones } from "@/db/schema";
import { STONE_CATEGORIES, STONE_CATEGORY_LABELS } from "@/domain/pricing";
import { STONE_LOCATION, STONE_PURPOSE, options } from "@/lib/labels";

const SHAPES = ["Round", "Oval", "Emerald", "Princess", "Cushion", "Pear", "Marquise", "Radiant", "Asscher", "Heart", "Baguette"];

export function StoneFields({ s, prefix = "" }: { s?: typeof stones.$inferSelect | null; prefix?: string }) {
  const n = (k: string) => `${prefix}${k}`;
  return (
    <div className="space-y-3">
      <TextField
        label="Opis kamienia"
        name={n("description")}
        defaultValue={s?.description}
        hint="np. „Round VG EX VG 0.3ct M VS2 None” – puste parametry poniżej zostaną odczytane z opisu"
      />
      <FieldGrid cols={4}>
        <SelectField label="Rodzaj" name={n("kind")} allowEmpty={false} defaultValue={s?.kind ?? "natural"} options={STONE_CATEGORIES.map((c) => ({ value: c, label: STONE_CATEGORY_LABELS[c] }))} />
        <SelectField label="Szlif" name={n("shape")} defaultValue={s?.shape} options={SHAPES.map((x) => ({ value: x, label: x }))} />
        <NumberField label="Masa" name={n("carat")} defaultValue={s?.carat} suffix="ct" />
        <NumberField label="Sztuk" name={n("pieces")} defaultValue={s?.pieces ?? 1} />
        <TextField label="Barwa" name={n("color")} defaultValue={s?.color} />
        <TextField label="Czystość" name={n("clarity")} defaultValue={s?.clarity} />
        <TextField label="Cięcie" name={n("cut")} defaultValue={s?.cut} />
        <TextField label="Polerowanie / symetria" name={n("polishSymmetry")} defaultValue={[s?.polish, s?.symmetry].filter(Boolean).join(" / ") || null} />
        <TextField label="Fluorescencja" name={n("fluorescence")} defaultValue={s?.fluorescence} />
        <TextField label="Wymiary" name={n("measurements")} defaultValue={s?.measurements} />
        <TextField label="Laboratorium" name={n("lab")} defaultValue={s?.lab} placeholder="GIA, IGI, HRD…" />
        <TextField label="Nr certyfikatu" name={n("certificateNo")} defaultValue={s?.certificateNo} />
        <SelectField label="Przeznaczenie" name={n("purpose")} allowEmpty={false} defaultValue={s?.purpose ?? "sale"} options={options(STONE_PURPOSE)} />
        <SelectField label="Lokalizacja" name={n("location")} allowEmpty={false} defaultValue={s?.location ?? "in_transit"} options={options(STONE_LOCATION)} />
        <div className="flex items-end pb-2">
          <Checkbox label="Kamień klienta (bez kosztu)" name={n("clientOwned")} defaultChecked={s?.clientOwned} />
        </div>
      </FieldGrid>
    </div>
  );
}
