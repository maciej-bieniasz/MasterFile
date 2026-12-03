-- Migracja 0007 tylko uzupełnia dane (opiekun = autor zlecenia). Cofnięcie celowo nic nie robi:
-- nie da się odróżnić opiekuna z uzupełnienia od ustawionego później ręcznie, a kasowanie
-- odebrałoby pracownikom dostęp do ich zleceń.
SELECT 1;
