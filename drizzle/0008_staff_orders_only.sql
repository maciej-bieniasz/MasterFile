-- Pracownik widzi wyłącznie „Zlecenia pracowni”: istniejącym pracownikom zostają tylko uprawnienia
-- do zleceń (własne / wszystkie / kwoty); kto nie miał ani „własnych”, ani „wszystkich”, dostaje „własne”.
-- Kolejność kluczy zachowana. Każda zmiana trafia do historii (diff.migracja = '0008') – z niej
-- migracja „w dół” przywraca poprzednie uprawnienia. Admin i podwykonawca bez zmian.
INSERT INTO "audit_log" ("entity_type", "entity_id", "action", "diff")
SELECT 'user', s."id"::text, 'update',
       jsonb_build_object('permissions', jsonb_build_array(to_jsonb(s."permissions"), to_jsonb(s."np")), 'migracja', '0008')
FROM (
  SELECT x."id", x."permissions",
         CASE WHEN x."f" && ARRAY['orders.own', 'orders.all']::text[] THEN x."f" ELSE ARRAY['orders.own']::text[] || x."f" END AS "np"
  FROM (
    SELECT u."id", u."permissions",
           ARRAY(SELECT t.p FROM unnest(u."permissions") WITH ORDINALITY AS t(p, n)
                 WHERE t.p IN ('orders.own', 'orders.all', 'orders.finance') ORDER BY t.n) AS "f"
    FROM "users" AS u WHERE u."role" = 'staff'
  ) AS x
) AS s
WHERE s."np" IS DISTINCT FROM s."permissions";
--> statement-breakpoint
UPDATE "users" AS u
SET "permissions" = ARRAY(SELECT jsonb_array_elements_text(a."diff"->'permissions'->1)),
    "updated_at" = now()
FROM "audit_log" AS a
WHERE a."entity_type" = 'user' AND a."diff"->>'migracja' = '0008' AND a."entity_id" = u."id"::text;
