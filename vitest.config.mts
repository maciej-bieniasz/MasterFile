import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    environment: "node",
    // Testy bazy uruchamiają PGlite + migracje w każdym pliku; przy pomiarze pokrycia i obciążonej maszynie
    // pojedynczy test potrafi przekroczyć domyślne 5 s (import arkusza). Limit czasu, nie osłabienie asercji.
    testTimeout: 30_000,
    hookTimeout: 60_000,
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/**/*.d.ts"],
      reporter: ["text-summary", "json-summary", "json"],
      // Progi = pokrycie zmierzone 2026-12-03 zaokrąglone w dół do 5 pp (blokują spadek; podnosić wraz z testami).
      // Zmierzone: całość linie 23,2% / gałęzie 19,0% / funkcje 16,8%; src/domain 98,3% (gałęzie 82,1%); src/server 39,8%.
      thresholds: {
        lines: 20,
        statements: 20,
        branches: 15,
        functions: 15,
        "src/domain/**": { lines: 95, statements: 95, branches: 80, functions: 95 },
        "src/server/**": { lines: 35, statements: 35 },
      },
    },
  },
});
