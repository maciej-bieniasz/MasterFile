"use client";

import { useState } from "react";
import type { Subscription, Supplier } from "@/app/generated/prisma/client";

type UserRow = { id: string; name: string | null; email: string; role: string; createdAt: Date };
type Tab = "uzytkownicy" | "subskrypcje" | "sprzedawcy";

export default function UstawieniaClient({
  users,
  subscriptions,
  suppliers,
}: {
  users: UserRow[];
  subscriptions: Subscription[];
  suppliers: Supplier[];
}) {
  const [tab, setTab] = useState<Tab>("uzytkownicy");
  const [newUser, setNewUser] = useState({ name: "", email: "", password: "", role: "user" });
  const [msg, setMsg] = useState("");

  async function createUser() {
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newUser),
    });
    if (res.ok) {
      setMsg("Użytkownik dodany. Odśwież stronę.");
      setNewUser({ name: "", email: "", password: "", role: "user" });
    } else {
      const err = await res.json();
      setMsg(err.error ?? "Błąd");
    }
  }

  const fmtDate = (d: Date) => new Date(d).toLocaleDateString("pl-PL");

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Ustawienia</h1>
      </div>

      <div className="flex gap-2 mb-6">
        {(["uzytkownicy", "subskrypcje", "sprzedawcy"] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === t ? "bg-blue-600 text-white" : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
            {t === "uzytkownicy" ? "Użytkownicy" : t === "subskrypcje" ? "Subskrypcje" : "Sprzedawcy"}
          </button>
        ))}
      </div>

      {tab === "uzytkownicy" && (
        <div className="space-y-6">
          {/* Add user */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Dodaj użytkownika</h2>
            <div className="grid grid-cols-2 gap-4">
              {(["name", "email", "password"] as const).map((key) => (
                <div key={key}>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    {key === "name" ? "Imię / Nazwa" : key === "email" ? "Email" : "Hasło"}
                  </label>
                  <input
                    type={key === "password" ? "password" : "text"}
                    value={newUser[key]}
                    onChange={(e) => setNewUser((u) => ({ ...u, [key]: e.target.value }))}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              ))}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Rola</label>
                <select value={newUser.role} onChange={(e) => setNewUser((u) => ({ ...u, role: e.target.value }))}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="user">User</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>
            {msg && <p className="mt-3 text-sm text-green-600">{msg}</p>}
            <button onClick={createUser} className="mt-4 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium">
              Dodaj użytkownika
            </button>
          </div>

          {/* Users list */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-left">
                  <th className="px-4 py-3 font-semibold text-gray-600">Nazwa</th>
                  <th className="px-4 py-3 font-semibold text-gray-600">Email</th>
                  <th className="px-4 py-3 font-semibold text-gray-600">Rola</th>
                  <th className="px-4 py-3 font-semibold text-gray-600">Data dodania</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">{u.name ?? "—"}</td>
                    <td className="px-4 py-3 text-gray-600">{u.email}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${u.role === "admin" ? "bg-purple-100 text-purple-700" : "bg-gray-100 text-gray-700"}`}>
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{fmtDate(u.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "subskrypcje" && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-left">
                <th className="px-4 py-3 font-semibold text-gray-600">Nazwa</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Od kiedy</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Okres</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Klucz/Kod</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Email</th>
              </tr>
            </thead>
            <tbody>
              {subscriptions.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-gray-400">Brak subskrypcji</td></tr>
              )}
              {subscriptions.map((s) => (
                <tr key={s.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{s.nazwa ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{s.odKiedy ? new Date(s.odKiedy).toLocaleDateString("pl-PL") : "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{s.naJakDlugo ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs font-mono">{s.klucz ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{s.email ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "sprzedawcy" && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-left">
                <th className="px-4 py-3 font-semibold text-gray-600">Nazwa</th>
                <th className="px-4 py-3 font-semibold text-gray-600">URL</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Kategoria</th>
                <th className="px-4 py-3 font-semibold text-gray-600">Uwagi</th>
              </tr>
            </thead>
            <tbody>
              {suppliers.length === 0 && (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-gray-400">Brak sprzedawców</td></tr>
              )}
              {suppliers.map((s) => (
                <tr key={s.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{s.nazwa ?? "—"}</td>
                  <td className="px-4 py-3 text-blue-600 text-xs">{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{s.url}</a> : "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{s.kategoria ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{s.uwagi ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
