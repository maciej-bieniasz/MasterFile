import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import {
  GitBranch,
  ShoppingCart,
  TrendingDown,
  Package,
  Diamond,
  FileSearch,
} from "lucide-react";

async function getStats() {
  const [pipeline, sales, expenses, stock, diamonds, appraisals] =
    await Promise.all([
      prisma.pipelineOrder.count(),
      prisma.sale.count(),
      prisma.expense.count(),
      prisma.stockItem.count(),
      prisma.diamondPrice.count(),
      prisma.appraisal.count(),
    ]);

  const totalRevenue = await prisma.sale.aggregate({
    _sum: { przychodNetto: true },
  });
  const totalExpenses = await prisma.expense.aggregate({
    _sum: { kwota: true },
    where: { kwota: { lt: 0 } },
  });
  const totalProfit = await prisma.sale.aggregate({
    _sum: { zysk: true },
  });

  return {
    pipeline,
    sales,
    expenses,
    stock,
    diamonds,
    appraisals,
    totalRevenue: totalRevenue._sum.przychodNetto ?? 0,
    totalExpenseAmt: Math.abs(totalExpenses._sum.kwota ?? 0),
    totalProfit: totalProfit._sum.zysk ?? 0,
  };
}

const statCards = [
  { label: "Zlecenia (pipeline)", key: "pipeline", icon: GitBranch, color: "text-blue-600", bg: "bg-blue-50" },
  { label: "Transakcje sprzedaży", key: "sales", icon: ShoppingCart, color: "text-green-600", bg: "bg-green-50" },
  { label: "Wpisy kosztów", key: "expenses", icon: TrendingDown, color: "text-red-600", bg: "bg-red-50" },
  { label: "Pozycje w magazynie", key: "stock", icon: Package, color: "text-purple-600", bg: "bg-purple-50" },
  { label: "Ceny diamentów", key: "diamonds", icon: Diamond, color: "text-cyan-600", bg: "bg-cyan-50" },
  { label: "Ekspertyzy", key: "appraisals", icon: FileSearch, color: "text-orange-600", bg: "bg-orange-50" },
];

export default async function DashboardPage() {
  const session = await auth();
  const stats = await getStats();

  const fmt = (n: number) =>
    new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN", maximumFractionDigits: 0 }).format(n);

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">
          Witaj, {session?.user?.name ?? session?.user?.email} 👋
        </h1>
        <p className="text-gray-500 mt-1">Przegląd systemu MasterFile</p>
      </div>

      {/* Revenue summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <p className="text-sm text-gray-500 mb-1">Przychód netto (łącznie)</p>
          <p className="text-2xl font-bold text-gray-900">{fmt(stats.totalRevenue)}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <p className="text-sm text-gray-500 mb-1">Koszty (łącznie)</p>
          <p className="text-2xl font-bold text-red-600">{fmt(stats.totalExpenseAmt)}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <p className="text-sm text-gray-500 mb-1">Zysk netto (łącznie)</p>
          <p className={`text-2xl font-bold ${stats.totalProfit >= 0 ? "text-green-600" : "text-red-600"}`}>
            {fmt(stats.totalProfit)}
          </p>
        </div>
      </div>

      {/* Module counters */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {statCards.map(({ label, key, icon: Icon, color, bg }) => (
          <div key={key} className="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4">
            <div className={`${bg} p-3 rounded-lg`}>
              <Icon className={`w-5 h-5 ${color}`} />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900">
                {stats[key as keyof typeof stats] as number}
              </p>
              <p className="text-xs text-gray-500 mt-0.5">{label}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
