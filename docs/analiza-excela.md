# Analiza arkusza „Diamond Appraiser Master File”

> Etap 1: jak arkusz działa dziś. Stan na 2026-12-02.

## 1. Źródło i metoda

| | |
|---|---|
| Plik | Google Sheets „Diamond Appraiser Master File”, ID `1rm5Oj-7EWMC8FBniGmr-j6KQ306HV8odG_W4pFQbXzg` |
| Ostatnia modyfikacja | 2026-12-02 06:17 UTC |
| Metoda | Eksport do `.xlsx` przez Google Drive i parsowanie XML (formuły, walidacje, tabele, wykresy, formatowanie warunkowe, komentarze). Tylko odczyt, arkusz nie był zmieniany. |
| Ograniczenia | Formuły dostępne tylko w Google (`ARRAYFORMULA`, `FILTER`) eksport zapisuje jako `__xludf.DUMMYFUNCTION(...)` z ostatnią policzoną wartością. Projekt Apps Script (skrypty Google) nie trafia do eksportu, więc jego istnienie trzeba sprawdzić ręcznie: *Rozszerzenia → Apps Script*. |

W tym dokumencie podaję wyłącznie nazwy kolumn, adresy komórek i wartości parametrów. Nie przepisuję danych osobowych klientów ani zawartości zakładek prywatnych.

## 2. Mapa zakładek (31, w tym 8 ukrytych)

Klasyfikacja: **R** = rdzeń operacyjny (rejestr danych), **K** = kalkulator/parametry, **F** = finanse, **N** = notatki/baza wiedzy, **P** = prywatne lub wrażliwe (poza zakresem aplikacji).

| # | Zakładka | Widoczność | Klasa | Rola | Komórek z danymi / formuł |
|---|---|---|---|---|---|
| 1 | linki | widoczna | N | Linki do sklepów, magazynów branżowych, narzędzi | 284 / 0 |
| 2 | umowa zlecenie | widoczna | P | Rozliczenie godzin, urlopu i wynagrodzenia pracownika | 135 / 53 |
| 3 | podwykonawcy | widoczna | N | Lista odlewni, oprawiaczy, projektantów 3D (stawki w tekście) | 17 / 0 |
| 4 | sales pipeline | widoczna | R (szczątkowy) | Leady sprzedażowe: telefon, osoba, kanał, czego szuka | 14 / 0 |
| 5 | **pipeline** | widoczna | **R** | Zlecenia pracowni (biżuteria na zamówienie): specyfikacja, produkcja, koszty, przychód, marża | 8 516 / 3 291 |
| 6 | melee cennikct | ukryta | K | Cennik melee (naturalne / LG) wg średnicy, PLN/ct | 74 / 0 |
| 7 | zlecenia | widoczna | R | Zlecenia serwisowe: ekspertyza, zmiana rozmiaru, wymiana kamienia, komis, skup | 131 / 4 |
| 8 | catawiki | widoczna | K | Kalkulator aukcji Catawiki: kwota dla sprzedawcy i cena wystawienia | 93 / 26 |
| 9 | **P&L** | widoczna | **F** | Miesięczne koszty i przychody netto, zysk, 2 wykresy | 292 / 90 |
| 10 | subskrypcje | ukryta | P | Subskrypcje narzędzi (zawiera klucze licencji i loginy) | 32 / 0 |
| 11 | skup złota | widoczna | K | Kalkulator skupu złota wg próby (cena NBP × 90%) | 94 / 44 |
| 12 | pakowanie | widoczna | N | Standard pakowania wg progu wartości zamówienia | 86 / 0 |
| 13 | wycena diamentu - kalkulator | widoczna | K | Cena kamienia: cena $ × marża + dostawa, × kurs, × VAT | 57 / 19 |
| 14 | kalkulator marży | ukryta | K | Marża i podatek dla pojedynczego kamienia (USD/PLN) | 48 / 14 |
| 15 | master stones | ukryta | N | Tabela kamieni wzorcowych (kolor → wysokość) | 81 / 0 |
| 16 | **wycena biżuterii - kalkulator** | widoczna | **K (HUB)** | Główny kalkulator i **źródło parametrów** (ceny złota, kurs, mnożniki marży) dla innych zakładek | 425 / 136 |
| 17 | obrączki | widoczna | K | Wycena obrączek: dwa warianty marży | 106 / 37 |
| 18 | **sprzedaż 2025** | widoczna | **R** | Zakupy i odsprzedaż kamieni w 2025 r. (dostawca, koszt, przychód, status) | 2 977 / 289 |
| 19 | **sprzedaż 2026** | widoczna | **R** | j.w. dla 2026 r. Źródło kosztu kamienia dla `pipeline` | 7 157 / 704 |
| 20 | marża | widoczna | K | Tabela mnożników marży wg typu kamienia i przedziału ct, B2B, grupy | 235 / 15 |
| 21 | prompty | widoczna | N | Prompty do retuszu zdjęć AI | 24 / 0 |
| 22 | **biżuteria na sprzedaż** | widoczna | **R** | Katalog gotowych wyrobów (SKU): koszt, cena, marża, status | 1 730 / 548 |
| 23 | stan magazynowy | ukryta | R (duplikat) | Wcześniejsza kopia rejestru zakupów 2025 | 689 / 101 |
| 24 | to buy | widoczna | N | Lista sprzętu do kupienia | 25 / 0 |
| 25 | sejf | widoczna | R | Wyroby i kamienie w sejfie, kamienie dostępne na sprzedaż (z certyfikatem) | 178 / 0 |
| 26 | ekspertyzy | ukryta | R | Rejestr ekspertyz z wyliczeniem wartości (kamień + złoto + robocizna + marża) | 380 / 72 |
| 27 | tato | widoczna | P | Prywatne rozliczenia rodzinne | 160 / 11 |
| 28 | www | widoczna | N | Paleta kolorów marki | 58 / 0 |
| 29 | eventy | widoczna | N | Targi branżowe | 78 / 0 |
| 30 | hotele lux Krk | ukryta | N | Lista hoteli | 52 / 0 |
| 31 | konkurencja | ukryta | N | Linki do konkurencji | 106 / 0 |

