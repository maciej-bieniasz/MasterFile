# Wymagania aplikacji (zastępstwo „Diamond Appraiser Master File”)

> Etap 2. Podstawa: [analiza-excela.md](analiza-excela.md) i odpowiedzi właściciela z 2026-12-02.
> Identyfikatory: **FR** = wymaganie funkcjonalne, **NFR** = niefunkcjonalne. Priorytet: **M** = MVP (musi), **S** = powinno (po MVP), **C** = może.

## 1. Kontekst i cel

Firma zajmuje się ekspertyzami biżuterii i kamieni, handlem diamentami (naturalnymi i laboratoryjnymi) oraz pracownią biżuterii na zamówienie z podwykonawcami (projekt 3D, odlew, oprawa). Dziś wszystko jest prowadzone w jednym arkuszu Google z 31 zakładkami. Analiza wykazała:
- parametry rynkowe wpisywane ręcznie w wielu miejscach,
- kilkanaście błędów w formułach,
- duplikaty danych,
- łączenie rekordów po tekście,
- ręczny P&L,
- brak kontroli dostępu.

**Cel:** jedna aplikacja webowa, w której:
- każda informacja ma jedno źródło,
- wyliczenia kosztów, cen i marż są poprawne, powtarzalne i zapisywane z parametrami z dnia wyliczenia,
- podwykonawcy pracują na swoich zleceniach bez wglądu w finanse,
- P&L i raporty marż liczą się same.

## 2. Interesariusze i role

| Rola | Kto | Liczba | Dostęp |
|---|---|---|---|
| **Admin** | Właściciele | 1–2 | Wszystko, w tym finanse, P&L, parametry, reguły marż, użytkownicy, import |
| **Pracownik** | Osoby obsługujące klientów i zlecenia | 1–5 | Klienci, zlecenia, zakupy, ekspertyzy, serwis, kalkulatory. **Bez** P&L, kosztów stałych, ustawień i zarządzania użytkownikami |
| **Podwykonawca** | Projektant 3D, odlewnia, oprawiacz, złotnik | 3–10 | **Tylko zlecenia mu przypisane**, wyłącznie specyfikacja techniczna; bez danych klienta i bez żadnych kwot |

### 2.1 Macierz uprawnień

| Obszar / akcja | Admin | Pracownik | Podwykonawca |
|---|---|---|---|
| Klienci: odczyt / edycja | ✔ / ✔ | ✔ / ✔ | ✘ |
| Dostawcy, podwykonawcy (słowniki) | ✔ / ✔ | ✔ / ✘ | ✘ |
| Zakupy kamieni, magazyn, sejf | ✔ / ✔ | ✔ / ✔ | ✘ |
| Zlecenia pracowni: lista | wszystkie | wszystkie | **tylko przypisane** |
| Zlecenia: specyfikacja techniczna | ✔ / ✔ | ✔ / ✔ | ✔ / ✘ |
| Zlecenia: status produkcji | ✔ | ✔ | ✔ (tylko etapy przypisane jemu) |
| Zlecenia: masy (odlew, wyrób), zdjęcia z produkcji | ✔ | ✔ | ✔ |
| Zlecenia: klient, kwoty, koszty, marża, faktura | ✔ | ✔ | ✘ (pola niewidoczne, także w API) |
| Biżuteria na sprzedaż (SKU) | ✔ / ✔ | ✔ / ✔ | ✘ |
| Ekspertyzy, serwis, skup złota | ✔ / ✔ | ✔ / ✔ | ✘ |
| Kalkulatory | ✔ | ✔ | ✘ |
| Parametry rynkowe: odczyt / ręczne nadpisanie | ✔ / ✔ | ✔ / ✘ | ✘ |
| Reguły marży | ✔ / ✔ | ✔ / ✘ | ✘ |
| P&L, koszty stałe, raporty finansowe | ✔ | ✘ | ✘ |
| Eksport CSV/XLSX | ✔ | ✔ (bez P&L) | ✘ |
| Import xlsx, użytkownicy, audyt | ✔ | ✘ | ✘ |

## 3. Zakres

