import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Minimalny obraz Dockera (docs/architektura.md, rozdz. 8).
  output: "standalone",
  // Sterowniki bazy ładowane w Node, bez bundlowania (PGlite zawiera WASM).
  serverExternalPackages: ["@electric-sql/pglite", "pg", "exceljs", "@react-pdf/renderer", "nodemailer"],
  // Migracje SQL czytane w czasie działania muszą trafić do obrazu standalone.
  outputFileTracingIncludes: { "/*": ["./drizzle/**/*", "./assets/fonts/**/*"] },
  // Aplikacja wewnętrzna: każda strona zależy od zalogowanego użytkownika, więc
  // renderujemy dynamicznie (bez Cache Components / prerenderingu).
  // Zdjęcia z telefonu i pliki STL (limit w aplikacji: 15 MB na plik).
  experimental: { serverActions: { bodySizeLimit: "32mb" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
