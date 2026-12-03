import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { FieldGrid, NumberField, SelectField, TextField } from "@/components/fields";
import { Badge, Card, DefinitionList, PageHeader } from "@/components/ui";
import { formatDate, formatNum } from "@/lib/format";
import { STAGE_STATUS } from "@/lib/labels";
import { requirePermission } from "@/server/auth/dal";
import { portalOrder } from "@/server/portal";
import { portalStageAction, portalUploadAction, portalWeightsAction } from "../actions";

const ALLOY: Record<number, string> = { 585: "Złoto 585", 750: "Złoto 750", 950: "Platyna 950" };
const SPEC_LABELS: Record<string, string> = { size: "Rozmiar", setting: "Oprawa", prongs: "Łapki", engraving: "Grawer", comments: "Komentarze" };
const STATUS_OPTIONS = (["todo", "in_progress", "done", "blocked"] as const).map((s) => ({ value: s, label: STAGE_STATUS[s].label }));

export default async function PortalOrderPage({ params }: PageProps<"/portal/[id]">) {
  const user = await requirePermission("portal.use");
  const { id } = await params;
  if (!user.contractorId) notFound();
  const { db } = await getDb();
  const data = await portalOrder(db, user.contractorId, id);
  if (!data) notFound();
  const { o } = data;
  const spec = (o.spec ?? {}) as Record<string, string | null>;

  return (
    <>
      <PageHeader title={`Zlecenie ${o.number}`} back={{ href: "/portal", label: "Moje zlecenia" }} />
      <div className="space-y-4">
        {data.stages.map((s) => (
          <Card key={s.st.id} title={<>Mój etap: {s.label} <Badge color={STAGE_STATUS[s.st.status].color}>{STAGE_STATUS[s.st.status].label}</Badge></>}>
            <p className="mb-2 text-sm text-stone-600">Termin: {formatDate(s.st.dueDate)}</p>
            <ActionForm action={portalStageAction.bind(null, o.id, s.st.id)} submitLabel="Zapisz status" className="space-y-2">
              <FieldGrid cols={2}>
                <SelectField label="Status" name="status" options={STATUS_OPTIONS} defaultValue={s.st.status === "skipped" ? "done" : s.st.status} allowEmpty={false} />
                <TextField label="Uwagi dla pracowni" name="note" defaultValue={s.st.note} />
              </FieldGrid>
            </ActionForm>
          </Card>
        ))}

        <Card title="Specyfikacja">
          <DefinitionList
            items={[
              ["Projekt", o.designDescription],
              ["Stop", o.alloy ? ALLOY[o.alloy] : null],
              ["Kolor złota", o.goldColor],
              ...Object.entries(SPEC_LABELS)
                .filter(([k]) => spec[k])
                .map(([k, label]) => [label, spec[k]] as [string, string | null]),
              ["Kamień główny", [o.mainStoneDescription, o.mainStoneCarat && `${formatNum(o.mainStoneCarat, 2)} ct`].filter(Boolean).join(" · ") || null],
              ["Kamienie boczne", [o.sideStonesDescription, o.sideStonesCarat && `${formatNum(o.sideStonesCarat, 2)} ct`].filter(Boolean).join(" · ") || null],
            ]}
          />
        </Card>

        <Card title="Masy">
          <ActionForm action={portalWeightsAction.bind(null, o.id)} submitLabel="Zapisz masy" className="space-y-2">
            <FieldGrid cols={2}>
              <NumberField label="Masa odlewu" name="castingGrams" defaultValue={o.castingGrams} suffix="g" />
              <NumberField label="Masa gotowego wyrobu (z kamieniami)" name="finishedGrams" defaultValue={o.finishedGrams} suffix="g" />
            </FieldGrid>
            <TextField label="Uwagi" name="weightNote" defaultValue={o.weightNote} />
          </ActionForm>
        </Card>

        <Card title="Pliki i zdjęcia">
          <ul className="space-y-1 text-sm">
            {data.files.map((f) => (
              <li key={f.id}>
                <a className="underline" href={`/api/pliki/${f.id}`} target="_blank" rel="noreferrer">
                  {f.filename}
                </a>
              </li>
            ))}
            {data.files.length === 0 && <li className="text-stone-500">Brak plików.</li>}
          </ul>
          <ActionForm action={portalUploadAction.bind(null, o.id)} submitLabel="Wyślij zdjęcia" className="mt-3 space-y-2">
            <input type="file" name="file" multiple accept="image/*,application/pdf,.stl" capture="environment" className="block w-full text-sm" />
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