**W MVP:** pipeline pracowni z kalkulatorem wyceny, zakupy kamieni (z magazynem i sejfem), biżuteria na sprzedaż, ekspertyzy, zlecenia serwisowe, skup złota, kalkulator Catawiki, automatyczny P&L, raporty marż, PDF, eksport, import historii z arkusza, kursy NBP.

**Poza zakresem:** zakładki `tato` (prywatne), `umowa zlecenie` (kadry), `subskrypcje` (klucze licencji). Te dane **nie są importowane**. Zakładki notatkowe (`linki`, `eventy`, `hotele lux Krk`, `konkurencja`, `prompty`, `www`, `to buy`) zostają w arkuszu lub notatkach. Poza zakresem są też: synchronizacja dwukierunkowa z arkuszem, integracja z systemem fakturowym, API dostawców kamieni, sklep internetowy (patrz rozdz. 7, „S/C”).

## 4. Wymagania funkcjonalne

### 4.1 Słowniki i dane podstawowe

| ID | Wymaganie | Prio |
|---|---|---|
| FR-01 | **Klienci**: imię/nazwa, typ (B2C/B2B), e-mail, telefon, NIP (B2B), źródło pozyskania, zgoda marketingowa, notatki. Wyszukiwanie po nazwie, e-mailu i telefonie. Ostrzeżenie o możliwym duplikacie (podobna nazwa / ten sam e-mail lub telefon). | M |
| FR-02 | Widok klienta: wszystkie jego zlecenia, zakupy kamieni, ekspertyzy, zlecenia serwisowe, suma przychodu i marży. | M |
| FR-03 | **Dostawcy kamieni** (Idex, Nivoda, Windiam, …): nazwa, waluta domyślna, domyślny koszt wysyłki. | M |
| FR-04 | **Podwykonawcy**: nazwa, specjalizacje (projekt 3D, druk 3D, odlew, oprawa, wykończenie, grawer, rodowanie), kontakt, stawki (widoczne tylko dla admina), konto użytkownika (opcjonalnie). | M |
| FR-05 | **Słowniki** edytowalne przez admina: statusy zleceń, typy zakupu (Engagement, Self-Purchase, …), kolekcje i półki cenowe SKU, typy usług serwisowych, statusy płatności/dostawy/rozliczenia (z opisem znaczenia kodów F/G/S/U/A), kategorie kamieni, próby metali (333/375/500/585/750/950 Pt/999). | M |

### 4.2 Parametry rynkowe

| ID | Wymaganie | Prio |
|---|---|---|
| FR-10 | Tabela **kursów walut** (USD, EUR → PLN) i **ceny złota** (PLN/g 999) z datą i źródłem. Codzienne automatyczne pobieranie z API NBP (tabela A kursów, ceny złota). | M |
| FR-11 | Ręczny **kurs lub cena** (np. kurs banku, cena Tavex, cena platyny) z oznaczeniem źródła; tylko admin. | M |
| FR-12 | Ceny prób liczone z ceny 999 według przelicznika (np. 585 = 999 × 0,585) z opcjonalnym narzutem; jedna konfiguracja dla całej aplikacji. Platyna 950 obsługiwana osobną ceną (naprawa błędu B6). | M |
| FR-13 | Każdy rekord z wyliczeniem (zakup, zlecenie, SKU, ekspertyza, skup) **zapisuje kopię** użytych parametrów: kurs, cenę metalu, VAT, mnożnik marży i datę. Ponowne przeliczenie tylko na żądanie, z podglądem różnicy. | M |
| FR-14 | Historia parametrów z wykresem (cena złota, USD, EUR). | S |
| FR-15 | Alert dla admina, gdy pobranie z NBP się nie powiedzie (np. święto, awaria): używany jest ostatni dostępny kurs z oznaczeniem daty. | M |

### 4.3 Reguły marży

