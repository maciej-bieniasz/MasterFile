-- Ograniczenia CHECK (kwoty ≥ 0, VAT 0–1, próba 585/750/950, kursy > 0).
-- NOT VALID: pilnują nowych i zmienianych wierszy; istniejące dane z importu arkusza nie są sprawdzane w tej migracji,
-- żeby nie zablokować uruchomienia bazy. Sprawdzenie starych danych: ALTER TABLE … VALIDATE CONSTRAINT … (osobny krok).
ALTER TABLE "appraisals" ADD CONSTRAINT "appraisals_amounts_check" CHECK ("appraisals"."final_value" >= 0 and "appraisals"."fee" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_size_check" CHECK ("attachments"."size" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "cost_lines" ADD CONSTRAINT "cost_lines_fx_rate_check" CHECK ("cost_lines"."fx_rate" > 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "fixed_costs" ADD CONSTRAINT "fixed_costs_vat_rate_check" CHECK ("fixed_costs"."vat_rate" between 0 and 1) NOT VALID;
--> statement-breakpoint
ALTER TABLE "gold_buybacks" ADD CONSTRAINT "gold_buybacks_amounts_check" CHECK ("gold_buybacks"."fine_grams" >= 0 and "gold_buybacks"."price_per_gram" >= 0 and "gold_buybacks"."buy_ratio" >= 0 and "gold_buybacks"."total_paid" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "margin_rules" ADD CONSTRAINT "margin_rules_values_check" CHECK ("margin_rules"."multiplier" > 0 and "margin_rules"."multiplier_b2b_1_10" > 0 and "margin_rules"."multiplier_b2b_11_50" > 0 and "margin_rules"."multiplier_b2b_51_plus" > 0 and "margin_rules"."carat_from" >= 0 and "margin_rules"."carat_to" >= 0 and "margin_rules"."carat_from" <= "margin_rules"."carat_to") NOT VALID;
--> statement-breakpoint
ALTER TABLE "market_rates" ADD CONSTRAINT "market_rates_value_check" CHECK ("market_rates"."value" > 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "price_history" ADD CONSTRAINT "price_history_price_gross_check" CHECK ("price_history"."price_gross" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_amounts_check" CHECK ("products"."gold_585_grams" >= 0 and "products"."gold_750_grams" >= 0 and "products"."sale_price_gross" >= 0 and "products"."target_margin_multiplier" > 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "service_tickets" ADD CONSTRAINT "service_tickets_payout_check" CHECK ("service_tickets"."payout" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "stone_purchases" ADD CONSTRAINT "stone_purchases_amounts_check" CHECK ("stone_purchases"."price" >= 0 and "stone_purchases"."shipping_fee" >= 0 and "stone_purchases"."cost_pln" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "stone_purchases" ADD CONSTRAINT "stone_purchases_fx_rate_check" CHECK ("stone_purchases"."fx_rate" > 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "stone_sales" ADD CONSTRAINT "stone_sales_vat_rate_check" CHECK ("stone_sales"."vat_rate" between 0 and 1) NOT VALID;
--> statement-breakpoint
ALTER TABLE "stones" ADD CONSTRAINT "stones_pieces_check" CHECK ("stones"."pieces" >= 1) NOT VALID;
--> statement-breakpoint
ALTER TABLE "stones" ADD CONSTRAINT "stones_amounts_check" CHECK ("stones"."carat" >= 0 and "stones"."cost_pln" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_default_shipping_fee_check" CHECK ("suppliers"."default_shipping_fee" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "workshop_orders" ADD CONSTRAINT "workshop_orders_alloy_check" CHECK ("workshop_orders"."alloy" in (585, 750, 950)) NOT VALID;
--> statement-breakpoint
ALTER TABLE "workshop_orders" ADD CONSTRAINT "workshop_orders_vat_rate_check" CHECK ("workshop_orders"."vat_rate" between 0 and 1) NOT VALID;
--> statement-breakpoint
ALTER TABLE "workshop_orders" ADD CONSTRAINT "workshop_orders_weights_check" CHECK ("workshop_orders"."main_stone_carat" >= 0 and "workshop_orders"."side_stones_carat" >= 0 and "workshop_orders"."casting_grams" >= 0 and "workshop_orders"."finished_grams" >= 0) NOT VALID;
