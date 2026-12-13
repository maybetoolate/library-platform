ALTER TABLE "notifications" ADD COLUMN "source_event_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_source_event_unique" ON "notifications" USING btree ("source_event_id");