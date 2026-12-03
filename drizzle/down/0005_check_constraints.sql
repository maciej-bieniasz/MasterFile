ALTER TABLE "workshop_orders" DROP CONSTRAINT IF EXISTS "workshop_orders_weights_check";
--> statement-breakpoint
ALTER TABLE "workshop_orders" DROP CONSTRAINT IF EXISTS "workshop_orders_vat_rate_check";
--> statement-breakpoint
ALTER TABLE "workshop_orders" DROP CONSTRAINT IF EXISTS "workshop_orders_alloy_check";
--> statement-breakpoint
ALTER TABLE "suppliers" DROP CONSTRAINT IF EXISTS "suppliers_default_shipping_fee_check";
--> statement-breakpoint
ALTER TABLE "stones" DROP CONSTRAINT IF EXISTS "stones_amounts_check";
--> statement-breakpoint
ALTER TABLE "stones" DROP CONSTRAINT IF EXISTS "stones_pieces_check";
--> statement-breakpoint
ALTER TABLE "stone_sales" DROP CONSTRAINT IF EXISTS "stone_sales_vat_rate_check";
--> statement-breakpoint
ALTER TABLE "stone_purchases" DROP CONSTRAINT IF EXISTS "stone_purchases_fx_rate_check";
--> statement-breakpoint
ALTER TABLE "stone_purchases" DROP CONSTRAINT IF EXISTS "stone_purchases_amounts_check";
--> statement-breakpoint
ALTER TABLE "service_tickets" DROP CONSTRAINT IF EXISTS "service_tickets_payout_check";
--> statement-breakpoint
ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "products_amounts_check";
--> statement-breakpoint
ALTER TABLE "price_history" DROP CONSTRAINT IF EXISTS "price_history_price_gross_check";
--> statement-breakpoint
ALTER TABLE "market_rates" DROP CONSTRAINT IF EXISTS "market_rates_value_check";
--> statement-breakpoint
ALTER TABLE "margin_rules" DROP CONSTRAINT IF EXISTS "margin_rules_values_check";
--> statement-breakpoint
ALTER TABLE "gold_buybacks" DROP CONSTRAINT IF EXISTS "gold_buybacks_amounts_check";
--> statement-breakpoint
ALTER TABLE "fixed_costs" DROP CONSTRAINT IF EXISTS "fixed_costs_vat_rate_check";
--> statement-breakpoint
ALTER TABLE "cost_lines" DROP CONSTRAINT IF EXISTS "cost_lines_fx_rate_check";
--> statement-breakpoint
ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "attachments_size_check";
--> statement-breakpoint
ALTER TABLE "appraisals" DROP CONSTRAINT IF EXISTS "appraisals_amounts_check";