| ID | Wymaganie | Prio |
|---|---|---|
| FR-20 | Jedna tabela **reguł marży**: kategoria kamienia (naturalne / laboratoryjne / barwne nat. / barwne lab. / melee nat. / melee LG / gemstones big three / gemstones) × przedział ct (od–do) → mnożnik. Kolumny wariantów: detal (default), B2B wg wolumenu (1–10, 11–50, 51+), grupy rabatowe A/B/C. | M |
| FR-21 | Reguły mają **wersję i datę obowiązywania**; zmiana tworzy nową wersję, a stare wyceny zachowują swoją. | M |
| FR-22 | Przy pierwszym uruchomieniu reguły są wypełniane z zakładki `marża` i formuł IFS. Rozbieżności (B3) admin rozstrzyga przed importem. | M |
| FR-23 | Progi oceny zlecenia (GP < 3 000 zł „podnieść cenę”, 3–7 tys. standard, > 7 tys. atrakcyjne, > 20 tys. high-value) konfigurowalne i pokazywane kolorem przy wycenie. | M |

### 4.4 Kamienie, zakupy i magazyn

| ID | Wymaganie | Prio |
|---|---|---|
| FR-30 | **Kamień** jako osobny byt: typ (nat/LG/melee/gemstone), kształt, masa ct, kolor, czystość, szlif/polish/symetria, fluorescencja, wymiary, laboratorium + **numer certyfikatu (unikalny, jeśli jest)**, zdjęcia, plik certyfikatu. Partia melee jako jeden byt z liczbą sztuk i masą łączną. | M |
| FR-31 | **Zakup kamienia**: dostawca, nr zamówienia, data, cena w walucie, koszt wysyłki (osobno), kurs (z FR-10 lub ręczny), koszt PLN (liczony), konto płatności, status płatności, status dostawy, dokumenty (proforma, faktura: wiele numerów), komentarz. Jeden zakup może zawierać wiele kamieni. | M |
| FR-32 | **Przeznaczenie kamienia**: na sprzedaż / do zlecenia pracowni (wybór zlecenia) / na potrzeby firmy (wzorcowy, porównawczy) / zwrot / anulowany / zamiana (replacement). Przypięcie kamienia do zlecenia **automatycznie przenosi koszt** do kosztów zlecenia (zastępuje formułę `FILTER` z kluczem tekstowym). | M |
| FR-33 | **Sprzedaż kamienia bez oprawy**: odbiorca (klient), przychód netto, VAT, zysk (liczony), sposób rozliczenia. Zysk = przychód − koszt PLN − wysyłka. | M |
| FR-34 | **Stan magazynu / sejfu**: lista kamieni i wyrobów fizycznie u nas, z lokalizacją (sejf, pracownia, u podwykonawcy, u klienta, w drodze). Filtry: dostępne na sprzedaż, przypisane do zleceń, kamienie porównawcze. | M |
| FR-35 | Jeden rejestr zakupów dla wszystkich lat (bez podziału na zakładki roczne). | M |
| FR-36 | Cennik melee (PLN/ct wg średnicy, nat/LG) jako słownik pomocniczy do wycen. | S |

### 4.5 Zlecenia pracowni (pipeline)

