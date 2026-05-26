-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT,
    "email" TEXT NOT NULL,
    "emailVerified" DATETIME,
    "password" TEXT,
    "image" TEXT,
    "role" TEXT NOT NULL DEFAULT 'user',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,
    CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires" DATETIME NOT NULL,
    CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "VerificationToken" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PipelineOrder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "klient" TEXT,
    "email" TEXT,
    "telefon" TEXT,
    "projekt" TEXT,
    "katalogDriveNr" TEXT,
    "numerZlecenia" TEXT,
    "dataZlecenia" DATETIME,
    "priorytet" TEXT,
    "zlotoPr" TEXT,
    "proba" REAL,
    "kamienCentralny" TEXT,
    "kamieniBoczne" TEXT,
    "oprawa" TEXT,
    "lapki" REAL,
    "rozmiar" TEXT,
    "rozmiarKamienia" TEXT,
    "referenceImage" TEXT,
    "uwagi" TEXT,
    "certyfikat" TEXT,
    "terminRealizacji" DATETIME,
    "status" TEXT,
    "kamienCentralny2" TEXT,
    "kamieniBoczne2" TEXT,
    "kosztKamCentralny" REAL,
    "kosztKamBocznych" REAL,
    "kosztZlota" REAL,
    "kosztProjekt" REAL,
    "kosztOprawa" REAL,
    "totalKosztNetto" REAL,
    "fakturaNettoklient" REAL,
    "zyskNetto" REAL,
    "faktura" TEXT,
    "dataRealizacji" DATETIME,
    "masaOdlewu" REAL,
    "masaPrzedOprawa" REAL,
    "ubytek" REAL,
    "masaWyrobu" REAL,
    "uwagi2" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Sale" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "miesiac" TEXT,
    "dataZamowienia" DATETIME,
    "kosztPln" REAL,
    "kosztEur" REAL,
    "natDiamond" REAL DEFAULT 0,
    "labGrown" REAL DEFAULT 0,
    "natMelee" REAL DEFAULT 0,
    "lgMelee" REAL DEFAULT 0,
    "gemstone" REAL DEFAULT 0,
    "przychodNetto" REAL,
    "zysk" REAL,
    "dostawca" TEXT,
    "statusPlatnosci" TEXT,
    "konto" TEXT,
    "nrZamowienia" TEXT,
    "przedmiotZamowienia" TEXT,
    "certyfikat" TEXT,
    "realizacjaWyrobu" BOOLEAN DEFAULT false,
    "zdjecieStan" BOOLEAN DEFAULT false,
    "odbiorca" TEXT,
    "statusZamowienia" TEXT,
    "rozliczenie" TEXT,
    "proforma" TEXT,
    "faktura" TEXT,
    "komentarz" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "miesiac" TEXT,
    "dataZakupu" DATETIME,
    "nazwa" TEXT,
    "nrFaktury" TEXT,
    "kwota" REAL,
    "kategoria" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "JewelryItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lp" INTEGER,
    "www" BOOLEAN DEFAULT false,
    "foto360White" BOOLEAN DEFAULT false,
    "foto360Black" BOOLEAN DEFAULT false,
    "rodzajWyrobu" TEXT,
    "nazwaMarketingowa" TEXT,
    "typDiamentow" TEXT,
    "kamienGlowny" TEXT,
    "kamieniBoczne" TEXT,
    "rozmiar" TEXT,
    "masaZlota585" REAL,
    "masaZlota750" REAL,
    "kolorZlota" TEXT,
    "marza" REAL,
    "cenaSprzedazyBruttoOld" REAL,
    "cenaSprzedazyBruttoNew" REAL,
    "sku" TEXT,
    "kosztKamCentralnegoNetto" REAL,
    "kosztKamBocznychNetto" REAL,
    "kosztProjekt" REAL,
    "kosztWykonanie" REAL,
    "vat" REAL DEFAULT 1.23,
    "status" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "StockItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "miesiac" TEXT,
    "dataZamowienia" DATETIME,
    "kosztPln" REAL,
    "kosztUsdEur" REAL,
    "przedmiotZamowienia" TEXT,
    "zdjecieStan" BOOLEAN DEFAULT false,
    "odbiorca" TEXT,
    "nrZamowienia" TEXT,
    "rozliczenie" TEXT,
    "faktura" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "DiamondPrice" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "dealer" TEXT,
    "shape" TEXT,
    "carat" REAL,
    "color" TEXT,
    "clarity" TEXT,
    "cut" TEXT,
    "polish" TEXT,
    "symmetry" TEXT,
    "cert" TEXT,
    "fluo" TEXT,
    "culet" TEXT,
    "price" REAL,
    "avgPricePerCt" REAL,
    "comment" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Appraisal" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "data" DATETIME,
    "wyrob" TEXT,
    "liczbaKamieni" REAL,
    "kamienCentralnyCt" REAL,
    "kamieniBoczneCtTotal" REAL,
    "parametry" TEXT,
    "cut" TEXT,
    "fluo" TEXT,
    "valuePerCtUsd" REAL,
    "kursUsd" REAL,
    "masaZlota" REAL,
    "proba" REAL,
    "cenaZlotaUncja" REAL,
    "kosztPracyJubilerskiej" REAL,
    "marza" REAL,
    "kwotaFinal" REAL,
    "komentarz" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Investment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nazwa" TEXT,
    "kwotaPln" REAL,
    "kwotaEur" REAL,
    "kwotaUsd" REAL,
    "kategoria" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Subscription" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nazwa" TEXT,
    "odKiedy" DATETIME,
    "naJakDlugo" TEXT,
    "klucz" TEXT,
    "email" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nazwa" TEXT,
    "url" TEXT,
    "kategoria" TEXT,
    "uwagi" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "GoldPrice" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "data" DATETIME,
    "cenaUncjaUsd" REAL,
    "kursUsdNbp" REAL,
    "cenaGPr1000Nbp" REAL,
    "skupPr1000" REAL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "MasterStone" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "grade" TEXT,
    "height" REAL,
    "rubinSon" REAL,
    "shape" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ExchangeRate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "currency" TEXT NOT NULL,
    "rate" REAL NOT NULL,
    "source" TEXT,
    "date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Account_provider_providerAccountId_key" ON "Account"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sessionToken_key" ON "Session"("sessionToken");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_token_key" ON "VerificationToken"("token");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_identifier_token_key" ON "VerificationToken"("identifier", "token");