Arkusz pełni więc naraz cztery role: system obsługi zamówień, rejestr zakupów i magazynu, zestaw kalkulatorów cenowych oraz budżet firmy. Do tego dochodzą notatki i dane prywatne.

## 3. Struktura zakładek rdzenia: kolumny i typy

Legenda typów: `txt` tekst, `num` liczba, `PLN`/`USD`/`EUR` kwota, `ct` karaty, `g` gramy, `%` udział, `date` data (numer seryjny), `list[...]` lista z walidacją, `bool` pole wyboru, `url` link, `f` kolumna liczona formułą.

### 3.1 `pipeline`: zlecenia pracowni (tabela `Tabela1`, A1:AW1005, 124 rekordy)

| Kol. | Nazwa | Typ | Uwagi |
|---|---|---|---|
| A | Client name | txt | Klient wpisywany ręcznie, bez ID (B2C lub firma B2B) |
| B, C | Email, Phone | txt | Dane osobowe |
| D | Design | txt | Opis wyrobu |
| E | Designer | list[8 projektantów / CG Trader] | |
| F | Setter | list[5 oprawiaczy, w tym „Other” i konta „_old”] | |
| G | Google Drive # | txt | Numer folderu na Drive |
| H | Order # | num | Numer zamówienia (częściowo numer seryjny daty) |
| I | Order Date | date | |
| J | Priority | list[Urgent, High, Medium, Low, Done, Very Low, On Hold] | Skala kolorów (CF) |
| K | Gold Color | list[White, Yellow, Rose, Mix, Platinum] | |
| L | Alloy | list[585, 750, 950] | **Klucz do ceny złota w kalkulatorze** |
| M, N | Main stone, Main stone - total ct weight | txt, ct | |
| O, P | Side stones, Side stones - total ct weight | txt, ct (f) | P czasem `=0.38+0.37` albo `IF(O="n/a",0,…)` |
| Q, R, S | Stone Setting + Band, Prongs, Size | txt | |
| T, U | Reference Image, Comments | url/txt | |
| V | Certificate | txt | Np. „IGI LG…”, „N/A”. **Klucz łączenia z `sprzedaż 2026`** |
| W | Deadline | date (f) | `=IF(I<>"", I+35, "brak terminu")` (stałe 35 dni) |
| X | Status | list[todo, projektowanie, wydruk 3D, odlew, oprawa, wykończenie, grawer, rodowanie, cechowanie, do wysłania, zrealizowane, on hold, cancelled] | Filtr tabeli + CF |
| Y | Main Stone PLN Net | PLN (f) | Pobierany z `sprzedaż 2026` (rozdz. 4.2) |
| Z | Side Stones PLN Net | PLN | Ręcznie, często `=6.37*3.7` (USD × kurs wpisany ręcznie) |
| AA | Gold PLN | PLN (f) | `=IFERROR(AI*VLOOKUP(L,'wycena biżuterii - kalkulator'!S:U,3,FALSE),0)` |
| AB | Design PLN | PLN | |
| AC | Setting | PLN | |
| AD | Total Cost Net | PLN (f) | `=Y+Z+AA+AB+AC` |
| AE | Invoice Net | PLN | Ręcznie jako `=4064/1.23` (brutto / VAT) |
| AF | Gross Profit | PLN (f) | `=AE-AD` |
| AG | Invoice # | txt | Numery proformy i faktury w jednej komórce |
| AH | Completion Date | date | |
| AI | Casting Weight (g) | g (f) | Ręcznie albo `=AL*1.25` / `=AL*1.2` (naddatek na odlew) |
| AJ | Stone Weight (g) | g (f) | `=(N+P)*0.2` (1 ct = 0,2 g) |
| AK | Jewelry Weight (g) | g | |
| AL | Jewelry - Stone (g) | g (f) | `=AK-AJ` |
| AM | Material Loss % | % (f) | `=(AI-AL)/AI` |
| AN, AO | Comments 2, Internal Comments | txt | |
| AP | Realizacja dla klienta | num (0/1) | |
| AQ | Miesiąc | txt | Nazwa miesiąca wpisywana ręcznie, powiela kolumnę I |
| AR | Własne złoto | num (0/1) | |
| AS | Opinia | list[prośba I wysłana, prośba II wysłana, opinia wystawiona, nie prosimy o opinię, n/a, todo] | Status prośby o opinię Google |
| AT | Diament | list[NAT, LAB, n/a, GEM] | |
| AU | GM% | % (f) | `=AF/AE` |
| AV | Purchase Type | list[Engagement, Self-Purchase, Gift Milestone, High-Value Collector, B2B, Wedding Band, KA:MA, Karolina] | |
| AW | High Potential | list[Yes, No, n/a] | |

Walidacja niestandardowa (`AND(ISNUMBER(P2), NOT(data))`) wymusza liczby w P, Y:Z, AB:AF, AM, AU.

### 3.2 `sprzedaż 2025` / `sprzedaż 2026`: zakupy i odsprzedaż kamieni (137 / 261 rekordów)

Wiersz 1 to **parametry kursów** wpisane ręcznie. W 2026: A1 = 4.3, B1 = 4.25, C1 = 3.7, D1 = 3.8 (EUR i USD w dwóch wariantach). W 2025: B1 = 4.3, C1 = 3.7. Nagłówki są w wierszu 2.