| ID | Wymaganie | Prio |
|---|---|---|
| FR-40 | **Zlecenie**: klient, numer (automatyczny, czytelny, np. `PR-2026-0125`), data, termin (domyślnie +35 dni, konfigurowalne), priorytet, typ zakupu, „high potential”, źródło. | M |
| FR-41 | **Specyfikacja techniczna**: projekt (opis), metal i próba, kolor złota, kamień główny (z magazynu albo powierzony przez klienta), kamienie boczne, oprawa/obrączka, łapki, rozmiar, zdjęcia referencyjne, pliki projektu (STL/3DM), certyfikat, komentarze dla pracowni. | M |
| FR-42 | **Etapy produkcji** z przypisaniem podwykonawcy do etapu: projektowanie → wydruk 3D → odlew → oprawa → wykończenie → grawer → rodowanie → cechowanie → do wysłania → zrealizowane (+ on hold, cancelled). Lista i kolejność etapów konfigurowalna, a etapy można pomijać. | M |
| FR-43 | **Widok kanban i tabela** zleceń z filtrami (status, podwykonawca, termin, priorytet). Oznaczenie zleceń po terminie. | M |
| FR-44 | **Masy**: odlew (g), kamienie (ct → g liczone: 1 ct = 0,2 g), wyrób gotowy (g), metal netto (liczony), ubytek % (liczony według jednej definicji, naprawa B9). Komentarz do pomiaru (np. „z zapięciami”). | M |
| FR-45 | **Pozycje kosztowe** zlecenia: kamień główny (z FR-32 lub ręcznie, gdy kamień powierzony = 0), kamienie boczne, metal (masa odlewu × cena próby z dnia wyceny lub odlewu; „własne złoto klienta” = 0), projekt, druk 3D, odlew, oprawa, wykończenie, grawer, rodowanie, certyfikat, wysyłka, inne. Każda pozycja ma kwotę netto, opcjonalnie walutę i kurs oraz podwykonawcę. | M |
| FR-46 | **Przychód**: kwota netto lub brutto (druga liczona z VAT), zaliczki, numery proformy i faktury, data zakończenia. **GP i GM% liczone**, w kolorze progów FR-23. | M |
| FR-47 | **Wycena wstępna** z kalkulatora (FR-60) zapisana przy zleceniu; porównanie wycena vs koszt rzeczywisty. | M |
| FR-48 | Status prośby o opinię Google (todo, prośba I/II wysłana, wystawiona, nie prosimy, n/a). | S |
| FR-49 | **Karta zlecenia PDF dla podwykonawcy** (bez klienta i kwot) i **potwierdzenie zamówienia PDF dla klienta**. | M |

### 4.6 Portal podwykonawcy

| ID | Wymaganie | Prio |
|---|---|---|
| FR-50 | Podwykonawca po zalogowaniu widzi **tylko zlecenia z przypisanym mu etapem**, z polami technicznymi (FR-41, FR-44), terminem swojego etapu i plikami. | M |
| FR-51 | Może: zmienić status swojego etapu (rozpocząty / gotowy / problem z komentarzem), wpisać masy, dodać zdjęcia i pliki. Nie widzi klienta, kwot, marż ani zleceń innych podwykonawców. **Wymuszone po stronie serwera**, nie tylko w interfejsie. | M |
| FR-52 | Powiadomienie e-mail o przypisaniu etapu i zmianie terminu. Admin/pracownik dostaje powiadomienie o ukończeniu etapu. | S |
| FR-53 | Interfejs mobilny: lista „moje zadania”, zmiana statusu i zdjęcie z aparatu telefonu. | M |

### 4.7 Kalkulatory

Każdy kalkulator ma tryb „szybka wycena” (bez zapisu) i „zapisz jako wycenę” (przypisaną do klienta lub zlecenia, z kopią parametrów FR-13).

| ID | Wymaganie | Prio |
|---|---|---|
| FR-60 | **Wycena pierścionka na zamówienie** w trzech wariantach z arkusza: (I) marża ×2 na całości, (II) pracownia: marża w surowcu (kamienie × mnożnik reguły, złoto × 2, robocizna po kosztach + stała marża), (III) „pracownia” z narzutem na złoto 1,5. Mnożniki z FR-20, ceny z FR-10/12. Naprawione błędy B1, B2, B4. Wynik: cena brutto, koszty netto, zysk netto, GM%, ocena wg progów. | M |
| FR-61 | **Wycena obrączek** (para lub sztuka): metal × narzut (×2 lub ×1,3), kamienie, robocizna, grawer (odcisk palca, tekst), praca ręczna. | M |
| FR-62 | **Wycena ekspertyzy** (wartość rynkowa): kamienie (ct × $/ct wg Rapaport z rabatem × kurs), metal (masa × cena próby), robocizna, korekty procentowe (antyk, ręczna robota, marka, stan, certyfikat, wartość historyczna, rzadkość), marża. Wartości pochodne: rynkowa, komisowa (domyślnie 70%), lombardowa (40–60%), odtworzeniowa (+20%). | M |
| FR-63 | **Wycena kamienia do sprzedaży**: cena $ × marża (reguła lub ręcznie) + dostawa → netto/brutto PLN, zysk (naprawa B13). | M |
| FR-64 | **Skup złota**: masy w różnych próbach → przeliczenie na 999 i wartość wg ceny NBP × współczynnik skupu (domyślnie 90%, konfigurowalny), opcjonalnie rafinacja (−10%). Zapis transakcji skupu z klientem. | M |
| FR-65 | **Catawiki**: (a) kwota dla sprzedawcy z ceny sprzedaży, (b) cena wystawienia z docelowej kwoty. Progi opłaty stałej, prowizja %, VAT, prowizja własna i kurs EUR konfigurowalne. | M |
| FR-66 | **Wycena SKU** (biżuteria na sprzedaż) liczona z FR-70. | M |

