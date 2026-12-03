# Master File: aplikacja Ekspert Diamentów

Aplikacja zastępująca arkusz „Diamond Appraiser Master File”. Dokumentacja:

- [docs/analiza-excela.md](docs/analiza-excela.md): jak działał arkusz, zależności, błędy
- [docs/wymagania.md](docs/wymagania.md): wymagania funkcjonalne i niefunkcjonalne
- [docs/architektura.md](docs/architektura.md): architektura, model danych, wdrożenie

Docelowy adres: `master.ekspert-diamentow.pl` (po etapie wdrożenia). Teraz: tylko lokalnie.

## Stan prac

Wszystkie widoki z arkusza są przeniesione. Arkusz Google nie był modyfikowany.

| Moduł | Ścieżka | Zastępuje zakładkę |
|---|---|---|
| Pulpit | `/` | – (zlecenia po terminie, liczniki, wynik miesiąca, kursy) |
| Zlecenia pracowni (tabela + kanban, etapy, koszty, pliki, karta PDF) | `/zlecenia` | `pipeline` |
| Klienci (deduplikacja, eksport RODO, anonimizacja) | `/klienci` | dane klientów rozproszone po zakładkach |
| Leady | `/leady` | `sales pipeline` |
| Zakupy kamieni, magazyn kamieni, dostawcy | `/zakupy`, `/kamienie`, `/dostawcy` | `sprzedaż 2025/2026`, `sejf`, `stan magazynowy` |
| Biżuteria na sprzedaż (SKU, przeliczanie cen) | `/produkty` | `biżuteria na sprzedaż` |
| Ekspertyzy (PDF) | `/ekspertyzy` | `ekspertyzy` |
| Serwis, skup złota | `/serwis`, `/skup` | `zlecenia`, `skup złota` |
| Kalkulatory: pierścionek, obrączki, ekspertyza, kamień, Catawiki, skup | `/kalkulatory` | zakładki kalkulatorów, `obrączki`, `catawiki` |
| Finanse: P&L (automatyczny), koszty stałe, raport marż | `/finanse/*` | `P&L`, `marża` |
| Ustawienia: parametry rynkowe (NBP), reguły marży, ogólne, użytkownicy, słowniki | `/ustawienia/*` | parametry z `wycena biżuterii - kalkulator` |
| Portal podwykonawcy (tylko własne etapy, bez klientów i cen) | `/portal` | – |
| Import arkusza, dziennik zmian | `/import`, `/audyt` | – |
| Eksport XLSX/CSV | `/api/eksport/{klienci,zlecenia,zakupy,kamienie,produkty,pnl}` | – |

Role: **admin** (wszystko), **pracownik** (bez finansów, ustawień, importu i audytu), **podwykonawca** (tylko portal).

### Import danych z arkusza

1. W Google Sheets: Plik → Pobierz → Microsoft Excel (.xlsx).
2. Próba (nic nie zapisuje, pokazuje raport):
   `npm run import -- ścieżka/do/pliku.xlsx --rok 2026`
3. Zapis (jedna transakcja; ten sam plik nie przejdzie drugi raz):
   `npm run import -- ścieżka/do/pliku.xlsx --rok 2026 --zapisz`
4. To samo z interfejsu: `/import` (admin).

Zakładki `tato`, `umowa zlecenie` i `subskrypcje` nie są w ogóle czytane. Zakładki z notatkami i kalkulatorami są pomijane. Raport wskazuje adresy komórek do ręcznej poprawki, na przykład formuły FILTER z Google bez wartości w eksporcie albo powtórzone SKU.

## Uruchomienie lokalne bez Dockera

Wymagany Node.js ≥ 20.

```bash
npm install
cp .env.example .env.local   # domyślnie DATABASE_URL=pglite://.data/pglite
npm run dev                  # http://localhost:3000
```

Baza (wbudowany PostgreSQL) zapisuje się w `.data/pglite`. Migracje, dane startowe i pobranie kursów z NBP wykonują się przy starcie.

Przydatne polecenia:

```bash
npm test             # testy (obliczenia, baza w pamięci, akcje)
npm run typecheck
npm run lint
npm run db:generate  # nowa migracja po zmianie src/db/schema.ts
npm run db:migrate
npm run db:seed
npm run nbp:sync     # ręczne pobranie kursów i ceny złota
```

## Uruchomienie w Dockerze (PostgreSQL)

Wymagany Docker Desktop lub OrbStack.

```bash
cp .env.example .env
docker compose --profile local up --build
```

- aplikacja: http://localhost:3000
- MinIO (pliki): http://localhost:9001
- Mailpit (podgląd e-maili): http://localhost:8025

Ten sam obraz działa na serwerze i w chmurze. Zmieniają się tylko zmienne środowiskowe (`DATABASE_URL`, `S3_*`, `APP_URL`…), zob. `.env.example`.

## Uwaga

Logowanie: Google (domeny z `AUTH_ALLOWED_DOMAINS`) albo link e-mail. Szybkie logowanie testowe (`AUTH_DEV_LOGIN=true`) działa tylko w `npm run dev`, w buildzie produkcyjnym jest zawsze wyłączone. Przed wystawieniem do internetu ustaw `APP_URL` z https (zob. `.env.example`).
