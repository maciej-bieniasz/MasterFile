import { defineConfig } from "drizzle-kit";

// Generowanie migracji nie wymaga połączenia z bazą (dialekt PostgreSQL).
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
});
