/**
 * Polecenia administracyjne:
 *   npm run db:migrate   – migracje
 *   npm run db:seed      – dane startowe
 *   npm run nbp:sync     – pobranie kursów i ceny złota z NBP
 *   npm run import -- <plik.xlsx> [--zapisz] [--rok 2026]
 *                        – import eksportu arkusza; bez --zapisz tylko próba (raport)
 */
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { runImport } from "@/server/import/commit";
import { createDb } from "@/db/client";
import { seed } from "@/db/seed";
import { syncNbpRates } from "@/server/market/service";

async function main() {
  const cmd = process.argv[2];
  const h = await createDb();
  try {
    if (cmd === "migrate") {
      await h.migrate();
      console.log(`Migracje wykonane (${h.driver}).`);
    } else if (cmd === "seed") {
      await h.migrate();
      await seed(h.db);
      console.log("Dane startowe zapisane.");
    } else if (cmd === "nbp") {
      await h.migrate();
      const r = await syncNbpRates(h.db);
      for (const x of r) console.log(`${x.kind.padEnd(14)} ${x.value.padStart(10)}  (${x.date})`);
    } else if (cmd === "import") {
      const file = process.argv[3];
      if (!file) throw new Error("Podaj ścieżkę do pliku xlsx.");
      const yearArg = process.argv.indexOf("--rok");
      await h.migrate();
      await seed(h.db);
      const res = await runImport(
        h.db,
        { name: basename(file), data: readFileSync(file) },
        { mode: process.argv.includes("--zapisz") ? "commit" : "dry_run", year: yearArg > 0 ? Number(process.argv[yearArg + 1]) : undefined },
      );
      for (const s of res.summary.sheets) console.log(`${s.action.padEnd(8)} ${s.name}${s.rows !== undefined ? ` (${s.rows})` : ""}${s.reason ? ` – ${s.reason}` : ""}`);
      console.log("\nRekordy:", res.summary.counts);
      console.log(`\nOstrzeżenia (${res.summary.warnings.length}):`);
      for (const w of res.summary.warnings) console.log(`  ${w.sheet}!${w.cell ?? ""}  ${w.message}`);
      console.log("\nUzgodnienie:");
      for (const r of res.summary.reconciliation) console.log(`  ${r.label}: arkusz ${r.sheet} | aplikacja ${r.app}`);
      if (res.error) {
        console.error(`\n${res.error}`);
        process.exitCode = 1;
      } else console.log(res.mode === "commit" ? `\nZapisano: ${JSON.stringify(res.created)}` : "\nTo była próba. Aby zapisać: dodaj --zapisz.");
    } else {
      console.error("Użycie: tsx scripts/db.ts <migrate|seed|nbp|import>");
      process.exitCode = 1;
    }
  } finally {
    await h.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