| Kol. 2026 (2025) | Nazwa | Typ | Uwagi |
|---|---|---|---|
| A | miesiąc | txt | Nazwa miesiąca |
| B | data zamówienia | date | |
| C | koszt pln | PLN (f) | `=D*$B$1` albo `=D*$C$1`. Kurs wybierany ręcznie przez wskazanie komórki |
| D | koszt eur (2025: usd/eur) | USD/EUR | Często `=cena+14.99` / `+17.99` (opłata za wysyłkę wpisana w formułę) |
| E–I | nat diamond, lab-grown, nat melee, lg melee, gemstone | num | Liczba sztuk w kategorii |
| J | przychód netto | PLN (f) | Ręcznie: `=X/1.23` albo `=C*mnożnik` (1.2–5.5) |
| K | zysk | PLN (f) | `=J-C`. K1 = suma (błąd zakresu, rozdz. 8) |
| L | dostawca | list[Idex, Nivoda, Windiam, Hardleo, The South Sea Pearl] (2025: Idex, MCD, Nivoda) | |
| M | status płatności | list[do zapłaty, w rozliczeniu ($845-287$), zapłacone] | Wartość listy zawiera konkretną kwotę |
| N | konto | txt | Z jakiego konta zapłacono |
| O | # zamówienia | txt | Numer u dostawcy |
| P | przedmiot zamówienia | txt | Opis kamienia: kształt, ct, kolor, czystość, certyfikat |
| Q | certyfikat (tylko 2026) | txt | Np. „GIA 6532…”. **Klucz łączenia z pipeline** |
| R | realizacja wyrobu (tylko 2026) | bool | Kamień przeznaczony do zlecenia pracowni |
| S (2025: Q) | zdjęcie ze stanu | list[tak, na sprzedaż, zwrot, nie, na potrzeby działalności, anulowane, replacement] | CF: podświetlenie niepustych |
| T (2025: R) | odbiorca | txt | Klient. **Klucz łączenia z pipeline** (= `pipeline!A`) |
| U (2025: T) | status zamówienia | list[do przekazania, oczekuje na dostawę, odłożone, zrealizowane, w przygotowaniu, zwrot, oczekuje na wysyłkę, anulowane, replacement] | |
| V (2025: U) | rozliczenie | list[F, G, S, U, A] | Kody rozliczenia, np. F = faktura, G = gotówka (znaczenie liter do potwierdzenia) |
| W | kamienie boczne | num | |
| X, Y (2025: V, W) | proforma, faktura | txt | Numery dokumentów |
| Z (2025: X) | komentarz | txt | |

### 3.3 `biżuteria na sprzedaż`: katalog SKU (44 pozycje, nagłówek w wierszu 3)

Kolumny: Lp., Link, Video 360, Jest na www, Rodzaj wyrobu, Nazwa, Diamenty `list[naturalne, laboratoryjne]`, Kamień główny, Certyfikat, Kamienie boczne, Rozmiar, Masa wyrobu 585 (g), Masa wyrobu 750 (g), Kolor złota `list[żółte, białe, różowe, mix]`, Cena brutto, Kolekcja `list[Eternal, Everlove, Everlight, Opus, City, Line, Audrey, n/a, Man]`, Półka cenowa `list[Prestige, Hero, Core, Entry, Pracownia]`, Marża sugerowana, Marża rzeczywista (f), Cena sprzedaży brutto [NEW], Cena sprzedaży brutto [OLD], Zysk netto (f), Status `list[na stanie, sprzedane]`, Nazwa marketingowa, SKU, Koszt kamienia centralnego netto pln, Koszt kamieni bocznych netto pln, Cena złota/g 585 (f), … z marżą (f), Cena złota/g 750 (f), … z marżą (f), Koszt złota 585 / 750 (f), Projekt, Wykonanie, Odlew, Gwarancja/serwis, Koszt netto (f), VAT, Koszt + VAT (f), Zysk netto (f).

Kluczowe formuły:
- `AB = 'wycena biżuterii - kalkulator'!$U$14` (cena złota 585/g, 44×) i `AD = …!$U$13` (750/g, 44×)
- `AF = L*AB`, `AG = M*AD`
- `AL = Z+AA+AF+AG+AH+AI(+AJ+AK)`: dwa warianty sumy w różnych wierszach
- `O = AN*R`, `S = U/AN` lub `T/AN`, `V = T/1.23-AL` lub `U/1.23-AL`: warianty mieszają cenę NEW i OLD
- Koszty kamieni wpisywane jako `=440*3.7`, `=700*4.1`, `=420*3.65`, czyli z kursem zaszytym w formule

Komórka H1 zawiera ręczne przypomnienie „Zaktualizować ceny zakupu złota!”.

### 3.4 `ekspertyzy` (ukryta, 14 rekordów)

Kolumny: Numer ekspertyzy, Wyrób `list[pierścionek, kolczyki, naszyjnik, bransoletka, pozostałe]`, Liczba kamieni, Kamień centralny [ct], Kamienie boczne [ct], Parametry, Cut, Fluo, $ Value/ct (−30% Rapaport), Kurs usd, Wartość total (f `=D*I*J`), Masa złota [g], Próba, Cena złota/uncja, 1 uncja [g], Cena/1g pr. 999 (f), Czyste złoto, Wartość 1 g dla próby (f), wartość total (f), Koszt pracy jubilerskiej, Marża, Kwota total (f `=(K+S+T)*U+(K+S+T)`), Kwota final na ekspertyzie (ręcznie, zaokrąglona), Komentarz oraz tabela pomocnicza „Czynnik / Korekta ceny / Uwagi” (antyk, ręczna robota, marka…).

