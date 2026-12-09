-- Escritos se quitó de la app. Postgres no deja quitar un valor de un enum, así que 'writings' se queda en
-- "app"."module_id"; aquí solo se borran las filas que lo usaban para que nadie lo vea en Mis secciones.
DELETE FROM "app"."user_sections" WHERE "section" = 'writings';--> statement-breakpoint
DROP TABLE "app"."characters" CASCADE;--> statement-breakpoint
DROP TABLE "app"."note_templates" CASCADE;--> statement-breakpoint
DROP TABLE "app"."pages" CASCADE;--> statement-breakpoint
DROP TABLE "app"."stories" CASCADE;--> statement-breakpoint
DROP TABLE "app"."world_eras" CASCADE;--> statement-breakpoint
DROP TABLE "app"."world_events" CASCADE;--> statement-breakpoint
DROP TABLE "app"."world_notes" CASCADE;--> statement-breakpoint
DROP TABLE "app"."worlds" CASCADE;--> statement-breakpoint
DROP TABLE "app"."writing_days" CASCADE;--> statement-breakpoint
DROP TYPE "app"."cover_color";--> statement-breakpoint
DROP TYPE "app"."cover_mode";--> statement-breakpoint
DROP TYPE "app"."note_template_key";--> statement-breakpoint
DROP TYPE "app"."option_tone";--> statement-breakpoint
DROP TYPE "app"."page_kind";--> statement-breakpoint
DROP TYPE "app"."page_status";--> statement-breakpoint
DROP TYPE "app"."story_color";--> statement-breakpoint
DROP TYPE "app"."story_kind";--> statement-breakpoint
DROP TYPE "app"."story_status";