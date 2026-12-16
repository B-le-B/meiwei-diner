import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "@/db/schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema> & { $client: unknown };
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * 运行 ./drizzle 下的 SQL 迁移。
 * 两种驱动分别使用 drizzle 自带的 migrator，迁移文件与线上完全一致。
 */
export async function runMigrations(db: Db, folder = path.join(process.cwd(), "drizzle")): Promise<void> {
  if (process.env.DATABASE_URL) {
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    await migrate(db as Parameters<typeof migrate>[0], { migrationsFolder: folder });
    return;
  }
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  await migrate(db as Parameters<typeof migrate>[0], { migrationsFolder: folder });
}