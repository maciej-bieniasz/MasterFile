CREATE TYPE "public"."client_type" AS ENUM('b2c', 'b2b');--> statement-breakpoint
CREATE TYPE "public"."cost_line_owner" AS ENUM('order', 'product');--> statement-breakpoint
CREATE TYPE "public"."currency" AS ENUM('PLN', 'USD', 'EUR');--> statement-breakpoint
CREATE TYPE "public"."delivery_status" AS ENUM('awaiting_delivery', 'preparing', 'awaiting_shipping', 'to_hand_over', 'on_hold', 'done', 'returned', 'cancelled', 'replacement');--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('todo', 'in_production', 'to_ship', 'done', 'on_hold', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('to_pay', 'settling', 'paid');--> statement-breakpoint
CREATE TYPE "public"."product_status" AS ENUM('in_stock', 'reserved', 'sold');--> statement-breakpoint
CREATE TYPE "public"."rate_source" AS ENUM('NBP', 'manual', 'import');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('admin', 'staff', 'contractor');--> statement-breakpoint
CREATE TYPE "public"."stage_status" AS ENUM('todo', 'in_progress', 'done', 'blocked', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."stone_kind" AS ENUM('natural', 'lab', 'fancy_natural', 'fancy_lab', 'melee_natural', 'melee_lab', 'gemstone_big_three', 'gemstone');--> statement-breakpoint
CREATE TYPE "public"."stone_location" AS ENUM('in_transit', 'safe', 'workshop', 'contractor', 'client', 'sold', 'returned');--> statement-breakpoint
CREATE TYPE "public"."stone_purpose" AS ENUM('sale', 'order', 'internal', 'return', 'cancelled', 'replacement');--> statement-breakpoint
CREATE TYPE "public"."ticket_status" AS ENUM('todo', 'in_progress', 'done', 'on_hold', 'cancelled');--> statement-breakpoint
CREATE TABLE "appraisals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" text NOT NULL,
	"client_id" uuid,
	"appraisal_date" date,
	"item_type" text,
	"description" text,
	"inputs" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"result" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"final_value" numeric(14, 2),
	"final_value_reason" text,
	"fee" numeric(14, 2),
	"snapshot_id" uuid,
	"import_source" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "appraisals_number_unique" UNIQUE("number")
);
--> statement-breakpoint
CREATE TABLE "attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"filename" text NOT NULL,
	"mime" text NOT NULL,
	"size" integer NOT NULL,
	"visibility" text DEFAULT 'internal' NOT NULL,
	"uploaded_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"action" text NOT NULL,
	"diff" jsonb
);
--> statement-breakpoint
CREATE TABLE "calc_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rates" jsonb NOT NULL,
	"settings" jsonb NOT NULL,
	"margin_rule_set_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" "client_type" DEFAULT 'b2c' NOT NULL,
	"name" text NOT NULL,
	"email" text,
	"phone" text,
	"tax_id" text,
	"source" text,
	"marketing_consent" boolean DEFAULT false NOT NULL,
	"notes" text,
	"normalized_name" text NOT NULL,
	"anonymized_at" timestamp with time zone,
	"import_source" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "contractors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"specialties" text[] DEFAULT '{}'::text[] NOT NULL,
	"contact" text,
	"rates" jsonb,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cost_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner" "cost_line_owner" NOT NULL,
	"owner_id" uuid NOT NULL,
	"type" text NOT NULL,
	"description" text,
	"amount_net" numeric(14, 2) NOT NULL,
	"currency" "currency",
	"fx_rate" numeric(14, 4),
	"stone_id" uuid,
	"contractor_id" uuid,
	"auto" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dictionaries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"code" text NOT NULL,
	"label" text NOT NULL,
	"description" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fixed_costs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"month" date NOT NULL,
	"category" text NOT NULL,
	"amount_net" numeric(14, 2) NOT NULL,
	"vat_rate" numeric(5, 4),
	"description" text,
	"recurring" boolean DEFAULT false NOT NULL,
	"import_source" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gold_buybacks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid,
	"buyback_date" date NOT NULL,
	"lines" jsonb NOT NULL,
	"fine_grams" numeric(10, 3) NOT NULL,
	"price_per_gram" numeric(14, 2) NOT NULL,
	"buy_ratio" numeric(14, 4) NOT NULL,
	"total_paid" numeric(14, 2) NOT NULL,
	"snapshot_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "import_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"filename" text NOT NULL,
	"file_hash" text NOT NULL,
	"mode" text NOT NULL,
	"status" text NOT NULL,
	"report" jsonb,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"ok" boolean,
	"message" text
);
--> statement-breakpoint
CREATE TABLE "manual_pnl_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"month" date NOT NULL,
	"kind" text NOT NULL,
	"stream" text NOT NULL,
	"amount_net" numeric(14, 2) NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "margin_rule_sets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" text NOT NULL,
	"valid_from" date NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "margin_rule_sets_version_unique" UNIQUE("version")
);
--> statement-breakpoint
CREATE TABLE "margin_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rule_set_id" uuid NOT NULL,
	"category" "stone_kind" NOT NULL,
	"carat_from" numeric(10, 4),
	"carat_to" numeric(10, 4),
	"multiplier" numeric(14, 4) NOT NULL,
	"multiplier_b2b_1_10" numeric(14, 4),
	"multiplier_b2b_11_50" numeric(14, 4),
	"multiplier_b2b_51_plus" numeric(14, 4)
);
--> statement-breakpoint
CREATE TABLE "market_rates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"rate_date" date NOT NULL,
	"value" numeric(14, 4) NOT NULL,
	"source" "rate_source" NOT NULL,
	"note" text,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);
