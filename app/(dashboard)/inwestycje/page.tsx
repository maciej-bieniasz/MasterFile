import { prisma } from "@/lib/prisma";

export default async function InwestycjePage() {
  const investments = await prisma.investment.findMany({ orderBy: { createdAt: "desc" } });

  const totalPln = investments.reduce((s, i) => s + (i.kwotaPln ?? 0), 0);

  const fmt = (n: number | null) =>
    n != null ? n.toLocaleString("pl-PL", { style: "currency", currency: "PLN", maximumFractionDigits: 0 }) : "—";

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Inwestycje</h1>
        <p className="text-gray-500 text-sm mt-0.5">{investments.length} pozycji</p>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-5 inline-flex items-center gap-3">
        <span className="text-sm text-gray-600">Łączna wartość inwestycji:</span>
        <span className="text-xl font-bold text-gray-900">{fmt(totalPln)}</span>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200 text-left">
              <th className="px-4 py-3 font-semibold text-gray-600">Nazwa</th>
              <th className="px-4 py-3 font-semibold text-gray-600">Kwota PLN</th>
              <th className="px-4 py-3 font-semibold text-gray-600">EUR</th>
              <th className="px-4 py-3 font-semibold text-gray-600">USD</th>
              <th className="px-4 py-3 font-semibold text-gray-600">Kategoria</th>
            </tr>
          </thead>
          <tbody>
            {investments.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-gray-400">Brak inwestycji</td></tr>
            )}
            {investments.map((inv) => (
              <tr key={inv.id} className="border-b border-gray-100 hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-gray-900">{inv.nazwa ?? "—"}</td>
                <td className="px-4 py-3 font-semibold text-gray-900">{fmt(inv.kwotaPln)}</td>
                <td className="px-4 py-3 text-gray-600">{inv.kwotaEur ? `€${inv.kwotaEur.toLocaleString()}` : "—"}</td>
                <td className="px-4 py-3 text-gray-600">{inv.kwotaUsd ? `$${inv.kwotaUsd.toLocaleString()}` : "—"}</td>
                <td className="px-4 py-3 text-gray-600">{inv.kategoria ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
