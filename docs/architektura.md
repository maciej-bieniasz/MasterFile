# Architektura aplikacji

> Etap 3. Podstawa: [analiza-excela.md](analiza-excela.md), [wymagania.md](wymagania.md). Stan na 2026-12-02. Dokument nie zawiera kodu, tylko decyzje i struktury.

## 1. Wymagania wiodące (drivers)

| Driver | Źródło | Konsekwencja architektoniczna |
|---|---|---|
| Mała skala (≤ 15 użytkowników, ~1 000 rekordów/rok) | NFR-01 | Jedna instancja, monolit, bez kolejek zewnętrznych i mikroserwisów |
| **0 zł, publicznie, w Google** | NFR-11 | Musi zmieścić się na **VM e2-micro (1 GB RAM)** razem z bazą: lekki runtime, brak Chromium, brak MinIO na VM |
| Lokalnie → chmura bez przeróbek | NFR-12 | Docker compose, 12-factor, PostgreSQL i S3 wymienne przez zmienne środowiskowe |
| Podwykonawcy bez wglądu w kwoty | FR-50/51, NFR-05 | Autoryzacja wierszy i pól na serwerze, osobne DTO dla roli „podwykonawca” |
| Poprawne, odtwarzalne wyliczenia | FR-13, FR-21, NFR-14 | Kalkulatory jako czysty moduł domenowy + snapshot parametrów w rekordzie + arytmetyka dziesiętna |
| Jednorazowy import z ryzykownego arkusza | FR-100…105 | Importer ze stagingiem, dry-run i raportem uzgodnienia |
| Utrzymanie przez jedną osobę | NFR-15 | Jeden język (TypeScript) od bazy po UI |

## 2. Model danych

### 2.1 Diagram encji

```mermaid
erDiagram
  USER ||--o| CONTRACTOR : "konto podwykonawcy"
  CLIENT ||--o{ WORKSHOP_ORDER : zamawia
  CLIENT ||--o{ STONE_SALE : kupuje
  CLIENT ||--o{ APPRAISAL : zleca
  CLIENT ||--o{ SERVICE_TICKET : zleca
  CLIENT ||--o{ GOLD_BUYBACK : sprzedaje
  CLIENT ||--o{ QUOTE : otrzymuje
  SUPPLIER ||--o{ STONE_PURCHASE : dostarcza
  STONE_PURCHASE ||--|{ STONE : zawiera
  STONE ||--o| STONE_SALE : "sprzedany luzem"
  STONE }o--o| WORKSHOP_ORDER : "użyty w"
  STONE }o--o| PRODUCT : "osadzony w"
  WORKSHOP_ORDER ||--|{ ORDER_STAGE : "etapy produkcji"
  CONTRACTOR ||--o{ ORDER_STAGE : wykonuje
  WORKSHOP_ORDER ||--o{ COST_LINE : koszty
  PRODUCT ||--o{ COST_LINE : koszty
  WORKSHOP_ORDER ||--o{ QUOTE : wyceny
  PRODUCT ||--o{ PRICE_HISTORY : ceny
  APPRAISAL ||--o{ APPRAISAL_ITEM : kamienie_i_metal
  CALC_SNAPSHOT ||--o{ WORKSHOP_ORDER : "parametry z dnia"
  CALC_SNAPSHOT ||--o{ QUOTE : ""
  CALC_SNAPSHOT ||--o{ APPRAISAL : ""
  CALC_SNAPSHOT ||--o{ PRODUCT : ""
  MARKET_RATE }o--|| CALC_SNAPSHOT : "źródło"
  MARGIN_RULE_SET ||--|{ MARGIN_RULE : zawiera
  MARGIN_RULE_SET ||--o{ CALC_SNAPSHOT : "wersja reguł"
  FIXED_COST }o--|| COST_CATEGORY : kategoria
  ATTACHMENT }o--|| ANY_ENTITY : "polimorficznie"
  AUDIT_LOG }o--|| ANY_ENTITY : "polimorficznie"
```

### 2.2 Encje i najważniejsze pola