### 4.8 Biżuteria na sprzedaż (SKU)

| ID | Wymaganie | Prio |
|---|---|---|
| FR-70 | **Produkt**: SKU (unikalny), nazwa, nazwa marketingowa, rodzaj wyrobu, kolekcja, półka cenowa, kolor złota, rozmiar, masy metalu (585/750), kamienie (z magazynu FR-30 lub opis + koszt), linki (www, wideo 360), flaga „jest na www”, zdjęcia. | M |
| FR-71 | **Koszt** = kamień centralny + boczne + metal (masa × aktualna cena próby) + projekt + wykonanie + odlew + gwarancja/serwis. **Cena** = ręczna lub wg marży sugerowanej. Liczone: marża rzeczywista, zysk netto. Historia zmian ceny (zamiast kolumn NEW/OLD). | M |
| FR-72 | Statusy: na stanie, zarezerwowane, sprzedane (z przypięciem klienta, daty i przychodu). | M |
| FR-73 | **Przeliczenie kosztów po zmianie ceny złota** jednym przyciskiem, z listą produktów, których marża spadła poniżej progu (zastępuje „Zaktualizować ceny zakupu złota!”). | M |

### 4.9 Ekspertyzy i serwis

| ID | Wymaganie | Prio |
|---|---|---|
| FR-80 | **Ekspertyza**: numer (automatyczny), klient, data, rodzaj wyrobu, opis, kamienie (z parametrami), metal i próba, wycena (FR-62), kwota końcowa (ręczna korekta z uzasadnieniem), opłata za ekspertyzę, zdjęcia. | M |
| FR-81 | **PDF ekspertyzy/certyfikatu** w szablonie firmowym (kolory marki z dzisiejszej zakładki `www`). | M |
| FR-82 | **Zlecenie serwisowe**: klient, typ usługi (resizing, repair, appraisal, court expertise, stone replacement, commission, refreshing, purchase, other), przedmiot, priorytet, status, data przyjęcia, termin, przychód netto/brutto, kwota wypłacona (skup, komis), komentarze. | M |
| FR-83 | **Komis**: przedmiot przyjęty w komis, cena minimalna, prowizja, status, rozliczenie. | S |
| FR-84 | **Lead** (dzisiejszy `sales pipeline`): kontakt, kanał, potrzeba, status, konwersja do zlecenia lub sprzedaży. | S |

### 4.10 Finanse i raporty

| ID | Wymaganie | Prio |
|---|---|---|
| FR-90 | **Koszty stałe i operacyjne**: kategoria (ludzie, reklamy Meta/Google, księgowość, SEO, lokal, media, podatki, inne), miesiąc, kwota netto, VAT, opis. Szablony kosztów cyklicznych (co miesiąc). Tylko admin. | M |
| FR-91 | **P&L miesięczny liczony automatycznie**: przychody netto wg strumieni (kamienie / pracownia / sprzedaż SKU / serwis i ekspertyzy / pozostałe), koszty bezpośrednie (COGS z FR-31, FR-45, FR-71), koszty stałe (FR-90), zysk. Uznanie przychodu według daty faktury (konfigurowalne: data faktury lub data realizacji). | M |
| FR-92 | Wykresy P&L: przychody, koszty i zysk po miesiącach; porównanie rok do roku. | M |
| FR-93 | **Raport marż**: per zlecenie, SKU, zakup kamienia; agregaty wg miesiąca, typu zakupu, kategorii kamienia, dostawcy, podwykonawcy, kolekcji. GP, GM%, liczba, średnia. | M |
| FR-94 | **Raport wycena vs realizacja**: różnica między kosztem z wyceny a kosztem rzeczywistym zlecenia. | S |
| FR-95 | **Eksport CSV i XLSX** każdej listy (z aktywnymi filtrami) i raportu; eksport dla księgowej (przychody i koszty miesiąca z numerami dokumentów). | M |
| FR-96 | Ręczna pozycja przychodu/kosztu do P&L (np. przychody pozostałe) z opisem. | M |

