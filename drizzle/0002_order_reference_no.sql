ALTER TABLE "workshop_orders" ADD COLUMN "reference_no" text;--> statement-breakpoint
-- Przeniesienie numeru referencyjnego zapisanego przez import w notatkach („Dysk Google #020”).
UPDATE "workshop_orders"
SET "reference_no" = substring("internal_notes" from 'Dysk Google #([^ ·]+)'),
    "internal_notes" = nullif(btrim(regexp_replace("internal_notes", '( · )?Dysk Google #[^ ·]+', ''), ' ·'), '')
WHERE "reference_no" IS NULL AND "internal_notes" ~ 'Dysk Google #';
