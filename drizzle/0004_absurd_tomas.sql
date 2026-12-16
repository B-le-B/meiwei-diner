ALTER TABLE "payments" ADD COLUMN "kind" text DEFAULT 'payment' NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "refund_of" integer;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "remark" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_settings" ADD COLUMN "payment_config" jsonb DEFAULT '{"channels":[{"channel":"cash","enabled":true,"mode":"manual","qrUrl":"","accountName":"","note":""},{"channel":"wechat","enabled":true,"mode":"simulated","qrUrl":"","accountName":"","note":""},{"channel":"alipay","enabled":true,"mode":"simulated","qrUrl":"","accountName":"","note":""},{"channel":"card","enabled":false,"mode":"simulated","qrUrl":"","accountName":"","note":""},{"channel":"applepay","enabled":false,"mode":"gateway","qrUrl":"","accountName":"","note":""},{"channel":"googlepay","enabled":false,"mode":"gateway","qrUrl":"","accountName":"","note":""}]}'::jsonb NOT NULL;--> statement-breakpoint
UPDATE "orders" SET "payment_method" = 'wechat' WHERE "payment_method" = 'online';--> statement-breakpoint
UPDATE "payments" SET "method" = 'wechat' WHERE "method" = 'online';