### 3.5 Pozostałe rejestry

- **`zlecenia`** (serwis, 21): Client Name, E-mail, Telefon, Service Type `list[Resizing, Repair, Appraisal, Court expertise, Stone replacement, Commission, Refreshing, Gold / Diamond Purchase, Other]`, Item, Priority, Status `list[todo, in progress, done, on hold, cancelled]`, Date (*nazwa miesiąca*), Deadline, Revenue (brutto), Revenue NET (f `=J/1.23`), Outcome (kwota wypłacona w skupie), Comments.
- **`stan magazynowy`** (ukryta, 69): kopia pierwszych kolumn `sprzedaż 2025` (te same pozycje, te same numery zamówień i faktur) z kolumnami odsprzedaży L:Q.
- **`sejf`**: dwie listy: wyroby i kamienie w sejfie (carat, color/clarity, ilość, uwagi) oraz kamienie dostępne na sprzedaż z certyfikatem.
- **`sales pipeline`**: 4 leady (telefon, osoba, kanał, potrzeba).

## 4. Formuły i logika obliczeń

### 4.1 Kalkulator `wycena biżuterii - kalkulator` (HUB parametrów)

Zakładka zawiera sześć niezależnych kalkulatorów i **blok parametrów rynkowych**, z którego korzystają inne zakładki.

**Blok parametrów (kolumny S:AB):**

| Komórka | Znaczenie | Wartość / formuła | Używane przez |
|---|---|---|---|
| T1 | cena złota 999/g NBP | 558.64 (ręcznie) | T7 |
| T2 | cena Tavex / 10 g 999 | 5712.69 (ręcznie) | – |
| T3 | cena złota USD/uncja | `=4875.51` (ręcznie) | U3, T25 |
| T4 | kurs NBP USD | 3.5749 (ręcznie) | U3, T25 |
| T12 | cena złota 999 / 10 g PLN | **5900 (ręcznie)** | U13, U29 |
| S13 / U13 | „750” / cena 750 za 1 g | `=$T$12/T13`, gdzie T13 = 10/75×100 → **442.50** | pipeline!AA, biżuteria!AD, obrączki, K13, Q13 |
| S14 / U14 | „585” / cena 585 za 1 g | **345.15 wpisane na sztywno** (nie formuła!) | pipeline!AA, biżuteria!AB, obrączki, H8, K12, Q12 |
| S15 / U15, S16 / U16 | 375 / 333 za 1 g | 221.25 / 196.47 (ręcznie) | obrączki |
| U8, U9 | skup 750 / 585 (−10%) | `=T7*0.75*0.9`, `=T7*0.585*0.9` | – |
| T25:V25 | cena 999/750/585 z uncji | `=T3*T4/S25`, `×0.75`, `×0.585` | – |
| W1:AB6 | historia cen (data, USD/oz, Tavex/10 g, 585/g, 750/g, NBP/g) | kilka wierszy ręcznie | – |
| H28 | kurs dolara | **4.1 (ręcznie)** | H3, H5, K3, K7, Q3, Q7, K30, K33, K39, K46 |
| G30/H30, G31/H31 | kategoria kamienia → mnożnik marży (IFS) | lista 16 kategorii, rozdz. 4.3 | K4/Q4, K8/Q8, K30, K39 |

Pipeline wyszukuje cenę złota funkcją `VLOOKUP(L, S:U, 3)`. Szuka próby (585/750/950) w kolumnie S i bierze wartość z U. Ten sam zakres S:U ma jednak w innych wierszach etykiety tekstowe i liczby („750.0” w S13, „585.0” w S14), więc wynik zależy od tego, że pierwsze trafienie wypada w wierszu 13/14. Dla próby **950** (platyna) w kolumnie S nie ma wartości „950”, więc `IFERROR(...,0)` zwraca koszt złota = 0.

**Kalkulatory w tej zakładce:**

1. **Wycena ekspertyza (A:E):** wartość kamieni (USD × kurs D3) + złoto (masa × D12 × próba) + platyna + robocizna = koszt bazowy D19. Korekty procentowe D20:D27 (antyk, ręczna robota, marka, stan, certyfikat, wartość historyczna, rzadkość) dają D28. Marża 30% (D29), wartość rynkowa D30 = D28 + D29 i wartość komisowa D31 = D30 × 0.7. Notatki wyjaśniają relacje GIA / IGI / brak certyfikatu.
2. **Pierścionek na zamówienie I: marża 100% (G:H):** `H16 = ((H3+H5+H8+H9+H10+H11+H12+H13)*H14)*H15`, czyli koszty × 2 × VAT; `H18 = H16/H15 − H17`. Wejścia w H20:H27.
3. **Pierścionek II (pracownia): marża w surowcu (J:K):** kamienie × mnożnik IFS, złoto × cena × 2, robocizna po kosztach, + stała marża H29 = 200 zł. `K20 = (K5+K9+K12+…+K18)*K19`; `K21` (koszty) zasila M2.
4. **Analiza rentowności (M:N):** COGS (M2 = K21), przychód (M3 ręcznie), GP = M3 − M2, GM% = M4 / M3. CF na M4 i progi GP: < 3 000 zł „nie przyjmujemy / podnosimy cenę”, 3–7 tys. standard, > 7 tys. atrakcyjne, > 20 tys. high-value.
5. **Wycena – pracownia (P:Q):** jak II, ale złoto × 1.5 (585) / × 1.4 (750).
6. **Wycena obrączek (J27:K47):** złoto × 2 lub × 1.3 + kamienie × mnożnik + robocizna, oraz cennik tekstowy (500 zł/g z robocizną, grawer 200 zł, …).

### 4.2 Powiązanie `pipeline!Y` ← `sprzedaż 2026` (formuła tylko-Google)

