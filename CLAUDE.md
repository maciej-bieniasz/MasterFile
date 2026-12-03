@AGENTS.md

# Master File – zasady pracy

Aplikacja zastępuje arkusz „Diamond Appraiser Master File” (zlecenia pracowni, zakupy kamieni, wyceny, P&L).
**Poprawność danych jest priorytetem nr 1** – ważniejsza niż szybkość dostarczenia i wygląd.

## Stack

Next.js 16 (App Router) + React 19 + TypeScript (`strict`), Drizzle ORM + PostgreSQL
(lokalnie i w testach PGlite: `pglite://…`), Zod 4, decimal.js, Vitest 4, fast-check, ESLint 9. Menedżer: npm.

## Komendy (sprawdzone, działają w tym repo)

| Co | Komenda |
|---|---|
| Lint | `npm run lint` |
| Typecheck | `npm run typecheck` (`next typegen && tsc --noEmit`) |
| Testy | `npm test` |
| Testy + pokrycie (progi jak w CI) | `npm run test:coverage` |
| Wszystko naraz | `npm run check` |
| Jeden plik testów | `npx vitest run src/sciezka/plik.test.ts` |
| Nowa migracja | `npm run db:generate` (+ ręcznie `drizzle/down/<tag>.sql`) |

**Przed zakończeniem pracy uruchom `npm run lint`, `npm run typecheck` i `npm test`** (hook Stop robi to też automatycznie).
Nie kończ, jeśli coś nie przechodzi – napraw albo jasno opisz, co nie działa i dlaczego.

## Testy

- Każda zmiana logiki = testy w tym samym commicie. **Bugfix zaczyna się od testu, który odtwarza błąd** (najpierw czerwony, potem poprawka).
- Testuj przypadki brzegowe: `null`/`undefined`, puste napisy i listy, duplikaty, zaokrąglenia (grosze, ct, gramy),
  strefy czasowe (daty to `YYYY-MM-DD` w czasie Europe/Warsaw; uważaj na `new Date()` i UTC), bardzo duże wartości.
- Logika danych (wyceny, marże, przeliczenia walut i metali, import, statusy) dostaje też **testy property-based z `fast-check`**
  (np. „suma składników = total”, „przeliczenie tam i z powrotem nie gubi grosza”, „kolejność nie zmienia wyniku”).
- Testy bazy: `createDb("pglite://memory")` + `migrate()` – nigdy na `.data/`.
- **Nie osłabiaj ani nie usuwaj testów, żeby przeszły.** Nie obniżaj progów pokrycia w `vitest.config.mts`
  (można je tylko podnosić). Nie dodawaj `.skip`/`.only` do commitów.

## Dane i walidacja

- **Walidacja schematem Zod na każdej granicy systemu**: server actions i formularze (`src/server/forms.ts`),
  route handlery API, import arkusza, odpowiedzi NBP. Nie ufaj danym z `FormData`, URL ani plików.
- **Pieniądze: `decimal.js` w logice, `numeric` w bazie, string na granicach. Nigdy `float`/`Number` do kwot**
  (żadnego `Number(a) - Number(b)`, `parseFloat`, `toFixed` na wyniku arytmetyki liczb JS). To samo dotyczy mas (ct, g) i kursów.
- **Ograniczenia w bazie** dla każdej reguły, którą da się wyrazić: `NOT NULL`, `UNIQUE`, `CHECK` (np. kwoty ≥ 0,
  VAT 0–1, próba ∈ {585, 750, 950}), klucze obce. Walidacja w aplikacji nie zastępuje ograniczeń w bazie.
- Operacje wieloetapowe (np. numeracja zleceń, import) w jednej transakcji; uważaj na wyścigi read-modify-write.

## Migracje

- `npm run db:generate` tworzy migrację; **zapisz cały plik (z ewentualnym uzupełnieniem danych) zanim serwer dev go zobaczy** –
  `next dev` wykonuje nowe migracje automatycznie i drugi raz już ich nie uruchomi.
- **Każda nowa migracja ma plik „w dół”** `drizzle/down/<tag>.sql`; `src/db/migrations.test.ts` sprawdza cykl
  w górę → w dół → w górę i odrzuca migracje bez pliku „w dół”.
- Nie edytuj migracji, które już zostały wykonane – dodaj nową.

## Czego nie robić

- Nie czytaj, nie zapisuj i nie commituj `.data/` (baza z prawdziwymi danymi klientów), `.env.local`, plików `*.xlsx`.
- Nie modyfikuj arkusza Google – jest tylko źródłem do odczytu.
- Nie kopiuj danych osobowych klientów do kodu, testów, fixture'ów ani opisów PR (używaj danych zmyślonych).

## Lista zadań (ZADANIA.md) i praca w kilku terminalach

- `ZADANIA.md` to wspólna lista zadań. Jedna sesja robi zmiany w kodzie, inne mogą tylko dopisywać zadania.
- Plik jest lokalny, poza gitem (`.gitignore`): ta sama lista niezależnie od gałęzi; nie commituj go i nie dodawaj z powrotem do repozytorium.
- Sesja dopisująca: nowe zadanie jako `- [ ] …` na końcu sekcji „Do zrobienia”; nie zmienia kodu, nie uruchamia serwera.
- Sesja robiąca zmiany: bierze pierwsze zadanie, oznacza `[~]`, po zakończeniu `[x]` + data i przenosi do „Zrobione”.
- Zawsze edytuj pojedyncze linie tego pliku (nigdy nie zapisuj go w całości) – druga sesja mogła coś dopisać.

## Merge (bez technicznej ochrony gałęzi – repo prywatne na darmowym koncie)

- Zmiany trafiają do `main` i `feature/nowa-aplikacja` **tylko przez PR i tylko po zielonym CI** na ostatnim commicie PR
  (`gh pr checks <nr>` albo API `commits/<sha>/check-runs`). Nigdy bezpośredni push z niesprawdzonym kodem, nigdy `--force`.
- Merge jako fast-forward (`git push origin <gałąź>:<baza>` po `git merge-base --is-ancestor`) – bez commitu scalającego.
- CI uruchamia się też po wypchnięciu na `main` i `feature/nowa-aplikacja`: czerwony wynik po merge = natychmiastowa poprawka.

## Przegląd

Po zmianach w logice danych uruchom subagenta **data-reviewer** (`.claude/agents/data-reviewer.md`) na swoim diffie.
