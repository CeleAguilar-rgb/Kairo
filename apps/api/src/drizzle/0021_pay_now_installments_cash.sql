ALTER TYPE "app"."transaction_kind" ADD VALUE 'transfer';--> statement-breakpoint
ALTER TABLE "app"."cards" ADD COLUMN "balance_adjust_cents" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."transactions" ADD COLUMN "paid_with_card_id" uuid;--> statement-breakpoint
ALTER TABLE "app"."transactions" ADD COLUMN "installments" integer;--> statement-breakpoint
ALTER TABLE "app"."transactions" ADD COLUMN "to_card_id" uuid;--> statement-breakpoint
ALTER TABLE "app"."transactions" ADD CONSTRAINT "transactions_paid_with_card_id_cards_id_fk" FOREIGN KEY ("paid_with_card_id") REFERENCES "app"."cards"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."transactions" ADD CONSTRAINT "transactions_to_card_id_cards_id_fk" FOREIGN KEY ("to_card_id") REFERENCES "app"."cards"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."transactions" ADD CONSTRAINT "transactions_installments_range" CHECK ("app"."transactions"."installments" is null or "app"."transactions"."installments" between 2 and 60);