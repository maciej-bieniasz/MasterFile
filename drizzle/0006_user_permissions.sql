ALTER TABLE "users" ADD COLUMN "permissions" text[] DEFAULT '{orders.own}'::text[] NOT NULL;--> statement-breakpoint
-- Obecni pracownicy zachowują dotychczasowy dostęp (wszystko poza finansami firmy);
-- admin i podwykonawca nie korzystają z listy. Nowi pracownicy: domyślnie tylko „własne zlecenia”.
UPDATE "users" SET "permissions" = CASE WHEN "role" = 'staff'
  THEN array['orders.own', 'orders.all', 'orders.finance', 'clients', 'stones', 'products', 'appraisals', 'service', 'calculators', 'export']::text[]
  ELSE '{}'::text[] END;--> statement-breakpoint
ALTER TABLE "workshop_orders" ADD COLUMN "owner_id" uuid;--> statement-breakpoint
ALTER TABLE "workshop_orders" ADD CONSTRAINT "workshop_orders_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "workshop_orders_owner" ON "workshop_orders" USING btree ("owner_id");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_permissions_check" CHECK ("users"."permissions" <@ array['orders.own', 'orders.all', 'orders.finance', 'finance', 'clients', 'stones', 'products', 'appraisals', 'service', 'calculators', 'export']::text[]);
