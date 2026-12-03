-- Cofnięcie 0009: usunięcie settera (konto pracownika) ze zleceń.
ALTER TABLE "workshop_orders" DROP CONSTRAINT IF EXISTS "workshop_orders_setter_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "workshop_orders" DROP COLUMN IF EXISTS "setter_id";
