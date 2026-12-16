import "dotenv/config";
import { defineConfig } from "drizzle-kit";

/**
 * 迁移生成只依赖 schema，不需要数据库连接；
 * db:studio 需要 DATABASE_URL 指向真实 PostgreSQL。
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:5432/app_db",
  },
  verbose: true,
  strict: true,
});