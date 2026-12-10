ALTER TABLE "app"."debts" DROP CONSTRAINT "debts_total_positive";--> statement-breakpoint
ALTER TABLE "app"."debts" ADD COLUMN "card_id" uuid;--> statement-breakpoint
ALTER TABLE "app"."transactions" ADD COLUMN "on_credit" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."debts" ADD CONSTRAINT "debts_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "app"."cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "debts_card_uq" ON "app"."debts" USING btree ("card_id");--> statement-breakpoint
ALTER TABLE "app"."debts" ADD CONSTRAINT "debts_total_positive" CHECK ("app"."debts"."total_cents" > 0 or "app"."debts"."card_id" is not null);