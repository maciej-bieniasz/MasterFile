# Zadania

Zasady (dla wszystkich sesji):
- Nowe zadania dopisujemy NA KOŃCU sekcji „Do zrobienia” – nie przestawiamy i nie przepisujemy istniejących.
- Sesja, która robi zmiany, bierze PIERWSZE zadanie z „Do zrobienia”, oznacza je `[~]` (w toku),
  a po skończeniu `[x]` i przenosi do „Zrobione” z datą.
- Edytujemy tylko pojedyncze linie (nie zapisujemy całego pliku od nowa).

## Do zrobienia

- [ ] Projekty: osobna zakładka „Projekty” (nr ref., nazwa, opis, link do Dysku, projektant); zlecenie wybiera projekt z listy; karta projektu pokazuje wszystkie zlecenia i klientów — WSTRZYMANE: projekt to NIE nr z kolumny G; czeka na opis, czym jest projekt i skąd go brać. Klient zawsze najpierw w zakładce Klienci (bez dodawania z formularza zlecenia)
- [ ] Ograniczenia CHECK w bazie (kwoty ≥ 0, VAT 0–1, próba ∈ {585, 750, 950}), fx_rate > 0; ujednolicić skalę kursu: import liczy 6 miejsc, kolumna ma numeric(14,4) + migracja z plikiem „w dół”
- [ ] Przenieść logikę z gałęzi feature/uprawnienia (role pracowników, przypisywanie zadań) do nowej aplikacji
- [ ] Walidacja Zod na pozostałych granicach: rok z URL (finanse/pnl, finanse/koszty, api/eksport) i z `fd.get("year")` w import/actions.ts; `pieces`, `repeatMonths`, `sortOrder` jako int w Zod (dziś Math.round(Number) po cichu zaokrągla „1.5” do 2); ustawienia/actions.ts:29 `Number(value) <= 0`
- [ ] Import: rok numeracji z `new Date().toISOString()` (UTC) w commit.ts:121 i :325 → todayIso() (Europe/Warsaw); `r.num` – napisy z separatorem tysięcy („1.234,56”) obcinane do „1.234”: odrzucać z ostrzeżeniem
- [ ] VAT 23% wpisany na sztywno (finance.ts:84, finanse/marze, serwis/actions, import) → jedna stała / netFromGross
- [ ] Wyświetlanie i eksport przez Number (format.ts, export.ts toNum, porównania zera na stronach) – niskie ryzyko, do decimal przy okazji

## Zrobione

- [x] 2026-12-03 Środowisko jakości: CLAUDE.md, hooki, data-reviewer, CI, cotygodniowe testy
- [x] 2026-12-03 Kod na GitHubie: gałąź feature/nowa-aplikacja
- [x] 2026-12-03 Kwoty bez float: netFromGross/moneyDiff/ratio w domain/decimal (testy + property), import, server actions, eksport P&L; VAT 0–1 w formularzach; zerowy kurs w imporcie; gałąź feature/kwoty-decimal
