import { Text, View } from "@react-pdf/renderer";
import { getDb } from "@/db/client";
import { formatDate, formatNum } from "@/lib/format";
import { STAGE_STATUS } from "@/lib/labels";
import { currentUser } from "@/server/auth/dal";
import { can } from "@/server/auth/policy";
import { dictionaryLabels } from "@/server/common";
import { getOrder, weightsOf } from "@/server/orders";
import { KV, pdfResponse, renderPdf, s, Shell } from "@/server/pdf/documents";
import { hasOrderAccess } from "@/server/order-access";

const ALLOY: Record<number, string> = { 585: "Złoto 585 (14K)", 750: "Złoto 750 (18K)", 950: "Platyna 950" };

/** Karta zlecenia dla pracowni i podwykonawców: wyłącznie dane techniczne, bez klienta i kwot. */
export async function GET(_req: Request, ctx: RouteContext<"/api/pdf/zlecenie/[id]">) {
  const { id } = await ctx.params;
  const user = await currentUser();
  if (!user || !can(user, "orders.read")) return new Response("Brak dostępu", { status: 403 });
  const { db } = await getDb();
  if (!(await hasOrderAccess(db, user, id))) return new Response("Nie znaleziono", { status: 404 });
  const data = await getOrder(db, id);
  if (!data) return new Response("Nie znaleziono", { status: 404 });
  const { o } = data;
  const colors = await dictionaryLabels(db, "gold_color");
  const spec = (o.spec ?? {}) as Record<string, string | null>;
  const w = weightsOf(o);

  const buf = await renderPdf(
    <Shell title={`Karta zlecenia ${o.number}`} subtitle={`zamówione ${formatDate(o.orderDate)} · termin ${formatDate(o.deadline)}`} footer="Dokument wewnętrzny pracowni">
      <Text style={s.h2}>Projekt</Text>
      <KV
        items={[
          ["Opis", o.designDescription],
          ["Stop", o.alloy ? ALLOY[o.alloy] : null],
          ["Kolor złota", o.goldColor ? (colors[o.goldColor] ?? o.goldColor) : null],
          ["Rozmiar", spec.size],
          ["Oprawa", spec.setting],
          ["Łapki", spec.prongs],
          ["Grawer", spec.engraving],
          ["Komentarze", spec.comments],
          ["Metal powierzony", o.clientSuppliedMetal ? "tak" : null],
        ]}
      />
      <Text style={s.h2}>Kamienie</Text>
      <KV
        items={[
          ["Kamień główny", [o.mainStoneDescription, o.mainStoneCarat && `${formatNum(o.mainStoneCarat)} ct`, o.certificate].filter(Boolean).join(" · ") || null],
          ["Kamienie boczne", [o.sideStonesDescription, o.sideStonesCarat && `${formatNum(o.sideStonesCarat)} ct`].filter(Boolean).join(" · ") || null],
          ...data.stones.map((st, i) => [`Z magazynu #${i + 1}`, [st.description, st.certificateNo].filter(Boolean).join(" · ")] as [string, string]),
        ]}
      />
      <Text style={s.h2}>Etapy</Text>
      {data.stages.map((st) => (
        <View key={st.st.id} style={s.row} wrap={false}>
          <Text style={{ width: "28%" }}>{st.label}</Text>
          <Text style={{ width: "30%" }}>{st.contractor ?? "pracownia"}</Text>
          <Text style={{ width: "20%" }}>{STAGE_STATUS[st.st.status].label}</Text>
          <Text style={{ width: "22%" }}>termin {formatDate(st.st.dueDate)}</Text>
        </View>
      ))}
      <Text style={s.h2}>Masy</Text>
      <KV
        items={[
          ["Masa odlewu", o.castingGrams ? `${formatNum(o.castingGrams)} g` : "……… g"],
          ["Masa gotowego wyrobu", o.finishedGrams ? `${formatNum(o.finishedGrams)} g` : "……… g"],
          ["Masa kamieni", `${formatNum(w.stonesGrams.toString(), 3)} g`],
          ["Uwagi", o.weightNote],
        ]}
      />
    </Shell>,
  );
  return pdfResponse(buf, `karta-${o.number}.pdf`);
}