```
Y2 = ARRAYFORMULA(IF(A2:A1005="", "",
       IF(V2:V1005="N/A", 0,
         IFERROR(VLOOKUP(A2:A1005 & "|" & V2:V1005,
            FILTER({'sprzedaż 2026'!T:T & "|" & 'sprzedaż 2026'!Q:Q, 'sprzedaż 2026'!C:C},
                   'sprzedaż 2026'!R:R = TRUE), 2, FALSE), ""))))
```

Koszt kamienia głównego w zleceniu to koszt PLN z rejestru zakupów 2026 dla wiersza z **identycznym tekstem** `odbiorca|certyfikat` i zaznaczonym polem „realizacja wyrobu”. Konsekwencje:
- Każda różnica w pisowni klienta albo certyfikatu (spacja, wielkość liter, prefiks „GIA ”) po cichu daje pusty koszt.
- Zakupy z 2025 nie są uwzględniane. Zlecenia z kamieniem kupionym w 2025 mają Y puste lub 0.
- Przy kilku kamieniach z tym samym kluczem liczy się tylko pierwszy.
- Poza Google (eksport, Excel) wartości są zamrożone.

### 4.3 Mnożniki marży: trzy niezależne kopie

Ta sama reguła „kategoria kamienia + przedział ct → mnożnik” istnieje w trzech miejscach:
- `marża!A3:K19`: tabela z kolumnami default / new / % old / old / B2B 1-10 / 11-50 / 51+, grupy A/B/C (rabaty kwotowe);
- `wycena biżuterii - kalkulator!H30` i `H31`: dwie formuły `IFS` z 16 kategoriami;
- `obrączki!C36` i `C37`: kopie tych samych IFS.

Wartości w kopiach się różnią (rozdz. 8). Dodatkowo `kalkulator marży!I2:I9` zawiera **inną**, tekstową politykę marż wg masy (do 0.5 ct 40%, 0.51–0.59 45%, …).

### 4.4 Wzorce formuł w pozostałych zakładkach

| Zakładka | Wzorzec |
|---|---|
| sprzedaż 2025/2026 | `C = D*$X$1` (kurs), `K = J-C`, `J = brutto/1.23` lub `C*mnożnik`, `K1 = SUM(K3:Kn)` |
| biżuteria na sprzedaż | ceny złota z kalkulatora, koszt = suma składników, marża = cena / koszt |
| obrączki | ceny złota `'wycena biżuterii - kalkulator'!U13..U15`, kurs z C34, mnożniki IFS |
| ekspertyzy | wartość kamienia `ct × $/ct × kurs`, złoto `masa × (cena uncji / 31.1035) × próba × kurs`, `+marża` |
| skup złota | przeliczenie masy między próbami `E × (próba_z / próba_do)`, cena skupu = NBP × 0.9 |
| catawiki | progi opłaty stałej `INDEX(H4:H10, MATCH(cena, G4:G10, 1))`, prowizja 12.5%, VAT 23%, prowizja własna 5–10%. Odwrotne wyliczenie ceny wystawienia `(kwota + opłata×(1+VAT)) / (1 − 0.225×(1+VAT))` |
| wycena diamentu | `D = A*B+C`, `I = (A*B+C)*F`, `J = (A*B+C20)*F*H` |
| kalkulator marży | cena sprzedaży = zakup × (1 + marża), podatek 9%, VAT 23% |
| P&L | `C4 = SUM(C5:C17)`, `C19 = SUM(C20:C23)`, `C24 = C19-C4`, `C8 = C29`, `C29 = SUM(C27:C28)`; większość komórek miesięcznych to stałe |
| umowa zlecenie (P) | urlop proporcjonalny, stawka × godziny. Poza zakresem |

## 5. Zależności między zakładkami

```mermaid
flowchart LR
  subgraph PARAM["Parametry (ręczne)"]
    KAL["wycena biżuterii - kalkulator<br/>U13/U14 cena złota/g, H28 kurs USD,<br/>H30/H31 mnożniki IFS"]
    S26K["sprzedaż 2026 A1:D1<br/>kursy EUR/USD"]
    S25K["sprzedaż 2025 B1:C1<br/>kursy"]
  end
  subgraph REJ["Rejestry"]
    PIPE["pipeline<br/>zlecenia pracowni"]
    S26["sprzedaż 2026<br/>zakupy kamieni"]
    S25["sprzedaż 2025"]
    BIZ["biżuteria na sprzedaż<br/>SKU"]
    MAG["stan magazynowy<br/>(kopia 2025)"]
    EKS["ekspertyzy"]
    ZL["zlecenia (serwis)"]
  end
  OBR["obrączki"]
  MAR["marża (tabela mnożników)"]
  PL["P&L (ręczny) + 2 wykresy"]

  KAL -- "VLOOKUP(L,S:U,3) ×341" --> PIPE
  KAL -- "=U14 / =U13 ×88" --> BIZ
  KAL -- "U13..U15 ×4" --> OBR
  S26 -- "ARRAYFORMULA+FILTER<br/>klucz odbiorca|certyfikat" --> PIPE
  S26K --> S26
  S25K --> S25
  S25 -. "ręczne kopiowanie" .-> MAG
  MAR -. "ręcznie przepisane do IFS" .-> KAL
  MAR -. "ręcznie" .-> OBR
  PIPE -. "ręczne podsumowanie" .-> PL
  S26 -. "ręczne podsumowanie" .-> PL
  ZL -. "ręcznie" .-> PL
```

Linie ciągłe to formuły, przerywane to ręczne przenoszenie danych.