| Encja | Kluczowe pola | Zastępuje w arkuszu |
|---|---|---|
| `user` | id, email, name, role (`admin`/`staff`/`contractor`), contractor_id?, active, last_login | – |
| `client` | id, type (B2C/B2B), name, email, phone, tax_id, source, marketing_consent, notes, anonymized_at | tekst „Client name / odbiorca / Client Name” w 4 zakładkach |
| `supplier` | id, name, default_currency, default_shipping_fee | lista walidacji Idex/Nivoda/… |
| `contractor` | id, name, specialties[], contact, rates (json, tylko admin), user_id? | `podwykonawcy`, listy Designer/Setter |
| `stone` | id, kind (natural/lab/melee_nat/melee_lab/gemstone), shape, carat, color, clarity, cut/polish/sym, fluo, measurements, lab, **certificate_no (unique, nullable)**, pieces (dla partii melee), location, purpose (sale/order/internal/return/cancelled/replacement), purchase_id?, order_id?, product_id?, client_owned (bool) | opis tekstowy „przedmiot zamówienia”, `sejf`, kolumny M/O/V pipeline |
| `stone_purchase` | id, supplier_id, supplier_order_no, date, currency, price, shipping_fee, fx_rate, fx_source, cost_pln (liczony), payment_status, payment_account, delivery_status, settlement_code, documents[] (typ+numer), notes | `sprzedaż 2025/2026`, `stan magazynowy` |
| `stone_sale` | id, stone_id, client_id, date, revenue_net, vat_rate, profit (liczony), settlement_code, invoice_no | kolumny J/K/T sprzedaży |
| `workshop_order` | id, number (`PR-RRRR-NNNN`), client_id, order_date, deadline, priority, purchase_type, high_potential, status (pochodny z etapów lub ręczny), metal, alloy, gold_color, spec (opis, rozmiar, łapki, oprawa), client_gold (bool), weights (casting_g, finished_g, stone_g liczone, metal_net_g, loss_pct), revenue_net, vat_rate, invoices[], completed_at, review_status, drive_url, snapshot_id | `pipeline` |
| `order_stage` | id, order_id, stage (słownik), seq, contractor_id?, status (todo/in_progress/done/blocked/skipped), due_date, started_at, done_at, note | kolumna Status + Designer/Setter |
| `cost_line` | id, owner (order/product), type (main_stone/side_stones/metal/design/print3d/casting/setting/finishing/engraving/rhodium/certificate/shipping/warranty/other), amount_net, currency?, fx_rate?, stone_id?, contractor_id?, auto (bool: liczone z kamienia/metalu) | kolumny Y–AC pipeline, Z–AK biżuterii |
| `product` (SKU) | id, sku (unique), name, marketing_name, type, collection, price_tier, gold_color, size, metal_weights (585/750), on_website, links, status (in_stock/reserved/sold), sold_to_client_id?, sold_at, sale_price_gross, target_margin, snapshot_id | `biżuteria na sprzedaż` |
| `price_history` | product_id, price_gross, valid_from, reason | kolumny „[NEW]/[OLD]” |
| `quote` | id, kind (ring_I/ring_II/ring_workshop/wedding_bands/stone/sku), client_id?, order_id?, inputs (json), result (json), snapshot_id, created_by | wyniki kalkulatora (dziś niezapisywane) |
| `appraisal` + `appraisal_item` | number, client_id, date, item_type, description, items (kamienie/metal), adjustments (json: czynnik → %), market_value, commission_value, pawn_value, replacement_value, final_value, fee, snapshot_id | `ekspertyzy`, blok „Wycena ekspertyza” |
| `service_ticket` | id, client_id, type, item, priority, status, received_at, deadline, revenue_net, payout, notes | `zlecenia` |
| `gold_buyback` | id, client_id, date, lines (próba, masa), fine_weight_g, price_per_g, buy_ratio, refining, total_paid, snapshot_id | `skup złota` |
| `market_rate` | id, date, kind (`FX_USD`, `FX_EUR`, `XAU_999_PLN_G`, `XPT_999_PLN_G`, …), value (numeric), source (`NBP`/`manual`/`Tavex`/…), fetched_at, created_by | ~15 ręcznych komórek z kursami i cenami |
| `calc_snapshot` | id, created_at, rates (json: kind → value+date+source), alloy_factors (json), vat_rate, margin_rule_set_id, settings (json: współczynniki) | – (nowość: odtwarzalność) |
| `margin_rule_set` / `margin_rule` | set: version, valid_from, note; rule: stone_category, carat_from, carat_to, multiplier_retail, multiplier_b2b_1_10, _11_50, _51_plus, group_discounts (json) | `marża`, IFS H30/H31, obrączki C36/C37 |
| `fixed_cost` / `cost_category` | month, category, amount_net, vat_rate, description, recurring_template_id? | P&L wiersze 5–17, 27–28 |
| `manual_pnl_entry` | month, kind (revenue/cost), stream, amount_net, description | P&L „pozostałe” |
| `lead` (S) | contact, channel, need, status, converted_to | `sales pipeline` |
| `setting` | key, value (json) | stałe: 1.23, 35 dni, 0.2, 0.9, 0.7, progi GP |
| `attachment` | id, entity_type, entity_id, storage_key, filename, mime, size, uploaded_by, visibility (internal/contractor) | linki Drive, zdjęcia |
| `audit_log` | id, at, user_id, entity_type, entity_id, action, diff (json: pole → stara/nowa) | – |
| `import_batch` / `import_row` | batch: plik, hash, status, raport; row: sheet, row_no, raw (json), target_entity, target_id, warnings[] | – |

