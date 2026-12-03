import { Text, View } from "@react-pdf/renderer";
import { getDb } from "@/db/client";
import { APPRAISAL_FACTORS, type AppraisalFactor } from "@/domain/pricing";
import { formatDate, formatNum, formatPln } from "@/lib/format";
import { audit } from "@/server/audit";
import { currentUser } from "@/server/auth/dal";
import { can, seesClients } from "@/server/auth/policy";
import { KV, pdfResponse, renderPdf, s, Shell } from "@/server/pdf/documents";
import { getAppraisal, type AppraisalInputs, type AppraisalResultJson } from "@/server/services";

export async function GET(_req: Request, ctx: RouteContext<"/api/pdf/ekspertyza/[id]">) {
  const { id } = await ctx.params;
  const user = await currentUser();
  if (!user || !can(user, "appraisals.read")) return new Response("Brak dostępu", { status: 403 });
  const { db } = await getDb();
  const data = await getAppraisal(db, id, { client: seesClients(user) });
  if (!data) return new Response("Nie znaleziono", { status: 404 });
  const { a } = data;
  const i = a.inputs as Partial<AppraisalInputs>;
  const r = a.result as AppraisalResultJson;
  const factors = Object.entries(i.adjustments ?? {}).filter(([, v]) => v && v !== "0");
  const metal = [
    Number(i.gold585Grams) ? `złoto 585: ${formatNum(i.gold585Grams)} g` : null,
    Number(i.gold750Grams) ? `złoto 750: ${formatNum(i.gold750Grams)} g` : null,
    Number(i.platinum950Grams) ? `platyna 950: ${formatNum(i.platinum950Grams)} g` : null,
  ].filter(Boolean);

  const buf = await renderPdf(
    <Shell title={`Ekspertyza nr ${a.number}`} subtitle={`z dnia ${formatDate(a.appraisalDate)}`} footer="Wycena sporządzona na podstawie oględzin i notowań rynkowych z dnia ekspertyzy">
      <Text style={s.h2}>Zleceniodawca</Text>
      {/* Bez dostępu do klientów: wyraźna informacja zamiast „–” (które wyglądałoby jak ekspertyza bez zleceniodawcy). */}
      <KV items={[["Imię i nazwisko / firma", seesClients(user) ? (data.client?.name ?? "–") : "dane zleceniodawcy niedostępne (brak uprawnienia „Klienci i leady”)"]]} />
      <Text style={s.h2}>Przedmiot ekspertyzy</Text>
      <KV
        items={[
          ["Rodzaj wyrobu", a.itemType],
          ["Opis", a.description],
          ["Kamienie", i.stonesDescription],
          ["Metal", metal.join(", ") || null],
        ]}
      />
      {factors.length > 0 && (
        <>
          <Text style={s.h2}>Czynniki wpływające na wartość</Text>
          <KV items={factors.map(([k, v]) => [APPRAISAL_FACTORS[k as AppraisalFactor] ?? k, `${formatNum(v, 0)}%`])} />
        </>
      )}
      <View style={s.box} wrap={false}>
        <Text style={s.small}>Wartość rynkowa przedmiotu</Text>
        <Text style={s.big}>{formatPln(a.finalValue ?? r.marketValue)}</Text>
      </View>
      <Text style={s.h2}>Wartości pomocnicze</Text>
      <KV
        items={[
          ["Wartość komisowa", formatPln(r.commissionValue)],
          ["Wartość lombardowa", `${formatPln(r.pawnMin)} – ${formatPln(r.pawnMax)}`],
          ["Wartość odtworzeniowa", formatPln(r.replacementValue)],
        ]}
      />
      {data.snapshot && (
        <Text style={[s.small, { marginTop: 12 }]}>
          Notowania z {formatDate(data.snapshot.createdAt.toISOString())}: kurs USD/PLN {formatNum(data.snapshot.snapshot.usdPln, 4)}, cena złota (próba 1000){" "}
          {formatPln(data.snapshot.snapshot.gold999PerGram)}/g (NBP).
        </Text>
      )}
      <View style={{ marginTop: 40, flexDirection: "row", justifyContent: "flex-end" }}>
        <View style={{ width: 180, borderTopWidth: 0.5, borderTopColor: "#78716c", paddingTop: 4 }}>
          <Text style={[s.small, { textAlign: "center" }]}>podpis rzeczoznawcy</Text>
        </View>
      </View>
    </Shell>,
  );
  await audit(db, { userId: user.id, entityType: "appraisal", entityId: id, action: "pdf" });
  return pdfResponse(buf, `ekspertyza-${a.number}.pdf`);
}