| Od | Do | Mechanizm | Liczba odwołań |
|---|---|---|---|
| wycena biżuterii - kalkulator!S:U | pipeline!AA | `VLOOKUP` po próbie | 341 |
| wycena biżuterii - kalkulator!U13/U14 | biżuteria na sprzedaż!AB/AD | odwołanie bezwzględne | 88 |
| wycena biżuterii - kalkulator!U13:U15 | obrączki!C9:C10, F7:F8 | odwołanie **względne** (`U{r+5}` itp.) | 4 |
| sprzedaż 2026!T,Q,R,C | pipeline!Y | `ARRAYFORMULA`/`FILTER`/`VLOOKUP` | 1 formuła tablicowa → 1 004 wiersze |
| P&L!C2:N2, C4:N4, C19:N19 | wykresy „Koszty”, „Zyski” | seria wykresu | 2 |

Pozostałe zakładki nie mają odwołań do innych zakładek.

## 6. Obiekty arkusza

| Obiekt | Stan |
|---|---|
| **Makra VBA** | Brak (Google Sheets nie obsługuje VBA). Apps Script: do ręcznej weryfikacji. |
| **Nazwane zakresy** | `MY_FUNCTION1 = LAMBDA(if(pipeline!$O$109=n/a))`: niepoprawna (LAMBDA bez parametrów, `n/a` bez cudzysłowu), nigdzie nieużywana. Poza tym tylko systemowe `_xlnm._FilterDatabase` dla pipeline (A1:AW1005), sprzedaż 2025 (A2:AN140), sprzedaż 2026 (A2:AP1016), biżuteria na sprzedaż (A3:AU52), stan magazynowy (A2:AC69). |
| **Tabele** | `Tabela1` = pipeline A1:AW1005 (49 kolumn, filtr po Status); `Table_1` (zlecenia A1:G1) i `Table_2` (B3:C3): szczątkowe, bez znaczenia. |
| **Tabele przestawne** | Brak. |
| **Wykresy** | 2 w P&L: „Zyski” (C19:N19) i „Koszty” (C4:N4) według miesięcy C2:N2. |
| **Walidacje** | 32 reguły list (wypisane w rozdz. 3), 1 reguła niestandardowa „liczba, nie data” w pipeline i 1 pusta reguła (pipeline G, U). Listy są zaszyte w regułach, nie pochodzą z zakresów słownikowych. Walidacja kategorii kamienia w kalkulatorze i obrączkach jest sklejana `"…nat"&"uralne…"` (obejście limitu długości). |
| **Formatowanie warunkowe** | pipeline: X2:X25 (niepusty status), skala kolorów J (priorytet); kalkulator M4: progi GP 3 000 / 7 000 / 20 000; sprzedaż 2025 Q, 2026 S: podświetlenie niepustych. |
| **Komentarze** | 5 komentarzy wątkowych w pipeline (AK86, D30, AI87, AI50, AS98). Opisują, jak mierzono masę („z zapięciami”, „bez łańcuszka”) i co jest „do sprawdzenia”. Ta wiedza istnieje tylko w komentarzach. |
| **Pola wyboru** | sprzedaż 2026!R (realizacja wyrobu). |

## 7. Przepływ danych: wejście → obliczenie → wynik

```mermaid
flowchart TB
  subgraph IN["WEJŚCIA (ręczne)"]
    R1["Parametry rynkowe:<br/>cena złota, kursy USD/EUR, VAT"]
    R2["Zakup kamienia:<br/>dostawca, cena USD/EUR + wysyłka, certyfikat"]
    R3["Zlecenie klienta:<br/>specyfikacja, próba, kamienie, termin"]
    R4["Dane produkcji:<br/>masy (odlew, wyrób), koszty projektu i oprawy"]
    R5["Faktura sprzedaży:<br/>kwota brutto"]
    R6["Koszty stałe:<br/>ludzie, reklamy, lokal, księgowość"]
  end
  subgraph CALC["OBLICZENIA"]
    C1["koszt kamienia PLN = cena × kurs"]
    C2["koszt złota = masa odlewu × cena/g wg próby"]
    C3["koszt zlecenia = kamień + boczne + złoto + projekt + oprawa"]
    C4["przychód netto = brutto / 1.23"]
    C5["GP = przychód − koszt; GM% = GP / przychód"]
    C6["cena ofertowa = (koszty × mnożnik marży) × VAT"]
  end
  subgraph OUT["WYNIKI"]
    O1["zysk per zakup kamienia"]
    O2["GP / GM% per zlecenie"]
    O3["cena i marża per SKU"]
    O4["wycena dla klienta / ekspertyza"]
    O5["P&L miesięczny + wykresy"]
  end
  R2 --> C1 --> O1
  R1 --> C1
  R1 --> C2
  R4 --> C2
  C1 --> C3
  C2 --> C3
  R3 --> C3
  R5 --> C4 --> C5
  C3 --> C5 --> O2
  R1 --> C6 --> O3
  C6 --> O4
  O1 -. ręcznie .-> O5
  O2 -. ręcznie .-> O5
  R6 --> O5
```

Cykl życia zlecenia pracowni w dzisiejszym arkuszu:
1. Lead (`sales pipeline` lub poza arkuszem) → wycena w kalkulatorze (kopiowana ręcznie do oferty).
2. Nowy wiersz w `pipeline` (dane klienta, specyfikacja, status `todo`).
3. Zakup kamienia → wiersz w `sprzedaż 2026` z odbiorcą, certyfikatem i polem „realizacja wyrobu” → koszt pojawia się w `pipeline!Y`, jeśli klucze są identyczne.
4. Produkcja: statusy projektowanie → wydruk 3D → odlew → oprawa → … → zrealizowane. Masy wpisywane po odlewie.
5. Faktura: kwota brutto ręcznie jako `=X/1.23`, numer w AG.
6. Koniec miesiąca: P&L uzupełniany ręcznie.