### 4.11 Import z arkusza

| ID | Wymaganie | Prio |
|---|---|---|
| FR-100 | **Jednorazowy import** z pliku xlsx (eksport arkusza) zakładek: pipeline, sprzedaż 2025, sprzedaż 2026, stan magazynowy (tylko scalanie, bez duplikatów), sejf, biżuteria na sprzedaż, ekspertyzy, zlecenia, sales pipeline, P&L (koszty stałe i przychody ręczne jako historia), marża (reguły), melee cennik, podwykonawcy. | M |
| FR-101 | **Tryb próbny (dry-run)** z raportem: liczba rekordów na zakładkę, ostrzeżenia (`#REF!`, `#DIV/0!`, formuły zamrożone, brak kursu, nierozpoznany status), proponowane scalenia klientów i dostawców, niedopasowane kamienie ↔ zlecenia. Zatwierdzenie przez admina. | M |
| FR-102 | Import zapisuje przy rekordzie **źródło** (zakładka + wiersz) oraz oryginalne wyrażenie dla kwot wpisanych formułą (np. `=4064/1.23`). | M |
| FR-103 | Po imporcie **raport uzgodnienia**: sumy kosztów, przychodów i zysku na miesiąc w aplikacji vs w arkuszu, z wyjaśnieniem różnic (np. B10, B11, B15). | M |
| FR-104 | Import jest powtarzalny na czystej bazie (do testów), ale w produkcji uruchamiany raz. Po imporcie arkusz przechodzi w tryb tylko do odczytu (ręcznie, w Google). | M |
| FR-105 | Zakładki prywatne i kadrowe (`tato`, `umowa zlecenie`, `subskrypcje`) są **pomijane przez importer** (lista wykluczeń na stałe w konfiguracji). | M |

### 4.12 Dokumenty i pliki

| ID | Wymaganie | Prio |
|---|---|---|
| FR-110 | Załączniki do klienta, kamienia, zlecenia, SKU i ekspertyzy: zdjęcia, PDF certyfikatów, pliki 3D. Podgląd zdjęć. | M |
| FR-111 | PDF: ekspertyza (FR-81), karta zlecenia dla podwykonawcy (FR-49), potwierdzenie i wycena dla klienta (FR-49, FR-60). Szablony z logo i kolorami marki. | M |
| FR-112 | Link do folderu Google Drive przy zleceniu (pole URL). Pełna integracja z Drive: później (C). | M |

### 4.13 Administracja

| ID | Wymaganie | Prio |
|---|---|---|
| FR-120 | Zarządzanie użytkownikami: zaproszenie (e-mail), rola, przypisanie konta do podwykonawcy, blokada. | M |
| FR-121 | **Dziennik zmian (audyt)**: kto, kiedy i co zmienił (stara i nowa wartość) dla kwot, statusów, przypisań, parametrów i reguł marży. Podgląd historii przy rekordzie. | M |
| FR-122 | Ustawienia: VAT, termin domyślny, współczynniki (skup, komis, lombard, naddatek odlewu, 1 ct = 0,2 g), progi GP, numeracja dokumentów. | M |

## 5. Wymagania niefunkcjonalne

