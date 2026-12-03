-- Uzupełnienie opiekunów istniejących zleceń: osoba, która założyła zlecenie w aplikacji
-- (najwcześniejszy wpis „create” w historii), o ile to pracownik albo admin.
-- Zlecenia z importu arkusza nie mają takiego wpisu i zostają bez opiekuna (przypisuje admin).
-- Nie nadpisuje opiekuna ustawionego ręcznie.
UPDATE "workshop_orders" AS o
SET "owner_id" = c."user_id"
FROM (
  SELECT DISTINCT ON ("entity_id") "entity_id", "user_id"
  FROM "audit_log"
  WHERE "entity_type" = 'order' AND "action" = 'create' AND "user_id" IS NOT NULL
  ORDER BY "entity_id", "at", "id"
) AS c
JOIN "users" AS u ON u."id" = c."user_id" AND u."role" IN ('admin', 'staff')
WHERE o."id"::text = c."entity_id" AND o."owner_id" IS NULL;