## 8. Ryzyka, błędy i ukryte założenia

### 8.1 Błędy w formułach (potwierdzone w komórkach)

| # | Miejsce | Problem | Skutek |
|---|---|---|---|
| B1 | `wycena biżuterii - kalkulator!Q20` | `=Q3+Q7+(Q10*X14)+(Q11*X13)+…` odwołuje się do **X13/X14 (puste)** zamiast U13/U14 | Koszt złota w wariancie „Wycena – pracownia” = 0 → zawyżony zysk Q21 |
| B2 | kalkulator!Q13 | `=Q11*U13*1.4` przy etykiecie „z marżą (+50%)” (Q12 ma 1.5) | Niespójna marża na złocie 750 |
| B3 | kalkulator!H30 vs H31 (i obrączki!C36 vs C37) | Dwie wersje IFS: „barwne naturalne 1.5-1000 ct” = 1.2 vs 1.4; „gemstones” = 3 vs 2 | Mnożnik zależy od tego, którą komórkę wybrano |
| B4 | kalkulator!K43 | `=H51`: komórka pusta | Marża w wycenie obrączek = 0 |
| B5 | kalkulator!U14 | 345.15 wpisane na sztywno, a U13 liczone z T12 | Cena 585 nie zmienia się po aktualizacji T12 |
| B6 | kalkulator!S:U + pipeline!AA | Brak wiersza dla próby **950** (platyna) | Koszt metalu dla platyny = 0 (ukryte przez `IFERROR`) |
| B7 | pipeline!AM61 | `=(#REF!-AL61)/#REF!` | Błąd, utracona masa odlewu |
| B8 | pipeline!AA62, AM62 | Odwołanie do `AI61` (wiersz wyżej) zamiast `AI62` | Koszt złota i ubytek liczone z masy innego zlecenia |
| B9 | pipeline!AM18:AM19 | `=(AI-AJ)/AI` zamiast `=(AI-AL)/AI` jak w pozostałych | Inna definicja ubytku materiału |
| B10 | sprzedaż 2025!K1 | `=SUM(K3:K37)` przy danych do wiersza ~140 | Suma zysku pomija ~100 rekordów |
| B11 | sprzedaż 2026!K1 | `=SUM(K3:K30)` przy 261 rekordach | Suma zysku pomija ~230 rekordów |
| B12 | sprzedaż 2026!D163 | `=C163/B1`: odwołanie względne do kursu | Po skopiowaniu formuły wskaże złą komórkę |
| B13 | wycena diamentu!J2 | `=(A2*B2+C20)*F2*H2` zamiast C2 | Cena brutto bez kosztu dostawy |
| B14 | wycena diamentu!O7:Q7 | `=N7/H7` przy pustym H7 | `#DIV/0!` |
| B15 | P&L!M4 | `=SUM(M5:M17)+SUM(M27:M28)`, a M8 (Reklamy) już zawiera M27:M28 | Reklamy policzone podwójnie w listopadzie |
| B16 | P&L!C4 vs O4 | `SUM(C5:C17)` vs `SUM(O5:O15)` | Niespójne zakresy sum kosztów |
| B17 | nazwa `MY_FUNCTION1` | Niepoprawna składnia LAMBDA | Martwy obiekt, mylący |
| B18 | pipeline: pusta reguła walidacji na G2:G1005 i U2:U1005 | Reguła bez typu i formuły (pozostałość) | Brak skutku, do usunięcia |
| B19 | kalkulator!D16 | „Wartość złota 750” to stała 0, a nie `=D8*D14` | Złoto 750 nie jest wliczane do wyceny ekspertyzy |
| B20 | kalkulator!D19 | `=D4+D6+D15+D16+D18` pomija D17 (wartość platyny) | Platyna nie wchodzi do kosztu bazowego ekspertyzy |
| B21 | catawiki!E10, E14 | Mianownik `1−0,225×(1+VAT)` dolicza VAT także do prowizji własnej (10%), choć kontrola E25 liczy ją bez VAT | Cena wystawienia zawyżona: dla celu 150 000 zł kontrola E25 pokazuje 154 772 zł; poprawna cena to ok. 201 075 zł zamiast 207 469 zł |

### 8.2 Ręczne kroki

- **Ceny złota i kursy walut wpisywane ręcznie** w co najmniej 6 miejscach (kalkulator T1, T3, T4, T12, U14, H28, D3, D12; sprzedaż A1:D1; skup złota B3, B5, B8; ekspertyzy J, N; obrączki C34; kalkulator marży A2). Przypomnienie „Zaktualizować ceny zakupu złota!” potwierdza, że ten proces jest manualny.
- **Kurs zaszyty w formule** (`=440*3.7`, `=6.37*3.7`, `=700*4.1`, `=420*3.65`): nie da się odtworzyć, z jakiego dnia był kurs.
- **Kwoty brutto → netto** wpisywane jako `=4064/1.23` zamiast pól „brutto” i „VAT”.
- **Koszt wysyłki** doklejany do ceny (`+14.99`, `+17.99`, `+29`, `+33`, `+6`): brak osobnej pozycji kosztu.
- **P&L** uzupełniany ręcznie: przychody „kamienie / pracownia / sprzedaż / pozostałe” nie są liczone z rejestrów.
- **Wyceny z kalkulatora** nie są zapisywane. Kalkulator to jeden formularz nadpisywany przy każdej wycenie, więc brak historii ofert.
- **Miesiąc** wpisywany tekstem obok daty (pipeline AQ, sprzedaż A, zlecenia H).
- **Statusy produkcji** zmieniane ręcznie przez właściciela. Podwykonawcy nie mają dostępu.