| ID | Kategoria | Wymaganie |
|---|---|---|
| NFR-01 | **Skala** | Do ~15 użytkowników, ≤ 5 jednocześnie. Wolumen: dziesiątki zleceń i zakupów na miesiąc, ~1 000 rekordów rocznie, 5+ lat historii. Pliki: do ~5 GB w pierwszych latach. |
| NFR-02 | **Wydajność** | Listy i formularze < 1 s (p95) przy powyższej skali; raport P&L za rok < 3 s; PDF < 5 s. Działa na maszynie z 1 GB RAM (NFR-11). |
| NFR-03 | **Dostępność** | Godziny pracy. Akceptowalne krótkie przerwy na aktualizacje. Brak wymogu wysokiej dostępności (jedna instancja). Monitoring „czy działa” z powiadomieniem e-mail. |
| NFR-04 | **Bezpieczeństwo: uwierzytelnianie** | Wewnętrzni: logowanie kontem Google (domena firmowa). Podwykonawcy: logowanie linkiem e-mail (magic link) lub kontem Google; bez haseł przechowywanych w aplikacji. Sesje wygasają (np. 14 dni, podwykonawca 30 dni na telefonie). |
| NFR-05 | **Bezpieczeństwo: autoryzacja** | Uprawnienia egzekwowane na serwerze dla każdego zapytania; filtrowanie wierszy (podwykonawca: tylko swoje) i pól (bez kwot/klienta). Testy automatyczne macierzy uprawnień z 2.1. |
| NFR-06 | **Bezpieczeństwo: transport i dane** | Tylko HTTPS; nagłówki bezpieczeństwa; pliki wydawane przez krótkotrwałe podpisane linki; sekrety wyłącznie w zmiennych środowiskowych, nie w repozytorium; ograniczenie liczby prób logowania. |
| NFR-07 | **RODO** *(założenie: brak odpowiedzi na pytanie, przyjęto)* | Rejestr danych osobowych klientów; eksport danych klienta (prawo dostępu); anonimizacja klienta na żądanie przy zachowaniu danych finansowych (obowiązki księgowe); minimalizacja: podwykonawca nie widzi danych osobowych. Hosting poza EOG (region USA, NFR-11) jest objęty umową powierzenia Google (DPA) i standardowymi klauzulami umownymi; odnotowane w dokumentacji RODO firmy. |
| NFR-08 | **Audyt** *(założenie)* | FR-121. Dziennik przechowywany ≥ 5 lat i niemodyfikowalny z poziomu UI. |
| NFR-09 | **Kopie zapasowe** *(założenie)* | Codzienny backup bazy i plików poza maszyną aplikacji, retencja 30 dni dziennych + 12 miesięcznych. **RPO ≤ 24 h, RTO ≤ 4 h.** Test odtworzenia raz na kwartał i przed każdą większą zmianą. |
| NFR-10 | **Wersjonowanie wyliczeń** *(założenie)* | FR-13 i FR-21: wynik wyliczenia odtwarzalny po latach (parametry zapisane przy rekordzie). |
| NFR-11 | **Koszt i hosting** | **Faza 1**: lokalnie (docker compose), 0 zł. **Faza 2**: publicznie dostępna, **w Google Cloud, w ramach darmowego planu** (VM e2-micro Always Free, 1 GB RAM, 30 GB dysku, region USA). Jedyny akceptowany koszt to ewentualna domena. Alert budżetowy w GCP. |
| NFR-12 | **Przenośność** | Te same obrazy kontenerów lokalnie i w chmurze; cała konfiguracja przez zmienne środowiskowe (12-factor); baza PostgreSQL i magazyn plików S3-kompatybilny wymienne bez zmian kodu (lokalny ↔ GCS ↔ Cloud SQL). |
| NFR-13 | **Interfejs** | Polski; kwoty w formacie PL (spacja tysięcy, przecinek dziesiętny, „zł”); daty DD.MM.RRRR. Responsywny: desktop do pracy biurowej, telefon dla podwykonawców i szybkiego podglądu. |
| NFR-14 | **Dokładność obliczeń** | Kwoty jako liczby dziesiętne stałoprzecinkowe (bez błędów float), zaokrąglenie do grosza na końcu wyliczenia; kursy z 4 miejscami po przecinku; masy ct 3 miejsca, g 2–3 miejsca. Kalkulatory pokryte testami z przykładami z arkusza (po poprawkach B1–B16). |
| NFR-15 | **Utrzymanie** | Jeden język/stack dla całej aplikacji; migracje bazy wersjonowane; aktualizacja jednym poleceniem; dokumentacja uruchomienia lokalnego i wdrożenia. Możliwość utrzymania przez jednego programistę. |
| NFR-16 | **Obserwowalność** | Logi aplikacji (strukturalne) z rotacją; log błędów; log zadań cyklicznych (NBP, backup) z wynikiem; powiadomienie e-mail o błędzie zadania. |
| NFR-17 | **Dostępność cyfrowa** | Podstawowa: kontrast, obsługa klawiaturą, etykiety pól formularzy. |

