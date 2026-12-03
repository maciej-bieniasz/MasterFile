# Zadania

Zasady (dla wszystkich sesji):
- Nowe zadania dopisujemy NA KOŃCU sekcji „Do zrobienia” – nie przestawiamy i nie przepisujemy istniejących.
- Sesja, która robi zmiany, bierze PIERWSZE zadanie z „Do zrobienia”, oznacza je `[~]` (w toku),
  a po skończeniu `[x]` i przenosi do „Zrobione” z datą.
- Edytujemy tylko pojedyncze linie (nie zapisujemy całego pliku od nowa).

## Do zrobienia

- [~] Nowa aplikacja na produkcję: gałąź `main` na GitHubie i projekt Vercel „masterfile” to nadal STARA aplikacja (Next.js + Prisma + Turso). Przenieść nową aplikację na `main` (PR z feature/nowa-aplikacja i pozostałych gałęzi feature/*) i przełączyć Vercel/produkcję na nową wersję; wcześniej ustalić migrację danych z produkcyjnej bazy starej aplikacji (Turso) oraz zmienne środowiskowe. Stary lokalny folder MasterFile jest w Koszu (~/.Trash/MasterFile-stara-aplikacja, z .vercel i .env) – nie opróżniać Kosza, dopóki produkcja nie zostanie przełączona — W TOKU: decyzja Cloud Run + Neon (darmowo), dane z importu arkusza, najpierw podgląd; kod gotowy (gałąź feature/wdrozenie-cloud-run: /api/jobs/nbp, blokada migracji), czeka na kroki 1–6 użytkownika z docs/wdrozenie.md
- [ ] Walidacja Zod na pozostałych granicach: rok z URL (finanse/pnl, finanse/koszty, api/eksport) i z `fd.get("year")` w import/actions.ts; `pieces`, `repeatMonths`, `sortOrder` jako int w Zod (dziś Math.round(Number) po cichu zaokrągla „1.5” do 2); ustawienia/actions.ts:29 `Number(value) <= 0`
- [ ] Import: rok numeracji z `new Date().toISOString()` (UTC) w commit.ts:121 i :325 → todayIso() (Europe/Warsaw); `r.num` – napisy z separatorem tysięcy („1.234,56”) obcinane do „1.234”: odrzucać z ostrzeżeniem
- [ ] VAT 23% wpisany na sztywno (finance.ts:84, finanse/marze, serwis/actions, import) → jedna stała / netFromGross
- [ ] Walidacja zakresów w formularzach zgodna z CHECK (dziś błędna wartość daje komunikat z bazy): `optNonNeg`/`optPositive` w forms.ts dla kwot, mas i kursów (kamienie, dostawcy, zlecenia, portal, produkty, serwis, ekspertyzy, skup złota – tam migawka zapisuje się przed błędem); VAT kosztów stałych (finanse/actions.ts:17) przez optVatRate; kurs ręczny max 4 miejsca; formularz reguł marży: od ≤ do
- [ ] Import: wartości łamiące CHECK (ujemne masy/ceny, mnożnik 0, kurs zaokrąglony do 0 przy małym C i dużym D) → null + ostrzeżenie zamiast wycofania całego importu; najlepiej walidacja już w dry-run
- [ ] Sprawdzić stare dane wobec ograniczeń z 0005 (NOT VALID): zapytania liczące naruszenia, poprawa danych, potem migracja VALIDATE CONSTRAINT (do czasu poprawy edycja złego wiersza się nie zapisze)
- [ ] Dodatkowe ograniczenia do decyzji: workshop_orders.metal_cost ≥ 0, products.total_cost_net ≥ 0, gold_buybacks.buy_ratio w (0, 1], cost_lines: waluta ⇔ kurs; czy przychód serwisu może być ujemny (zwrot)?
- [ ] Wyświetlanie i eksport przez Number (format.ts, export.ts toNum, porównania zera na stronach) – niskie ryzyko, do decimal przy okazji
- [ ] Projekty: osobna zakładka „Projekty” (nr ref., nazwa, opis, link do Dysku, projektant); zlecenie wybiera projekt z listy; karta projektu pokazuje wszystkie zlecenia i klientów — WSTRZYMANE: projekt to NIE nr z kolumny G; czeka na opis, czym jest projekt i skąd go brać. Klient zawsze najpierw w zakładce Klienci (bez dodawania z formularza zlecenia)
- [ ] ZADANIA.md poza repozytorium: dopisać do .gitignore; plik jest dziś śledzony przez git, więc trzeba też `git rm --cached ZADANIA.md` (lokalny plik zostaje, terminale w tym samym folderze dalej go współdzielą)
- [ ] Pracownik – widok podstawowy: domyślnie tylko zakładka „Zlecenia pracowni”, reszty zakładek i informacji nie widzi; administrator zmienia dostęp każdego pracownika do każdej zakładki; w „Zleceniach pracowni” pracownik nie widzi żadnych danych klienta (zlecenie dalej powiązane z klientem). Część jest już zrobiona (uprawnienia per pracownik, checkboxy) – sprawdzić, czego brakuje; ustalić, co jest daną wrażliwą (np. nr zlecenia, nazwa projektu?)
- [ ] Testy do każdej nowej funkcji + merge do main tylko po zielonych testach: CI (ci.yml) już działa na PR – brakuje ochrony gałęzi main na GitHubie (wymagany zielony check CI, merge tylko przez PR). Na darmowym koncie ochrona gałęzi działa tylko w repo publicznym; repo prywatne wymaga GitHub Pro
- [ ] Wizualne odróżnienie administratora od pracownika: menu boczne (src/app/(app)/app-shell.tsx) w lekko innym kolorze dla admina i dla pracownika, spójnym z obecnym designem; do wyboru, która rola dostaje nowy odcień
- [ ] GitHub CLI (`gh`), żeby Claude sam otwierał PR i sprawdzał CI bez przeglądarki: `brew install gh`, logowanie robi użytkownik (`! gh auth login`, konto maciej-bieniasz); opcjonalnie zezwolenie na `gh` w .claude/settings.local.json

## Zrobione

- [x] 2026-12-03 Uprawnienia – dokończenie: opiekun istniejących zleceń z historii (migracja 0007; zlecenia z importu zostają bez opiekuna); lista klientów i karta kamienia tylko z widocznych zleceń; testy izolacji wszystkich akcji zleceń; formularze: brakujące pole (niezaznaczony checkbox, pole ukryte dla roli) nie wywraca walidacji, a edycja zlecenia nie czyści pól, których formularz nie pokazuje

- [x] 2026-12-03 Uprawnienia per pracownik (migracja 0006: obecni pracownicy bez zmian, nowi – tylko własne zlecenia), opiekun zlecenia, izolacja zleceń (listy, karta, PDF, pliki, eksport, pulpit), eksport wymaga dostępu do modułu, kamień przypinany tylko gdy wolny, checkboxy uprawnień w Użytkownikach; menu pracownika w wersji podstawowej bez Kamieni, Usług, Kalkulatorów i Administracji

- [x] 2026-12-03 Środowisko jakości: CLAUDE.md, hooki, data-reviewer, CI, cotygodniowe testy
- [x] 2026-12-03 Kod na GitHubie: gałąź feature/nowa-aplikacja
- [x] 2026-12-03 Kwoty bez float: netFromGross/moneyDiff/ratio w domain/decimal (testy + property), import, server actions, eksport P&L; VAT 0–1 w formularzach; zerowy kurs w imporcie; gałąź feature/kwoty-decimal

- [x] 2026-12-03 Ograniczenia CHECK w bazie (migracja 0005, NOT VALID, plik „w dół”, testy); kurs w imporcie 4 miejsca; rozdział kosztu zakupu bez ujemnych groszy (splitAmount) i w transakcji; reguły marży w transakcji; czytelny komunikat przy naruszeniu ograniczenia; gałąź feature/ograniczenia-bazy
