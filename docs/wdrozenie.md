# Wdrożenie produkcyjne (Google Cloud Run + Neon), za darmo

Decyzje (2026-12-03):
- hosting **całkowicie darmowy** i dopuszczony do użytku firmowego. Vercel Hobby odpada, bo jego regulamin wyklucza użytek komercyjny;
- dane z **importu arkusza** (Turso starej aplikacji zostaje nietknięte jako archiwum);
- **najpierw podgląd**: nowa aplikacja pod adresem `*.run.app`, sprawdzenie, dopiero potem domena i `main`;
- adres docelowy: subdomena `ekspert-diamentow.pl` (np. `app.ekspert-diamentow.pl`).

## Architektura

| Element | Usługa | Darmowy limit (sprawdzić aktualny cennik przed włączeniem) |
|---|---|---|
| Aplikacja (obraz z `Dockerfile`) | Cloud Run, region `europe-west1` | 2 mln żądań, 180 tys. vCPU-s, 360 tys. GiB-s miesięcznie |
| Baza PostgreSQL | Neon, region UE (Frankfurt) | 0,5 GB danych |
| Pliki (załączniki) | Cloud Storage przez API zgodne z S3 (`STORAGE_DRIVER=s3`) | 5 GB, tylko regiony US (`us-central1`) |
| Kursy NBP raz dziennie | Cloud Scheduler → `POST /api/jobs/nbp` | 3 zadania |
| Budowanie obrazu | Cloud Build (`gcloud run deploy --source .`) | 120 min dziennie |
| Logowanie pracowników | Google (konto firmowe Workspace) | – |
| Maile (link logowania podwykonawców) | Gmail SMTP firmowej skrzynki Workspace (hasło aplikacji) | do ok. 2000 dziennie |

Bezpieczeństwo:
- HTTPS i aktualizacje systemu po stronie Google, nie ma serwera do łatania;
- baza w UE, a pliki w US: obowiązuje umowa powierzenia danych Google (DPA);
- sekrety w zmiennych środowiskowych Cloud Run, nigdy w repozytorium;
- **alert budżetowy 1 zł** w Google Cloud, plan bez płatności w Neon.

Migracje wykonują się przy starcie instancji. Gdy kilka instancji wystartuje naraz, migruje jedna, a pozostałe czekają (blokada doradcza, `src/db/migration-lock.ts`).
Do tego potrzebne jest **połączenie bezpośrednie do Neon**: adres bez `-pooler` w nazwie hosta.

## Kroki – użytkownik (konta, karta, hasła)

1. **Google Cloud**: utwórz projekt (np. `masterfile`) i konto rozliczeniowe z kartą. Google wymaga karty także przy darmowym użyciu.
   Dodaj **alert budżetowy 1 zł** (Rozliczenia → Budżety i alerty).
2. **Neon** (neon.tech): załóż konto i projekt `masterfile` w regionie **AWS Europe Central (Frankfurt)**.
   Skopiuj **bezpośredni** connection string (bez `-pooler`, z `sslmode=require`).
3. **OAuth Google** (Cloud Console → APIs & Services → Credentials): utwórz klienta OAuth typu „Web application”.
   Docelowy adres przekierowania dodasz po pierwszym wdrożeniu (krok 9).
4. **Skrzynka do wysyłki maili** w Workspace, np. `aplikacja@…`: włącz weryfikację dwuetapową i utwórz „hasło aplikacji”.
5. **gcloud** na komputerze: zainstaluj Google Cloud SDK, potem `! gcloud auth login` i `! gcloud config set project <projekt>`.
6. **Vercel**: przed merge nowej aplikacji do `main` odłącz repozytorium od projektu „masterfile” (Settings → Git → Disconnect).
   Inaczej Vercel spróbuje zbudować nową aplikację i podmieni starą. Stary projekt zostaw do czasu przełączenia domeny.

## Kroki – Claude (po krokach 1–5)

7. Bucket `masterfile-pliki` w `us-central1` (prywatny, bez publicznego dostępu) i klucze HMAC dla konta serwisowego Cloud Run.
8. Sekrety w Secret Manager (6 sekretów aktywnych w darmowym limicie): `DATABASE_URL`, `AUTH_SECRET`, `AUTH_GOOGLE_SECRET`, `SMTP_PASSWORD`, `S3_SECRET_ACCESS_KEY`, `JOBS_SECRET`.
9. `gcloud run deploy masterfile --source . --region europe-west1` z: `JOBS_MODE=http`, `STORAGE_DRIVER=s3`, `S3_ENDPOINT=https://storage.googleapis.com`, `S3_REGION=auto`, `APP_URL`, `AUTH_ALLOWED_DOMAINS`, `BOOTSTRAP_ADMIN_EMAIL`, `SMTP_*`, `MAIL_FROM`,
   bez `AUTH_DEV_LOGIN`. Potem adres `https://<usługa>.run.app/api/auth/callback/google` dopisujesz w kliencie OAuth (krok 3).
10. Cloud Scheduler: codziennie o 12:30 i 14:00 czasu Europe/Warsaw `POST https://<adres>/api/jobs/nbp` z nagłówkiem `Authorization: Bearer <JOBS_SECRET>`.
11. **Podgląd**: logujesz się, robisz import arkusza (Ustawienia → Import arkusza, najpierw próba bez zapisu) i porównujesz z arkuszem.
12. **Przełączenie**: mapowanie domeny `app.ekspert-diamentow.pl` w Cloud Run. Ty dodajesz rekord DNS u dostawcy domeny, Google wystawia certyfikat.
    Potem PR `feature/nowa-aplikacja` → `main` i wyłączenie starego projektu na Vercelu.

## Do sprawdzenia przed włączeniem

- aktualne darmowe limity Cloud Run / Storage / Scheduler / Secret Manager w cenniku Google (zmieniają się);
- czy mapowanie domen Cloud Run jest dostępne w `europe-west1`. Jeśli nie, alternatywa to region z mapowaniem albo darmowy proxy DNS (np. Cloudflare);
- kopie zapasowe: Neon w planie darmowym przechowuje historię zmian przez krótki okres. Do tego cotygodniowy `pg_dump` (zadanie do zrobienia).
