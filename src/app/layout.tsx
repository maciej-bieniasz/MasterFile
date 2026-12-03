import type { Metadata, Viewport } from "next";
import { Montserrat, Sorts_Mill_Goudy } from "next/font/google";
import "./globals.css";

// Fonty strony ekspert-diamentow.pl; next/font pobiera je przy buildzie i serwuje lokalnie.
const montserrat = Montserrat({ subsets: ["latin", "latin-ext"], variable: "--font-montserrat", display: "swap" });
const goudy = Sorts_Mill_Goudy({ subsets: ["latin", "latin-ext"], weight: "400", variable: "--font-goudy", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Master File – Ekspert Diamentów", template: "%s · Master File" },
  description: "Zlecenia pracowni, zakupy kamieni, wyceny i finanse",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#faf6f0" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: rozszerzenia przeglądarki (np. LanguageTool) dopisują atrybuty do <html>.
    <html lang="pl" className={`${montserrat.variable} ${goudy.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full bg-cream font-sans text-ink">{children}</body>
    </html>
  );
}
