import { Checkbox, FieldGrid, Fieldset, NumberField, SelectField, TextField } from "@/components/fields";
import type { products } from "@/db/schema";
import { PRODUCT_STATUS, options } from "@/lib/labels";

type Opt = { value: string; label: string }[];
export type ProductOptions = { collection: Opt; tier: Opt; goldColor: Opt; type: Opt };

export function ProductFields({ p, opts }: { p?: typeof products.$inferSelect | null; opts: ProductOptions }) {
  const link = p?.links.find((l) => l.label !== "Video 360")?.url;
  const link360 = p?.links.find((l) => l.label === "Video 360")?.url;
  return (
    <div className="space-y-4">
      <Fieldset legend="Produkt">
        <FieldGrid cols={3}>
          <TextField label="Nazwa" name="name" defaultValue={p?.name} required />
          <TextField label="Nazwa marketingowa" name="marketingName" defaultValue={p?.marketingName} />
          <TextField label="SKU" name="sku" defaultValue={p?.sku} />
          <SelectField label="Rodzaj" name="productType" options={opts.type} defaultValue={p?.productType} />
          <SelectField label="Kolekcja" name="collection" options={opts.collection} defaultValue={p?.collection} />
          <SelectField label="Półka cenowa" name="priceTier" options={opts.tier} defaultValue={p?.priceTier} />
          <SelectField label="Kolor złota" name="goldColor" options={opts.goldColor} defaultValue={p?.goldColor} />
          <TextField label="Rozmiar" name="size" defaultValue={p?.size} />
          <SelectField label="Status" name="status" options={options(PRODUCT_STATUS)} defaultValue={p?.status ?? "in_stock"} allowEmpty={false} />
        </FieldGrid>
      </Fieldset>
      <Fieldset legend="Złoto i cena">
        <FieldGrid cols={4}>
          <NumberField label="Masa złota 585" name="gold585Grams" defaultValue={p?.gold585Grams} suffix="g" />
          <NumberField label="Masa złota 750" name="gold750Grams" defaultValue={p?.gold750Grams} suffix="g" />
          <NumberField label="Marża sugerowana" name="targetMarginMultiplier" defaultValue={p?.targetMarginMultiplier} hint="mnożnik kosztu brutto, np. 2" />
          <NumberField label="Cena sprzedaży brutto" name="salePriceGross" defaultValue={p?.salePriceGross} suffix="zł" />
        </FieldGrid>
      </Fieldset>
      <Fieldset legend="Sklep internetowy">
        <FieldGrid cols={3}>
          <TextField label="Link do produktu" name="link" defaultValue={link} />
          <TextField label="Video 360" name="link360" defaultValue={link360} />
          <div className="flex items-end pb-2">
            <Checkbox label="Jest na stronie www" name="onWebsite" defaultChecked={p?.onWebsite} />
          </div>
        </FieldGrid>
      </Fieldset>
    </div>
  );
}
