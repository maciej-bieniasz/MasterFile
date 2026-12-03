/**
 * Kolumny miesięczne dla 2 serii o tej samej jednostce (jedna oś).
 * Zgodnie z zasadami wizualizacji: kolumny ≤ 24 px, zaokrąglony koniec 4 px przy wartości,
 * odstęp 2 px między kolumnami, legenda (2 serie), wartości w podpowiedzi po najechaniu,
 * tekst w kolorach tekstu (nie serii), siatka stonowana. Tabela pod wykresem = widok tabelaryczny.
 */
// Złoto i granat dopasowane do palety ekspert-diamentow.pl; para przechodzi walidator (CVD, kontrast, nasycenie).
const SERIES_COLORS = ["#b5852e", "#3f6aa8"];

const MONTHS = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];

const fmt = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 0 });
const short = (v: number) => (Math.abs(v) >= 1000 ? `${fmt.format(Math.round(v / 1000))} tys.` : fmt.format(v));

function niceMax(v: number) {
  if (v <= 0) return 1000;
  const p = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / p / (v / p > 5 ? 2 : 1)) * p * (v / p > 5 ? 2 : 1);
}

function bar(x: number, y0: number, w: number, h: number) {
  // Zaokrąglony koniec (4 px) przy wartości, kwadratowy przy linii bazowej.
  const r = Math.min(4, w / 2, Math.abs(h));
  if (h <= 0) return "";
  const top = y0 - h;
  return `M${x},${y0} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${y0} Z`;
}

export function MonthChart({ title, series }: { title: string; series: { label: string; values: number[] }[] }) {
  const W = 720;
  const H = 240;
  const pad = { l: 56, r: 8, t: 12, b: 28 };
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
  const plotH = H - pad.t - pad.b;
  const band = (W - pad.l - pad.r) / 12;
  const barW = Math.min(24, (band - 12) / series.length - 2);
  const y = (v: number) => pad.t + plotH - (Math.max(0, v) / max) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);

  return (
    <figure className="border border-line bg-white p-5">
      <figcaption className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="font-serif text-xl text-ink">{title}</span>
        <span className="flex gap-4 text-xs text-stone-600">
          {series.map((s, i) => (
            <span key={s.label} className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: SERIES_COLORS[i] }} />
              {s.label}
            </span>
          ))}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${title}: ${series.map((s) => s.label).join(", ")} w podziale na miesiące`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#e7e5e4" strokeWidth={1} />
            <text x={pad.l - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={10} fill="#78716c">
              {short(t)}
            </text>
          </g>
        ))}
        {MONTHS.map((m, i) => {
          const groupW = series.length * (barW + 2) - 2;
          const x0 = pad.l + i * band + (band - groupW) / 2;
          return (
            <g key={m} className="group">
              {/* Obszar trafienia większy niż kolumny */}
              <rect x={pad.l + i * band} y={pad.t} width={band} height={plotH} fill="transparent">
                <title>{`${m}: ${series.map((s) => `${s.label} ${fmt.format(s.values[i])} zł`).join(" · ")}`}</title>
              </rect>
              {series.map((s, j) => (
                <path key={s.label} d={bar(x0 + j * (barW + 2), y(0), barW, y(0) - y(s.values[i]))} fill={SERIES_COLORS[j]} className="pointer-events-none" />
              ))}
              <rect x={pad.l + i * band + 1} y={pad.t} width={band - 2} height={plotH} fill="#000" opacity={0} className="pointer-events-none group-hover:opacity-[0.04]" />
              <text x={pad.l + i * band + band / 2} y={H - 10} textAnchor="middle" fontSize={10} fill="#78716c">
                {m}
              </text>
            </g>
          );
        })}
        <line x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} stroke="#a8a29e" strokeWidth={1} />
      </svg>
    </figure>
  );
}