## 6. Założenia

1. Liczba użytkowników i wolumen pozostaną na obecnym poziomie przez 1–2 lata.
2. Fakturowanie zostaje w obecnym narzędziu; aplikacja przechowuje numery dokumentów i kwoty.
3. Waluta księgowa to PLN; zakupy w USD/EUR przeliczane kursem z dnia zakupu lub ręcznym (np. kursem płatności).
4. Odpowiedzi na pytania o audyt, backup, RODO i wersjonowanie nie padły. Przyjęto wariant bezpieczny (NFR-07…10).
5. Region USA dla hostingu jest akceptowalny (warunek darmowego planu Google); w przeciwnym razie zob. ścieżkę wzrostu w architekturze.
6. Konto rozliczeniowe Google Cloud (z kartą) zostanie założone przez właściciela.
7. Apps Script w arkuszu nie realizuje logiki biznesowej (do potwierdzenia).

## 7. Pytania otwarte

| # | Pytanie | Wpływ |
|---|---|---|
| Q1 | Co oznaczają kody rozliczenia **F, G, S, U, A**? | Słownik FR-05, raporty |
| Q2 | Którą wersję mnożników uznajemy za obowiązującą: H30 czy H31 (1,2 vs 1,4; gemstones 3 vs 2), oraz kolumna „default”, „new” czy „old” w `marża`? | FR-22 |
| Q3 | Od kiedy przychód trafia do P&L: data faktury, zaliczki czy realizacji? | FR-91 |
| Q4 | Czy podwykonawcy mają widzieć termin całego zlecenia, czy tylko swojego etapu? | FR-50 |
| Q5 | Czy klient końcowy ma mieć wgląd w status (np. link do statusu zamówienia)? Dziś: nie. | Zakres S/C |
| Q6 | Jakie dokładnie wzory PDF (ekspertyza, wycena)? Czy obecny szablon z Google Docs ma być odwzorowany 1:1? | FR-81, FR-111 |
| Q7 | Czy ceny platyny/srebra mają być pobierane automatycznie (NBP publikuje tylko złoto)? | FR-12 |
| Q8 | Czy dane z lat sprzed 2025 (jeśli są poza arkuszem) mają zostać zaimportowane? | FR-100 |
| Q9 | **Ustalone 2026-12-02:** najpierw lokalnie, docelowo `master.ekspert-diamentow.pl` (subdomena; DNS w Cloudflare, strona WordPress bez zmian). Wariant ścieżki `ekspert-diamentow.pl/master` odrzucony: wspólne pochodzenie (origin) z WordPressem i bardziej złożona konfiguracja. | Wdrożenie |

## 8. Kryteria akceptacji MVP

1. Import arkusza przechodzi bez błędów krytycznych; raport uzgodnienia (FR-103) wyjaśnia każdą różnicę sum miesięcznych > 1 zł.
2. Kalkulatory dają wyniki zgodne z arkuszem dla 10 przykładowych przypadków na kalkulator (z wyjątkiem świadomie naprawionych błędów, które opisano w testach).
3. Podwykonawca zalogowany na telefonie widzi tylko swoje zlecenia; próba odczytu cudzego zlecenia lub kwot przez API zwraca 403/404 (test automatyczny).
4. P&L za 2026 liczy się automatycznie i zgadza się z ręcznym P&L po korekcie znanych błędów (B15, B16).
5. Kurs i cena złota z NBP aktualizują się codziennie; wycena zapisana tydzień temu pokazuje parametry z dnia wyceny.
6. Backup odtworzony na czystej maszynie w < 4 h.
7. Aplikacja działa lokalnie (`docker compose up`) i na VM e2-micro z tej samej wersji, różniąc się wyłącznie plikiem zmiennych środowiskowych.