### 8.3 Zduplikowane dane

- `stan magazynowy` ≈ kopia pierwszych ~70 wierszy `sprzedaż 2025` (te same numery zamówień i faktur).
- Rejestr zakupów podzielony na lata (`sprzedaż 2025`, `sprzedaż 2026`) z różnym układem kolumn (2026 ma o 2 kolumny więcej: certyfikat, realizacja wyrobu).
- Mnożniki marży w trzech kopiach (rozdz. 4.3) plus czwarta, tekstowa polityka w `kalkulator marży`.
- Klienci powtarzani tekstem w pipeline, sprzedaży (odbiorca), zleceniach i ekspertyzach. Brak identyfikatora, dane kontaktowe tylko w części wierszy.
- Kamienie z certyfikatem występują w `sprzedaż`, `sejf` (kamienie na sprzedaż) i `pipeline` (Certificate) bez wspólnego klucza.
- Dwie ceny sprzedaży SKU (NEW / OLD), a formuły marży używają raz jednej, raz drugiej.

### 8.4 Ukryte założenia

| Założenie | Gdzie |
|---|---|
| Termin = data zamówienia + 35 dni | pipeline!W |
| 1 ct = 0,2 g (masa kamieni do odjęcia od wyrobu) | pipeline!AJ |
| Naddatek na odlew 20–25% (`AL*1.25`, `AL*1.2`) | pipeline!AI |
| VAT 23% (stała 1.23 w setkach formuł) | wszędzie |
| Skup = 90% ceny NBP; rafinacja −10% | skup złota, kalkulator U8/U9 |
| Wartość komisowa = 70% rynkowej; lombardowa 40–60% | kalkulator D31, A33:A34 |
| IGI = 90–95% ceny GIA, bez certyfikatu = 70–80% | kalkulator A38:C41 |
| Wartość kamienia w ekspertyzie = Rapaport −30% | ekspertyzy!I |
| Opłaty Catawiki: 12.5% + progi stałe, prowizja własna 5–10% | catawiki |
| Minimalny akceptowalny zysk zlecenia 3 000 zł | kalkulator M8:M12 |
| Marża stała w wariancie „pracownia” 200 zł | kalkulator H29 |
| Kody rozliczenia F/G/S/U/A | sprzedaż (znaczenie nieopisane) |
| Status płatności „w rozliczeniu ($845-287$)” | lista walidacji zawiera kwotę konkretnej transakcji |

### 8.5 Ryzyka organizacyjne i bezpieczeństwa

- **Dane wrażliwe w jednym pliku z danymi operacyjnymi:** dane osobowe klientów (imię, e-mail, telefon), dane kadrowe (`umowa zlecenie`), prywatne rozliczenia (`tato`), **klucze licencji i loginy** (`subskrypcje`). Każdy, komu udostępni się arkusz, widzi wszystko. Ukrycie zakładki nie jest zabezpieczeniem.
- **Brak kontroli dostępu na poziomie pól:** nie da się pokazać podwykonawcy zlecenia bez cen i danych klienta.
- **Brak historii zmian biznesowych** (historia wersji Google jest, ale nie odpowiada na pytanie, kto zmienił cenę w zleceniu X).
- **Łączenie po tekście** (`odbiorca|certyfikat`) i formuły względne między zakładkami (`obrączki → U{r+5}`) psują się po wstawieniu wiersza.
- **Zakres 1 005 wierszy** zakodowany w tabeli i formule tablicowej pipeline.
- **Wydajność:** 3 291 formuł w pipeline, z czego ~936 to puste kopie `IFERROR(...,"")`.

## 9. Wnioski dla aplikacji

1. **Jedno źródło parametrów rynkowych** (kurs USD/EUR, cena złota 999/g, przeliczniki prób, VAT) z datą i źródłem (NBP lub ręcznie). Każdy rekord zapisuje **kopię** parametrów użytych w obliczeniu.
2. **Jedna tabela reguł marży** (kategoria kamienia × przedział ct → mnożnik, z wersją i datą obowiązywania) zamiast trzech kopii IFS.
3. **Encje zamiast tekstu:** Klient, Dostawca, Podwykonawca, Kamień (z certyfikatem jako unikalnym kluczem), Zakup kamienia, Zlecenie pracowni (z pozycjami kosztowymi), Produkt (SKU), Ekspertyza, Zlecenie serwisowe, Skup.
4. **Kamień łączy zakup ze zleceniem** relacją (FK), nie przez dopasowanie tekstu. Rejestr zakupów bez podziału na lata.
5. **Kwoty jako netto + stawka VAT + waluta + kurs.** Brutto liczone, a koszty wysyłki jako osobna pozycja.
6. **Kalkulatory jako funkcje domenowe** z testami odtworzonymi z arkusza (po poprawieniu błędów B1–B16). Wynik zapisywany jako wycena/oferta.
7. **P&L liczony z rejestrów** (przychody ze zleceń, sprzedaży kamieni i serwisu; koszty z zakupów + koszty stałe wpisywane jako pozycje).
8. **Statusy jako słowniki** (status produkcji, płatności, dostawy, rozliczenia), a nie listy zaszyte w walidacji.
9. **Zakładki P i większość N poza aplikacją.** Wiedza z N (podwykonawcy, cennik melee, pakowanie, master stones) może trafić do słowników.
10. **Import** musi obsłużyć: formuły zamrożone (`__xludf.DUMMYFUNCTION`), błędy `#REF!`/`#DIV/0!`, kwoty zapisane jako wyrażenia (`=4064/1.23` → wartość + ślad wyrażenia), daty jako numery seryjne, tekstowe miesiące, wiele numerów dokumentów w jednej komórce oraz deduplikację klientów.
