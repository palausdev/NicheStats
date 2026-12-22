CREATE TABLE "api_cache" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "boards" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text,
	"name" text NOT NULL,
	"description" text,
	"target_channel_id" text,
	"nodes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"edges" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"viewport" jsonb,
	"analysis" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "channel_snapshots" (
	"channel_id" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"subscribers" bigint NOT NULL,
	"views" bigint NOT NULL,
	"video_count" integer NOT NULL,
	CONSTRAINT "channel_snapshots_channel_id_at_pk" PRIMARY KEY("channel_id","at")
);
--> statement-breakpoint
CREATE TABLE "channels" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"handle" text,
	"description" text DEFAULT '' NOT NULL,
	"thumbnail" text DEFAULT '' NOT NULL,
	"banner" text,
	"country" text,
	"published_at" timestamp with time zone NOT NULL,
	"subscribers" bigint DEFAULT 0 NOT NULL,
	"hidden_subscribers" boolean DEFAULT false NOT NULL,
	"views" bigint DEFAULT 0 NOT NULL,
	"video_count" integer DEFAULT 0 NOT NULL,
	"uploads_playlist" text NOT NULL,
	"topics" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"keywords" text,
	"stats_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"videos_synced_at" timestamp with time zone,
	"backfill_token" text,
	"backfill_done" boolean DEFAULT false NOT NULL,
	"last_viewed_at" timestamp with time zone,
	"favorited_at" timestamp with time zone,
	"kind" text,
	"kind_reason" text,
	"kind_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_items" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"title" text NOT NULL,
	"angle" text,
	"thumbnail" text,
	"formula" text,
	"format" text DEFAULT 'long' NOT NULL,
	"status" text DEFAULT 'idea' NOT NULL,
	"position" real DEFAULT 0 NOT NULL,
	"scheduled_at" text,
	"published_video_id" text,
	"notes" text,
	"inspiration" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"board_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "daily_feeds" (
	"id" text PRIMARY KEY NOT NULL,
	"day" text NOT NULL,
	"lang" text NOT NULL,
	"result" jsonb NOT NULL,
	"quota_used" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "niche_searches" (
	"id" text PRIMARY KEY NOT NULL,
	"q" text NOT NULL,
	"params_key" text NOT NULL,
	"params" jsonb NOT NULL,
	"result" jsonb NOT NULL,
	"score" real NOT NULL,
	"median_views" real NOT NULL,
	"verdict" text NOT NULL,
	"saved" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"niche" text,
	"color" text DEFAULT '#3987e5' NOT NULL,
	"channel_id" text,
	"format" text DEFAULT 'long' NOT NULL,
	"thumbnail_styles" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quota" (
	"day" text PRIMARY KEY NOT NULL,
	"units" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tracked_videos" (
	"video_id" text PRIMARY KEY NOT NULL,
	"since" timestamp with time zone DEFAULT now() NOT NULL,
	"last_checked" timestamp with time zone,
	"thumb_hash" text,
	"thumb_file" text
);
--> statement-breakpoint
CREATE TABLE "video_changes" (
	"id" text PRIMARY KEY NOT NULL,
	"video_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"field" text NOT NULL,
	"old_value" text,
	"new_value" text
);
--> statement-breakpoint
CREATE TABLE "video_snapshots" (
	"video_id" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"views" bigint NOT NULL,
	CONSTRAINT "video_snapshots_video_id_at_pk" PRIMARY KEY("video_id","at")
);
--> statement-breakpoint
CREATE TABLE "videos" (
	"id" text PRIMARY KEY NOT NULL,
	"channel_id" text NOT NULL,
	"channel_title" text DEFAULT '' NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"thumbnail" text DEFAULT '' NOT NULL,
	"duration" integer DEFAULT 0 NOT NULL,
	"views" bigint DEFAULT 0 NOT NULL,
	"likes" bigint DEFAULT 0 NOT NULL,
	"comments" bigint DEFAULT 0 NOT NULL,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"category_id" text,
	"language" text,
	"is_short" boolean DEFAULT false NOT NULL,
	"stats_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "content_items_project_idx" ON "content_items" USING btree ("project_id","status","position");--> statement-breakpoint
CREATE INDEX "niche_searches_key_idx" ON "niche_searches" USING btree ("params_key","created_at");--> statement-breakpoint
CREATE INDEX "video_changes_video_idx" ON "video_changes" USING btree ("video_id","at");--> statement-breakpoint
CREATE INDEX "videos_channel_published_idx" ON "videos" USING btree ("channel_id","published_at");