CREATE TYPE "app"."membership_charge_status" AS ENUM('pending', 'paid', 'unpaid', 'cancelled');--> statement-breakpoint
ALTER TYPE "app"."project_status" ADD VALUE 'planned' BEFORE 'active';--> statement-breakpoint
CREATE TABLE "app"."membership_charges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"membership_id" uuid NOT NULL,
	"due_on" date NOT NULL,
	"amount_cents" bigint NOT NULL,
	"currency" text DEFAULT 'MXN' NOT NULL,
	"status" "app"."membership_charge_status" DEFAULT 'pending' NOT NULL,
	"transaction_id" uuid,
	CONSTRAINT "membership_charges_amount_positive" CHECK ("app"."membership_charges"."amount_cents" > 0)
);
--> statement-breakpoint
ALTER TABLE "app"."membership_charges" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "app"."membership_charges" ADD CONSTRAINT "membership_charges_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."membership_charges" ADD CONSTRAINT "membership_charges_membership_id_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "app"."memberships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."membership_charges" ADD CONSTRAINT "membership_charges_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "app"."transactions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "membership_charges_membership_day_uq" ON "app"."membership_charges" USING btree ("membership_id","due_on");--> statement-breakpoint
CREATE INDEX "membership_charges_user_date_idx" ON "app"."membership_charges" USING btree ("user_id","due_on");--> statement-breakpoint
-- Los cobros que ya se habían anotado como gasto quedan como pagados. Solo agrega filas.
INSERT INTO "app"."membership_charges" ("user_id", "membership_id", "due_on", "amount_cents", "currency", "status", "transaction_id")
SELECT "user_id", "membership_id", "occurred_on", "amount_cents", "currency", 'paid', "id"
FROM "app"."transactions"
WHERE "membership_id" IS NOT NULL AND "deleted_at" IS NULL
ON CONFLICT DO NOTHING;
