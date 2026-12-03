import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { ActionForm } from "@/components/action-form";
import { AttachmentsCard } from "@/components/attachments";
import { AuditTrail } from "@/components/audit-trail";
import { ButtonLink, Card, DefinitionList, PageHeader, Stat } from "@/components/ui";
import { formatDate, formatNum, formatPln } from "@/lib/format";
import { requirePermission } from "@/server/auth/dal";
import { can, seesClients } from "@/server/auth/policy";
import { clientOptions } from "@/server/clients";
import { getAppraisal, type AppraisalResultJson } from "@/server/services";
import { saveAppraisalAction } from "../actions";
import { AppraisalFields } from "../appraisal-fields";

export default async function AppraisalPage({ params }: PageProps<"/ekspertyzy/[id]">) {
  const user = await requirePermission("appraisals.read");
  const { id } = await params;
  const { db } = await getDb();
  const data = await getAppraisal(db, id, { client: seesClients(user) });
  if (!data) notFound();
  const { a } = data;
  const r = a.result as AppraisalResultJson;
  const write = can(user, "appraisals.write");
  const clients = await clientOptions(db, user);

  return (
    <>
      <PageHeader
        title={`Ekspertyza ${a.number}`}
        description={
          <>
            {formatDate(a.appraisalDate)}
            {seesClients(user) && <> · {data.client ? <Link className="underline" href={`/klienci/${data.client.id}`}>{data.client.name}</Link> : "bez klienta"}</>}
          </>
        }
        back={{ href: "/ekspertyzy", label: "Ekspertyzy" }}
        actions={<ButtonLink href={`/api/pdf/ekspertyza/${a.id}`} variant="primary">PDF ekspertyzy</ButtonLink>}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Wartość rynkowa" value={formatPln(r.marketValue)} />
        <Stat label="Na ekspertyzie" value={formatPln(a.finalValue)} hint={a.finalValueReason ?? undefined} />
        <Stat label="Komisowa" value={formatPln(r.commissionValue)} />
        <Stat label="Lombardowa" value={`${formatPln(r.pawnMin)} – ${formatPln(r.pawnMax)}`} />
        <Stat label="Odtworzeniowa" value={formatPln(r.replacementValue)} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <Card title="Dane i wycena">
          {write ? (
            <ActionForm action={saveAppraisalAction.bind(null, a.id)}>
              <AppraisalFields a={a} clients={clients} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="recalc" value="1" /> przelicz na bieżących kursach i cenach metali (domyślnie: z dnia ekspertyzy)
              </label>
            </ActionForm>
          ) : (
            <DefinitionList items={[["Wyrób", a.itemType], ["Opis", a.description]]} />
          )}
        </Card>
        <div className="space-y-4">
          <Card title="Składniki wyceny">
            <DefinitionList
              items={[
                ["Kamienie", formatPln(r.stonesValue)],
                ["Metal", formatPln(r.metalValue)],
                ["Koszt bazowy", formatPln(r.baseValue)],
                ["Korekty", formatPln(r.adjustmentsValue)],
              ]}
            />
            {data.snapshot && (
              <p className="mt-2 text-xs text-stone-500">
                Parametry z {formatDate(data.snapshot.createdAt.toISOString())}: USD {formatNum(data.snapshot.snapshot.usdPln, 4)}, złoto czyste{" "}
                {formatPln(data.snapshot.snapshot.gold999PerGram)}/g.
              </p>
            )}
          </Card>
          <AttachmentsCard entityType="appraisal" entityId={a.id} files={data.files} canWrite={write} title="Zdjęcia i certyfikaty" />
          {can(user, "audit.read") && <AuditTrail entityType="appraisal" entityId={a.id} />}
        </div>
      </div>
    </>
  );
}
