-- Cofnięcie 0008: poprzednie uprawnienia pracowników z wpisów historii zrobionych przez migrację
-- (diff.migracja = '0008'), potem usunięcie tych wpisów.
-- UWAGA: nadpisuje uprawnienia tych pracowników zmienione ręcznie po migracji (admin w Ustawieniach).
UPDATE "users" AS u
SET "permissions" = ARRAY(SELECT jsonb_array_elements_text(a."diff"->'permissions'->0)),
    "updated_at" = now()
FROM "audit_log" AS a
WHERE a."entity_type" = 'user' AND a."diff"->>'migracja' = '0008' AND a."entity_id" = u."id"::text;
--> statement-breakpoint
DELETE FROM "audit_log" WHERE "entity_type" = 'user' AND "diff"->>'migracja' = '0008';