### 2.3 Zasady modelowania

- **Kwoty:** `numeric(14,2)` dla PLN, `numeric(14,4)` dla kursów, `numeric(10,3)` dla ct i g. W kodzie typ dziesiętny (decimal.js), nigdy `float`.
- **Netto jest źródłem**, brutto liczone z `vat_rate`. Pola „wpisane brutto” zapamiętują wpisaną kwotę i tryb wpisu.
- **Wartości liczone** (koszt PLN, GP, GM%, ubytek, metal netto) są przechowywane i przeliczane w warstwie domenowej przy zapisie, co ułatwia raporty i eksport. Rekord zawiera `snapshot_id`, więc wynik jest odtwarzalny.
- **Kamień łączy zakup, zlecenie i SKU kluczami obcymi.** Przypięcie kamienia do zlecenia tworzy automatyczną `cost_line(main_stone|side_stones, auto=true)`. Zastępuje to `ARRAYFORMULA/FILTER` z kluczem tekstowym.
- **Słowniki** (statusy, typy, kolekcje, etapy) jako tabele lub enumy edytowalne przez admina, a nie listy zaszyte w walidacji.
- **Usuwanie miękkie** (`deleted_at`) dla danych biznesowych; anonimizacja klienta (RODO) czyści dane osobowe, zachowując powiązania finansowe.

## 3. Warstwa obliczeń (moduł domenowy)

Jeden moduł `pricing` bez zależności od bazy i frameworka (czyste funkcje: wejście + snapshot → wynik z rozbiciem na składniki). Wykorzystują go: formularze, zapis zleceń i SKU, PDF, raporty, importer.

| Funkcja | Odpowiednik w arkuszu | Poprawki względem arkusza |
|---|---|---|
| `metalPricePerGram(alloy, snapshot)` | kalkulator S13:U16, T25:V25 | U14 liczone, nie wpisane (B5); obsługa Pt 950 (B6) |
| `stoneCostPln(purchase)` | sprzedaż C = D × kurs | wysyłka osobno, kurs z rekordu |
| `orderCost(order)` / `orderMargin(order)` | pipeline Y–AF, AU | jedna definicja ubytku (B9); masa z właściwego wiersza (B8) |
| `quoteRingI/II/Workshop(inputs, snapshot)` | kalkulator G:H, J:K, P:Q | Q20 z cen U13/U14 (B1); 1.5 vs 1.4 rozstrzygnięte w ustawieniach (B2); marża obrączek niezerowa (B4) |
| `marginMultiplier(category, carat, channel, ruleSet)` | H30/H31, `marża`, obrączki C36/C37 | jedna tabela z wersją (B3) |
| `quoteWeddingBands` | obrączki, kalkulator J27:K47 | – |
| `appraisalValue` | kalkulator A:E, `ekspertyzy` | – |
| `stoneRetailPrice` | wycena diamentu | dostawa w cenie brutto (B13), brak dzielenia przez puste pole (B14) |
| `goldBuyback` | skup złota | współczynniki z ustawień |
| `catawikiPayout` / `catawikiListingPrice` | catawiki | progi i stawki z ustawień |
| `pnl(month)` | P&L | liczony z rejestrów; reklamy liczone raz (B15) |

Testy jednostkowe: dla każdej funkcji ≥ 10 przypadków odtworzonych z arkusza (wartości z eksportu xlsx). Rozbieżności wynikające z naprawy błędów są opisane w teście.

## 4. Warianty architektury

### Wariant A: modularny monolit TypeScript (Next.js + PostgreSQL)

```mermaid
flowchart LR
  subgraph Client["Przeglądarka (desktop / telefon)"]
    UI["Next.js UI (React, PL)<br/>widok admin/pracownik + portal podwykonawcy"]
  end
  subgraph App["Kontener app (Node 22, Next.js standalone)"]
    RH["Server actions / route handlers<br/>+ autoryzacja (RBAC, filtr wierszy i pól)"]
    DOM["Moduł domenowy pricing<br/>(czyste funkcje, decimal)"]
    JOBS["Zadania cykliczne (pg-boss)<br/>NBP, backup trigger, przypomnienia"]
    PDF["PDF: @react-pdf/renderer"]
    XLS["Import/eksport: exceljs"]
    AUTH["Auth.js<br/>Google OIDC + magic link"]
  end
  DB[("PostgreSQL 16")]
  S3[("Magazyn plików S3-kompat.<br/>lokalnie MinIO / chmura GCS")]
  NBP["api.nbp.pl"]
  SMTP["SMTP (magic link, powiadomienia)"]
  UI <--> RH
  RH --> DOM
  RH --> DB
  JOBS --> DB
  JOBS --> NBP
  RH --> S3
  PDF --> S3
  AUTH --> SMTP
```

