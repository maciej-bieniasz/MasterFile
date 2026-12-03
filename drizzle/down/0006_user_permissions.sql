ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_permissions_check";--> statement-breakpoint
DROP INDEX IF EXISTS "workshop_orders_owner";--> statement-breakpoint
ALTER TABLE "workshop_orders" DROP CONSTRAINT IF EXISTS "workshop_orders_owner_id_users_id_fk";--> statement-breakpoint
ALTER TABLE "workshop_orders" DROP COLUMN IF EXISTS "owner_id";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN IF EXISTS "permissions";
