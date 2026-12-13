CREATE TYPE "public"."file_purpose" AS ENUM('book_cover', 'ebook', 'avatar', 'attachment');--> statement-breakpoint
CREATE TYPE "public"."file_status" AS ENUM('pending', 'ready', 'deleted');--> statement-breakpoint
CREATE TABLE "file_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_account_id" uuid NOT NULL,
	"purpose" "file_purpose" NOT NULL,
	"status" "file_status" DEFAULT 'pending' NOT NULL,
	"original_name" text NOT NULL,
	"object_key" varchar(512) NOT NULL,
	"content_type" varchar(255) NOT NULL,
	"size_bytes" integer NOT NULL,
	"actual_size_bytes" integer,
	"expires_at" timestamp (3) with time zone,
	"uploaded_at" timestamp (3) with time zone,
	"deleted_at" timestamp (3) with time zone,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "file_assets_object_key_unique" ON "file_assets" USING btree ("object_key");--> statement-breakpoint
CREATE INDEX "file_assets_owner_created_idx" ON "file_assets" USING btree ("owner_account_id","created_at");--> statement-breakpoint
CREATE INDEX "file_assets_purpose_idx" ON "file_assets" USING btree ("purpose");--> statement-breakpoint
CREATE INDEX "file_assets_status_expires_idx" ON "file_assets" USING btree ("status","expires_at");