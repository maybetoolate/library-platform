CREATE TYPE "public"."copy_condition" AS ENUM('new', 'good', 'fair', 'poor');--> statement-breakpoint
CREATE TYPE "public"."copy_status" AS ENUM('available', 'on_loan', 'reserved', 'lost', 'damaged');--> statement-breakpoint
CREATE TYPE "public"."fine_reason" AS ENUM('late_return', 'damage', 'lost_book');--> statement-breakpoint
CREATE TYPE "public"."fine_status" AS ENUM('unpaid', 'paid', 'waived');--> statement-breakpoint
CREATE TYPE "public"."hold_status" AS ENUM('pending', 'ready', 'fulfilled', 'cancelled', 'expired');--> statement-breakpoint
CREATE TYPE "public"."loan_status" AS ENUM('active', 'returned', 'overdue');--> statement-breakpoint
CREATE TYPE "public"."member_status" AS ENUM('active', 'suspended', 'closed');--> statement-breakpoint
CREATE TABLE "copies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"book_id" uuid NOT NULL,
	"barcode" varchar(64) NOT NULL,
	"status" "copy_status" DEFAULT 'available' NOT NULL,
	"condition" "copy_condition" DEFAULT 'good' NOT NULL,
	"acquired_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"notes" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loan_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"amount_cents" integer NOT NULL,
	"reason" "fine_reason" NOT NULL,
	"status" "fine_status" DEFAULT 'unpaid' NOT NULL,
	"assessed_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp (3) with time zone,
	"waived_at" timestamp (3) with time zone,
	"notes" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "holds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"book_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"status" "hold_status" DEFAULT 'pending' NOT NULL,
	"placed_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"notified_at" timestamp (3) with time zone,
	"expires_at" timestamp (3) with time zone,
	"fulfilled_at" timestamp (3) with time zone,
	"cancelled_at" timestamp (3) with time zone,
	"reserved_copy_id" uuid,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "loans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"copy_id" uuid NOT NULL,
	"book_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"borrowed_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"due_at" timestamp (3) with time zone NOT NULL,
	"returned_at" timestamp (3) with time zone,
	"renewed_count" integer DEFAULT 0 NOT NULL,
	"status" "loan_status" DEFAULT 'active' NOT NULL,
	"due_reminder_sent_at" timestamp (3) with time zone,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "member_snapshots" (
	"member_id" uuid PRIMARY KEY NOT NULL,
	"email" varchar(320) NOT NULL,
	"display_name" text NOT NULL,
	"membership_number" varchar(32),
	"status" "member_status" DEFAULT 'active' NOT NULL,
	"tier" varchar(16) DEFAULT 'basic' NOT NULL,
	"max_active_loans" integer DEFAULT 5 NOT NULL,
	"max_holds" integer DEFAULT 3 NOT NULL,
	"synced_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fines" ADD CONSTRAINT "fines_loan_id_loans_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."loans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "holds" ADD CONSTRAINT "holds_reserved_copy_id_copies_id_fk" FOREIGN KEY ("reserved_copy_id") REFERENCES "public"."copies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_copy_id_copies_id_fk" FOREIGN KEY ("copy_id") REFERENCES "public"."copies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "copies_barcode_unique" ON "copies" USING btree ("barcode");--> statement-breakpoint
CREATE INDEX "copies_book_status_idx" ON "copies" USING btree ("book_id","status");--> statement-breakpoint
CREATE INDEX "copies_created_idx" ON "copies" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "fines_member_status_idx" ON "fines" USING btree ("member_id","status");--> statement-breakpoint
CREATE INDEX "fines_loan_idx" ON "fines" USING btree ("loan_id");--> statement-breakpoint
CREATE UNIQUE INDEX "holds_open_member_book_unique" ON "holds" USING btree ("book_id","member_id") WHERE status in ('pending', 'ready');--> statement-breakpoint
CREATE INDEX "holds_book_status_idx" ON "holds" USING btree ("book_id","status","placed_at");--> statement-breakpoint
CREATE INDEX "holds_member_idx" ON "holds" USING btree ("member_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "loans_open_copy_unique" ON "loans" USING btree ("copy_id") WHERE status in ('active', 'overdue');--> statement-breakpoint
CREATE UNIQUE INDEX "loans_open_member_book_unique" ON "loans" USING btree ("member_id","book_id") WHERE status in ('active', 'overdue');--> statement-breakpoint
CREATE INDEX "loans_member_status_idx" ON "loans" USING btree ("member_id","status");--> statement-breakpoint
CREATE INDEX "loans_due_status_idx" ON "loans" USING btree ("due_at","status");--> statement-breakpoint
CREATE INDEX "loans_created_idx" ON "loans" USING btree ("created_at","id");