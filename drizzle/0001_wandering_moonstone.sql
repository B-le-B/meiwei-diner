CREATE TABLE "shop_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"name" text DEFAULT '美味小馆' NOT NULL,
	"tagline" text DEFAULT '新鲜现做 · 扫码即点 · 到店自取 / 外卖' NOT NULL,
	"logo_url" text DEFAULT '' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
INSERT INTO "shop_settings" ("id") VALUES (1) ON CONFLICT ("id") DO NOTHING;