| Warstwa | Wybór | Uzasadnienie |
|---|---|---|
| Język | TypeScript wszędzie | Jeden stack, typy wspólne dla UI, API i domeny |
| Framework | **Next.js (App Router), tryb `standalone`** | UI + API w jednym procesie (~150–250 MB RAM), SSR dla szybkich list na telefonie |
| UI | React + biblioteka komponentów (np. shadcn/ui + Tailwind), TanStack Table do list | Tabele z filtrami jak w arkuszu, kanban, formularze; responsywność |
| Baza | **PostgreSQL 16** | Relacje, `numeric`, JSONB na snapshoty, transakcje, łatwe raporty SQL; dostępny lokalnie, na VM i jako Cloud SQL |
| ORM / migracje | **Drizzle ORM** + drizzle-kit | Lekki (bez osobnego silnika, co ma znaczenie przy 1 GB RAM), SQL-owy, wersjonowane migracje |
| Autoryzacja | **Auth.js**: Google OIDC (domena firmowa) + Email magic link (podwykonawcy) | Bez przechowywania haseł; sesje w bazie |
| Uprawnienia | Warstwa `policy` na serwerze: każda operacja przechodzi przez `can(user, action, resource)` + **osobne zapytania/DTO dla podwykonawcy** (selekcja tylko dozwolonych kolumn). Dodatkowo PostgreSQL Row-Level Security dla tabel zleceń (S) | Pola finansowe fizycznie nie trafiają do odpowiedzi dla podwykonawcy |
| Zadania w tle | Etap 0: prosty harmonogram w procesie (`src/server/bootstrap.ts`): co godzinę pobiera notowania NBP, jeśli brak dzisiejszych; wynik w tabeli `job_runs`. Przy większej liczbie zadań (e-maile, przypomnienia): **pg-boss** (kolejka w PostgreSQL) | Bez Redisa; idempotentne pobieranie |
| PDF | **@react-pdf/renderer** | Generowanie w Node bez Chromium (Chromium wymaga 300–500 MB RAM, za dużo na e2-micro) |
| Excel | **exceljs** (strumieniowo) | Import xlsx i eksport XLSX/CSV |
| Pliki | Klient S3 (AWS SDK v3) | Jeden interfejs: MinIO lokalnie, **GCS przez interfejs zgodny z S3 (klucze HMAC)** w chmurze, R2/S3 alternatywnie |
| Proxy / TLS | **Caddy** | Automatyczny HTTPS (Let's Encrypt), ~30 MB RAM |
| Testy | Vitest (domena, polityki), Playwright (E2E lokalnie/CI, nie na VM) | Macierz uprawnień i kalkulatory jako testy |

**Struktura modułów (monolit modułowy):** `clients`, `suppliers`, `contractors`, `stones` (zakupy, sprzedaż, magazyn), `workshop` (zlecenia, etapy, koszty, portal), `products`, `appraisals`, `service`, `buyback`, `calculators`, `market` (kursy, reguły marży, ustawienia), `finance` (koszty stałe, P&L, raporty), `files`, `audit`, `import`, `auth`. Każdy moduł ma: schemat, repozytorium, polityki, akcje i widoki. Moduły komunikują się przez funkcje publiczne, a nie przez cudze tabele.

### Wariant B: platforma headless (Directus) + lekki frontend

```mermaid
flowchart LR
  UIB["Frontend (np. Nuxt/Next)<br/>portal podwykonawcy + kalkulatory"] --> DIR["Directus<br/>REST/GraphQL, Data Studio (panel admina),<br/>RBAC z uprawnieniami na polach, Flows"]
  DIR --> PG[("PostgreSQL")]
  DIR --> ST[("Storage S3/GCS")]
  EXT["Rozszerzenia Directus (TS):<br/>pricing, NBP, PDF, import"] --> DIR
```

- Directus generuje API i panel administracyjny z modelu danych (CRUD, filtry, eksport CSV, historia zmian i uprawnienia na polach „z pudełka”).
- Logika kalkulacji, import, PDF i P&L powstają jako rozszerzenia (hooks/endpoints/Flows).
- Osobny frontend dla podwykonawców i kalkulatorów (panel Directus nie nadaje się dla zewnętrznych na telefonie).

### 4.1 Porównanie

| Kryterium | A: Next.js monolit | B: Directus + frontend |
|---|---|---|
| Czas do MVP (CRUD, panel) | Dłuższy: każdy formularz i lista budowane samodzielnie | **Krótszy**: panel admina, filtry, eksport, audyt gotowe |
| Złożona logika (kalkulatory, snapshoty, P&L, import) | **Naturalna**: zwykły kod z testami | W rozszerzeniach i Flows, rozproszona między platformę i kod; trudniejsze testy |
| Uprawnienia na polach dla podwykonawcy | Własna implementacja (polityki + DTO, opcjonalnie RLS) | **Wbudowane** (rola z dostępem do wybranych pól i filtrem wierszy) |
| UX dla podwykonawcy na telefonie | **Projektowany od zera** pod zadanie | Wymaga osobnego frontendu (podwójna praca), bo panel jest zbyt ogólny |
| Zużycie pamięci (e2-micro 1 GB) | **~250 MB app + ~150 MB Postgres + Caddy**: mieści się | Directus ~300–400 MB + osobny frontend ~150 MB + Postgres: na granicy, ryzyko OOM |
| Przenośność (lokalnie ↔ chmura) | Pełna (obraz + env) | Pełna (obraz + env) |
| Zależność od dostawcy / licencja | Brak (MIT/Apache) | Directus na licencji BSL: darmowy do 5 mln USD przychodu rocznie; aktualizacje platformy mogą psuć rozszerzenia |
| Utrzymanie przez 1 osobę | Jeden kod, jeden stack | Dwa systemy (Directus + frontend) + aktualizacje platformy |
| Koszt | 0 zł (e2-micro) | 0 zł, ale ryzyko konieczności większej maszyny (płatnej) |

### 4.2 Rekomendacja: **Wariant A**

Uzasadnienie:
1. **Wartość aplikacji leży w logice, a nie w CRUD-zie.** Kalkulatory, snapshoty parametrów, automatyczny koszt kamienia, P&L i import z uzgodnieniem to rdzeń. W wariancie A są zwykłym, testowalnym kodem.
2. **Darmowy hosting (1 GB RAM)** wyklucza praktycznie dwa procesy Node plus Directus.
3. **Portal podwykonawcy** i tak wymaga własnego frontendu, a w A jest częścią tej samej aplikacji.
4. Przewaga B (gotowy panel) dotyczy ~30% pracy. Lukę zmniejszają generyczne komponenty tabel i formularzy (TanStack Table + schematy formularzy) budowane raz.

Wariant B warto rozważyć, jeśli priorytetem byłoby uruchomienie samego panelu wewnętrznego w kilka dni, a portal podwykonawcy i P&L można odłożyć.

## 5. Autoryzacja i uwierzytelnianie

- **Logowanie wewnętrzne:** Google OIDC; dozwolona domena firmowa (`AUTH_ALLOWED_DOMAINS`). Pierwszy admin zakładany przez zmienną `BOOTSTRAP_ADMIN_EMAIL`.
- **Podwykonawcy:** zaproszenie e-mail od admina → magic link (ważny 15 min) → sesja 30 dni. Alternatywnie logowanie kontem Google, jeśli podwykonawca je ma (adres e-mail musi zgadzać się z zaproszeniem).
- **Sesje:** w bazie (możliwość wylogowania wszystkich sesji użytkownika, blokady konta).
- **Autoryzacja (3 warstwy):**
  1. *Trasy:* moduły `finance`, `market` (zapis), `import` i `users` tylko dla roli `admin`; `/portal/*` dla `contractor`.
  2. *Polityki:* `can(user, action, resource)` dla każdej akcji serwerowej; podwykonawca → `order_stage.contractor_id = user.contractor_id`.
  3. *Projekcja danych:* dla `contractor` istnieją osobne zapytania zwracające wyłącznie pola techniczne (bez `client_id`, kwot, `cost_line`, faktur). Pliki z `visibility = internal` są niedostępne.
- **Testy:** automatyczna macierz (rola × endpoint × oczekiwany wynik) zgodna z `wymagania.md` 2.1.
- **Audyt:** middleware zapisu do `audit_log` dla zmian kwot, statusów, przypisań, parametrów, reguł i uprawnień.

## 6. Integracja NBP

- Zadanie dzienne (dni robocze, 12:30 i 13:30 jako ponowienie): `GET https://api.nbp.pl/api/exchangerates/rates/a/{usd|eur}/?format=json` oraz `GET https://api.nbp.pl/api/cenyzlota/?format=json` → `market_rate` (source = `NBP`).
- Brak notowania (święto, weekend) → używany ostatni dostępny kurs z jego datą. Błąd → wpis w logu zadań i e-mail do admina (FR-15).
- Wycena używa domyślnie najnowszego kursu; zakup może mieć **kurs z dnia zakupu** (pobierany z archiwum NBP po dacie) albo kurs ręczny (np. kurs banku przy płatności).
- Sprawdzone 2026-12-02: endpoint `cenyzlota` działa i zwraca cenę 1 g złota **próby 1000** (np. 477,97 zł). Aplikacja traktuje ją jako cenę czystego złota, a ceny prób liczy jako ułamek (750 → ×0,750). Gdyby NBP przestał ją publikować, ten sam interfejs przyjmie innego dostawcę albo wpis ręczny.
- Platyna i inne metale: wartości ręczne (NBP nie publikuje), z możliwością późniejszego podłączenia innego źródła przez ten sam interfejs `RateProvider`.

## 7. Import istniejącego arkusza

```mermaid
flowchart LR
  X["xlsx (eksport z Google)"] --> P["1. Parsowanie<br/>exceljs: wartości + formuły"]
  P --> S["2. Staging<br/>import_row: arkusz, wiersz, raw JSON"]
  S --> N["3. Normalizacja<br/>daty, kwoty, waluty, statusy, certyfikaty"]
  N --> D["4. Deduplikacja i dopasowanie<br/>klienci, dostawcy, kamienie ↔ zlecenia"]
  D --> V["5. Walidacja + raport dry-run<br/>ostrzeżenia, propozycje scaleń"]
  V -->|"admin zatwierdza"| C["6. Zapis w 1 transakcji<br/>+ źródło przy rekordzie"]
  C --> R["7. Raport uzgodnienia<br/>sumy miesięczne app vs arkusz"]
```

| Krok | Reguły |
|---|---|
| Parsowanie | Pobierane są wartości i tekst formuły. `__xludf.DUMMYFUNCTION` → wartość zamrożona (ostrzeżenie „wartość z ostatniego przeliczenia Google”). Pomijane zakładki z listy wykluczeń: `tato`, `umowa zlecenie`, `subskrypcje` + notatkowe. |
| Normalizacja | Daty z numerów seryjnych (epoka 1899-12-30). Tekstowe miesiące tylko do kontroli spójności z datą. Kwoty-wyrażenia (`=4064/1.23`) → wartość + oryginał w `import_row.raw`. Wysyłka wydzielana z wyrażeń `=X+14.99` jako osobna pozycja (heurystyka z potwierdzeniem w raporcie). Kursy: rozpoznanie użytej komórki (`$B$1` itp.) → zapis kursu przy zakupie. |
| Statusy i słowniki | Mapowanie list z arkusza na słowniki (status produkcji, płatności, dostawy, „zdjęcie ze stanu” → `purpose`/`location`). Nieznana wartość → ostrzeżenie + wartość `other`. |
| Klienci | Klucz: znormalizowany e-mail lub telefon, w drugiej kolejności nazwa (bez wielkości liter, polskich znaków i spacji). Propozycje scaleń do akceptacji. |
| Kamienie | Z opisu „przedmiot zamówienia” parsowane: kształt, ct, kolor, czystość, laboratorium i numer certyfikatu (regex na wzorce GIA/IGI/HRD). Kolumna `certyfikat` (2026) ma pierwszeństwo. |
| Kamień ↔ zlecenie | Dopasowanie po numerze certyfikatu (znormalizowany), następnie po kliencie i dacie. Wynik porównywany z zamrożonym `pipeline!Y`; różnice trafiają do raportu. |
| `stan magazynowy` | Scalanie z `sprzedaż 2025` po numerze zamówienia i faktury; tylko kolumny odsprzedaży L:Q uzupełniają rekord. |
| Błędy | `#REF!`, `#DIV/0!`, pusty wynik → pole puste + ostrzeżenie z adresem komórki (np. pipeline!AM61). Znane błędy B8/B9 → przeliczenie według poprawnej definicji z oznaczeniem. |
| Reguły marży | Import z `marża` + porównanie z IFS H30/H31. Rozbieżności (pytanie Q2) admin rozstrzyga w kreatorze przed zapisem. |
| P&L | Koszty stałe (wiersze 5–17, 27–28) → `fixed_cost` za 2026. Przychody ręczne zostają jako historia porównawcza. P&L w aplikacji liczy się z rejestrów, a raport pokazuje różnicę. |
| Ślad | Każdy rekord ma `import_source = {sheet, row}`; partia importu ma hash pliku (ponowny import tego samego pliku w produkcji jest blokowany). |

Import uruchamiany jest z panelu admina (plik xlsx) lub poleceniem CLI w kontenerze. Pobranie xlsx z Google odbywa się ręcznie (Plik → Pobierz → .xlsx), więc nie jest potrzebna integracja z Drive API.

## 8. Środowiska i wdrożenie

### 8.1 Faza 1: lokalnie (0 zł)

`docker compose` z usługami:

| Usługa | Obraz | Uwagi |
|---|---|---|
| `app` | własny (Next.js standalone, Node 22 alpine) | migracje przy starcie (`migrate && start`) |
| `db` | postgres:16-alpine | wolumen danych |
| `minio` | minio/minio | magazyn plików S3 lokalnie |
| `mailpit` | axllent/mailpit | podgląd e-maili (magic link) lokalnie |

Profil `prod-local` może dodać `caddy`, żeby testować HTTPS lokalnie.

### 8.2 Faza 2: Google Cloud, darmowo (GCE e2-micro Always Free)

```mermaid
flowchart TB
  U["Użytkownicy (HTTPS)"] --> C
  subgraph VM["GCE e2-micro (us-central1 / us-east1 / us-west1)<br/>1 GB RAM + 2 GB swap, 30 GB dysk standard"]
    C["caddy :443<br/>Let's Encrypt"] --> A["app (Next.js)"]
    A --> P[("postgres 16<br/>dostrojony do małej pamięci")]
    B["backup (cron w kontenerze):<br/>pg_dump → GCS"]
  end
  A --> G[("Cloud Storage bucket (US, 5 GB free)<br/>pliki: przez interfejs S3 z kluczami HMAC")]
  B --> G2[("Cloud Storage bucket: backupy<br/>wersjonowanie + retencja")]
  A --> NBP["api.nbp.pl"]
  A --> M["SMTP (Gmail / Workspace)"]
```

| Element | Decyzja | Uwaga o koszcie |
|---|---|---|
| Maszyna | e2-micro, 1 VM, region us-central1/us-east1/us-west1, Container-Optimized OS lub Debian + Docker | Darmowa w ramach Always Free (1 instancja na konto rozliczeniowe) |
| Dysk | 30 GB standard persistent disk | Darmowy limit 30 GB-mies. |
| Ruch | ~1 GB/mies. wychodzącego ruchu darmowy | Wystarcza dla małej liczby użytkowników; zdjęcia pobierane bezpośrednio z GCS podpisanymi linkami (ruch z GCS liczy się osobno, też w limicie free) |
| Pliki | GCS, klasa Standard, region US | 5 GB-mies. darmowe |
| Backup | `pg_dump` codziennie + tygodniowa kopia plików konfiguracyjnych → osobny bucket z regułą retencji (30 dziennych, 12 miesięcznych) | W limicie 5 GB przy obecnym wolumenie (dump < 50 MB) |
| HTTPS | Caddy + Let's Encrypt | 0 zł |
| Domena | **`master.ekspert-diamentow.pl`**: rekord A w Cloudflare (DNS domeny jest w Cloudflare) wskazujący na IP maszyny; proxy Cloudflare włączone, SSL „Full (strict)”. Strona WordPress pod domeną główną bez zmian. Odrzucono wariant `ekspert-diamentow.pl/master` (Cloudflare Worker + `basePath`): aplikacja współdzieliłaby origin z WordPressem (luka we wtyczce = dostęp do sesji aplikacji), wymaga wyłączeń cache i budowania pod ścieżkę. Zmiana domeny = `APP_URL` + adres przekierowania OAuth | 0 zł |
| E-mail | SMTP konta Google Workspace (limit dzienny wystarcza) | 0 zł |
| Zewnętrzny adres IPv4 | statyczny adres przypięty do VM | ⚠ **Do weryfikacji w kalkulatorze GCP przed wdrożeniem:** Google pobiera opłatę za zewnętrzne adresy IPv4 (~3–4 USD/mies.) i trzeba sprawdzić, czy darmowy plan e2-micro ją obejmuje w danym regionie. Zabezpieczenie: **alert budżetowy 1 zł** i sprawdzenie rachunku po pierwszym tygodniu. |
| Monitoring | Uptime check Google Cloud Monitoring (w limicie darmowym) + e-mail | 0 zł |

**Budżet pamięci na e2-micro (~1 GB + swap):**

| Proces | Limit (`mem_limit`) | Ustawienia |
|---|---|---|
| postgres | 256 MB | `shared_buffers=64MB`, `work_mem=4MB`, `max_connections=20`, `effective_cache_size=256MB` |
| app | 384 MB | `NODE_OPTIONS=--max-old-space-size=320`, pula połączeń DB = 5, PDF i import strumieniowo |
| caddy | 64 MB | – |
| backup | uruchamiany okresowo, ~50 MB | – |
| system + Docker | ~200 MB | swap 2 GB na dysku jako bufor bezpieczeństwa |

Obraz aplikacji jest budowany poza VM (GitHub Actions albo lokalnie) i wysyłany do Artifact Registry (0,5 GB darmowe) lub GHCR. Budowanie Next.js na e2-micro jest zbyt pamięciożerne.

### 8.3 Ścieżka wzrostu bez przeróbek kodu

| Sytuacja | Zmiana | Koszt orientacyjny |
|---|---|---|
| Brak pamięci lub wolne działanie | Zmiana typu VM na e2-small (2 GB) | ~60–70 zł/mies. |
| Wymóg danych w UE lub wyższa niezawodność | **Cloud Run (UE) + Cloud SQL Postgres (UE) + GCS (UE)**: ten sam obraz `app`, zmiana `DATABASE_URL`, `S3_*`, `APP_URL`; zadania pg-boss przeniesione do Cloud Scheduler → endpoint `/api/jobs/*` (przełącznik `JOBS_MODE=inprocess|http`) | ~80–200 zł/mies. |
| Inny dostawca (VPS, AWS, Azure) | Ten sam compose / obraz + env | zależnie od dostawcy |

## 9. Konfiguracja (zmienne środowiskowe)

| Zmienna | Przykład (lokalnie) | Opis |
|---|---|---|
| `APP_URL` | `http://localhost:3000` | Publiczny adres (linki w e-mailach, callback OIDC) |
| `NODE_ENV` | `production` | |
| `DATABASE_URL` | `postgres://app:***@db:5432/app` | Dowolny PostgreSQL ≥ 15 |
| `DATABASE_POOL_MAX` | `5` | |
| `STORAGE_DRIVER` | `s3` | Na przyszłość: `s3` / `local` |
| `S3_ENDPOINT` | `http://minio:9000` → w chmurze `https://storage.googleapis.com` | |
| `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE` | | GCS: klucze HMAC konta serwisowego |
| `AUTH_SECRET` | losowy | Szyfrowanie sesji i tokenów |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | | Klient OAuth z Google Cloud Console |
| `AUTH_ALLOWED_DOMAINS` | domena firmowa | Kto może się zalogować przez Google jako pracownik |
| `BOOTSTRAP_ADMIN_EMAIL` | | Pierwszy admin |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | `mailpit:1025` lokalnie | Magic link, powiadomienia |
| `NBP_API_URL` | `https://api.nbp.pl/api` | |
| `JOBS_MODE` | `inprocess` | `inprocess` (pg-boss) lub `http` (Cloud Scheduler) |
| `TZ` | `Europe/Warsaw` | Harmonogramy i daty |
| `LOG_LEVEL` | `info` | |
| `BACKUP_BUCKET`, `BACKUP_RETENTION_DAYS` | | Tylko kontener backupu |

Sekrety są przechowywane w pliku `.env` poza repozytorium (lokalnie) i w Secret Manager lub zaszyfrowanym `.env` na VM (6 sekretów mieści się w darmowym limicie Secret Manager).

## 10. Bezpieczeństwo, backup, obserwowalność

- **Bezpieczeństwo:** tylko HTTPS (HSTS), CSP, ciasteczka `Secure; HttpOnly; SameSite=Lax`, ochrona CSRF (server actions), limit prób logowania i wysyłki magic linków, walidacja wejścia (schematy), pliki tylko przez podpisane URL-e (ważne 5 min), aktualizacje obrazów co miesiąc, firewall VM: tylko 80/443 (+ SSH przez IAP/klucz).
- **Backup i odtwarzanie:** RPO 24 h / RTO 4 h. Procedura odtworzenia (nowa VM → compose → `pg_restore` z GCS → pliki już w GCS) opisana w README wdrożenia i testowana kwartalnie.
- **Obserwowalność:** logi JSON (stdout → `docker logs`, rotacja), tabela wyników zadań (NBP, backup) widoczna dla admina, e-mail przy błędzie, uptime check.
- **RODO:** dane osobowe tylko w `client` (i adresy e-mail użytkowników); funkcje eksportu i anonimizacji; podwykonawcy bez dostępu; region USA odnotowany w rejestrze czynności przetwarzania (umowa powierzenia Google Cloud + SCC).

## 11. Roadmapa

| Etap | Zakres | Wynik |
|---|---|---|
| 0 | Repozytorium, compose, auth (Google + magic link), role, audyt, ustawienia, kursy NBP, reguły marży, moduł `pricing` z testami z arkusza | Szkielet działający lokalnie |
| 1 (MVP-a) | Klienci, dostawcy, podwykonawcy, kamienie i zakupy, zlecenia pracowni z etapami i kosztami, kalkulatory pierścionków i obrączek, **importer** (dry-run + uzgodnienie) | Pipeline i zakupy przeniesione z arkusza |
| 2 (MVP-b) | Portal podwykonawcy (mobile), SKU, ekspertyzy + PDF, serwis, skup, Catawiki | Codzienna praca bez arkusza |
| 3 (MVP-c) | Koszty stałe, P&L automatyczny, raporty marż, eksport XLSX/CSV, wykresy | Finanse w aplikacji; arkusz → tylko do odczytu |
| 4 | Wdrożenie na GCE e2-micro, backup do GCS, monitoring, domena | Dostęp publiczny |
| 5 (po MVP) | Powiadomienia e-mail, leady, komis, raport wycena vs realizacja, historia cen na wykresach; ewentualnie integracja z fakturowaniem lub Drive | Rozwój |

Faza lokalna (etapy 0–3) może trwać równolegle z pracą w arkuszu. Finalny import odbywa się z najnowszego eksportu tuż przed przełączeniem (etap 3/4).