--> statement-breakpoint
CREATE TABLE "order_stages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"stage" text NOT NULL,
	"seq" integer NOT NULL,
	"contractor_id" uuid,
	"status" "stage_status" DEFAULT 'todo' NOT NULL,
	"due_date" date,
	"started_at" timestamp with time zone,
	"done_at" timestamp with time zone,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "price_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"price_gross" numeric(14, 2) NOT NULL,
	"valid_from" date NOT NULL,
	"reason" text
);
--> statement-breakpoint
CREATE TABLE "production_stages" (
	"code" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"seq" integer NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sku" text,
	"name" text NOT NULL,
	"marketing_name" text,
	"product_type" text,
	"collection" text,
	"price_tier" text,
	"gold_color" text,
	"size" text,
	"gold_585_grams" numeric(10, 3),
	"gold_750_grams" numeric(10, 3),
	"on_website" boolean DEFAULT false NOT NULL,
	"links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "product_status" DEFAULT 'in_stock' NOT NULL,
	"sold_to_client_id" uuid,
	"sold_at" date,
	"sale_price_gross" numeric(14, 2),
	"target_margin_multiplier" numeric(14, 4),
	"total_cost_net" numeric(14, 2),
	"snapshot_id" uuid,
	"import_source" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "products_sku_unique" UNIQUE("sku")
);
--> statement-breakpoint
CREATE TABLE "quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"client_id" uuid,
	"order_id" uuid,
	"inputs" jsonb NOT NULL,
	"result" jsonb NOT NULL,
	"snapshot_id" uuid NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "service_tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid,
	"service_type" text NOT NULL,
	"item" text,
	"priority" text,
	"status" "ticket_status" DEFAULT 'todo' NOT NULL,
	"received_at" date,
	"deadline" date,
	"revenue_net" numeric(14, 2),
	"payout" numeric(14, 2),
	"notes" text,
	"import_source" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid
);
--> statement-breakpoint
CREATE TABLE "stone_purchases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"supplier_id" uuid,
	"supplier_order_no" text,
	"purchase_date" date,
	"currency" "currency" NOT NULL,
	"price" numeric(14, 2) NOT NULL,
	"shipping_fee" numeric(14, 2) DEFAULT '0' NOT NULL,
	"fx_rate" numeric(14, 4) NOT NULL,
	"fx_source" "rate_source" NOT NULL,
	"cost_pln" numeric(14, 2) NOT NULL,
	"payment_status" "payment_status",
	"payment_account" text,
	"delivery_status" "delivery_status",
	"settlement_code" text,
	"documents" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notes" text,
	"import_source" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "stone_sales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stone_id" uuid NOT NULL,
	"client_id" uuid,
	"sale_date" date,
	"revenue_net" numeric(14, 2) NOT NULL,
	"vat_rate" numeric(5, 4) DEFAULT '0.23' NOT NULL,
	"profit" numeric(14, 2),
	"settlement_code" text,
	"invoice_no" text,
	"import_source" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "stone_kind" NOT NULL,
	"shape" text,
	"carat" numeric(10, 3),
	"pieces" integer DEFAULT 1 NOT NULL,
	"color" text,
	"clarity" text,
	"cut" text,
	"polish" text,
	"symmetry" text,
	"fluorescence" text,
	"measurements" text,
	"lab" text,
	"certificate_no" text,
	"description" text,
	"purpose" "stone_purpose" DEFAULT 'sale' NOT NULL,
	"location" "stone_location" DEFAULT 'in_transit' NOT NULL,
	"client_owned" boolean DEFAULT false NOT NULL,
	"purchase_id" uuid,
	"cost_pln" numeric(14, 2),
	"order_id" uuid,
	"product_id" uuid,
	"import_source" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "stones_certificate_no_unique" UNIQUE("certificate_no")
);
--> statement-breakpoint
CREATE TABLE "suppliers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"default_currency" "currency" DEFAULT 'USD' NOT NULL,
	"default_shipping_fee" numeric(14, 2),
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "suppliers_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"name" text,
	"role" "role" DEFAULT 'staff' NOT NULL,
	"contractor_id" uuid,
	"active" boolean DEFAULT true NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "workshop_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" text NOT NULL,
	"client_id" uuid,
	"order_date" date,
	"deadline" date,
	"priority" text,
	"purchase_type" text,
	"high_potential" boolean,
	"status" "order_status" DEFAULT 'todo' NOT NULL,
	"alloy" integer,
	"gold_color" text,
	"design_description" text,
	"spec" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"main_stone_description" text,
	"main_stone_carat" numeric(10, 3),
	"side_stones_description" text,
	"side_stones_carat" numeric(10, 3),
	"certificate" text,
	"client_supplied_metal" boolean DEFAULT false NOT NULL,
	"casting_grams" numeric(10, 3),
	"finished_grams" numeric(10, 3),
	"weight_note" text,
	"metal_cost" numeric(14, 2),
	"total_cost_net" numeric(14, 2),
	"revenue_net" numeric(14, 2),
	"vat_rate" numeric(5, 4) DEFAULT '0.23' NOT NULL,
	"gross_profit" numeric(14, 2),
	"gross_margin" numeric(8, 6),
	"invoices" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"completed_at" date,
	"review_status" text,
	"drive_url" text,
	"internal_notes" text,
	"snapshot_id" uuid,
	"import_source" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "workshop_orders_number_unique" UNIQUE("number")
);
--> statement-breakpoint
ALTER TABLE "appraisals" ADD CONSTRAINT "appraisals_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appraisals" ADD CONSTRAINT "appraisals_snapshot_id_calc_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."calc_snapshots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calc_snapshots" ADD CONSTRAINT "calc_snapshots_margin_rule_set_id_margin_rule_sets_id_fk" FOREIGN KEY ("margin_rule_set_id") REFERENCES "public"."margin_rule_sets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cost_lines" ADD CONSTRAINT "cost_lines_stone_id_stones_id_fk" FOREIGN KEY ("stone_id") REFERENCES "public"."stones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cost_lines" ADD CONSTRAINT "cost_lines_contractor_id_contractors_id_fk" FOREIGN KEY ("contractor_id") REFERENCES "public"."contractors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gold_buybacks" ADD CONSTRAINT "gold_buybacks_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gold_buybacks" ADD CONSTRAINT "gold_buybacks_snapshot_id_calc_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."calc_snapshots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "margin_rules" ADD CONSTRAINT "margin_rules_rule_set_id_margin_rule_sets_id_fk" FOREIGN KEY ("rule_set_id") REFERENCES "public"."margin_rule_sets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_stages" ADD CONSTRAINT "order_stages_order_id_workshop_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."workshop_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_stages" ADD CONSTRAINT "order_stages_stage_production_stages_code_fk" FOREIGN KEY ("stage") REFERENCES "public"."production_stages"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_stages" ADD CONSTRAINT "order_stages_contractor_id_contractors_id_fk" FOREIGN KEY ("contractor_id") REFERENCES "public"."contractors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_history" ADD CONSTRAINT "price_history_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_sold_to_client_id_clients_id_fk" FOREIGN KEY ("sold_to_client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_snapshot_id_calc_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."calc_snapshots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_order_id_workshop_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."workshop_orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_snapshot_id_calc_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."calc_snapshots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_tickets" ADD CONSTRAINT "service_tickets_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stone_purchases" ADD CONSTRAINT "stone_purchases_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stone_sales" ADD CONSTRAINT "stone_sales_stone_id_stones_id_fk" FOREIGN KEY ("stone_id") REFERENCES "public"."stones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stone_sales" ADD CONSTRAINT "stone_sales_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stones" ADD CONSTRAINT "stones_purchase_id_stone_purchases_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."stone_purchases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stones" ADD CONSTRAINT "stones_order_id_workshop_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."workshop_orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workshop_orders" ADD CONSTRAINT "workshop_orders_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workshop_orders" ADD CONSTRAINT "workshop_orders_snapshot_id_calc_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."calc_snapshots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attachments_entity" ON "attachments" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "audit_log_entity" ON "audit_log" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "clients_normalized_name" ON "clients" USING btree ("normalized_name");--> statement-breakpoint
CREATE INDEX "clients_email" ON "clients" USING btree ("email");--> statement-breakpoint
CREATE INDEX "clients_phone" ON "clients" USING btree ("phone");--> statement-breakpoint
CREATE INDEX "cost_lines_owner" ON "cost_lines" USING btree ("owner","owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "dictionaries_kind_code" ON "dictionaries" USING btree ("kind","code");--> statement-breakpoint
CREATE INDEX "fixed_costs_month" ON "fixed_costs" USING btree ("month");--> statement-breakpoint
CREATE UNIQUE INDEX "market_rates_kind_date_source" ON "market_rates" USING btree ("kind","rate_date","source");--> statement-breakpoint
CREATE INDEX "order_stages_contractor" ON "order_stages" USING btree ("contractor_id");--> statement-breakpoint
CREATE INDEX "order_stages_order" ON "order_stages" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "stones_order" ON "stones" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "stones_purchase" ON "stones" USING btree ("purchase_id");--> statement-breakpoint
CREATE INDEX "workshop_orders_client" ON "workshop_orders" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "workshop_orders_status" ON "workshop_orders" USING btree ("status");