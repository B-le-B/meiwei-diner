import { sql } from "drizzle-orm";
import * as schema from "./schema";
import { env, databaseDirPath } from "@/lib/env";
import { runMigrations, type Db } from "./migrate";

export type { Db, Tx } from "./migrate";

/**
 * 数据库抽象：
 * - 配置了 DATABASE_URL → node-postgres（线上 / docker）
 * - 否则 → PGlite（内嵌 WASM PostgreSQL，零安装 Demo）
 *
 * 两种驱动共用同一套 schema / SQL 方言 / 迁移文件，上线时只需切换环境变量。
 */
type Store = {
  db?: Promise<Db>;
  close?: () => Promise<void>;
};

const globalForDb = globalThis as typeof globalThis & { __meiweiDb?: Store };
const store: Store = (globalForDb.__meiweiDb ??= {});

async function createDb(): Promise<{ db: Db; close: () => Promise<void> }> {
  if (env.databaseUrl) {
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: env.databaseUrl, max: 10 });
    const db = drizzle(pool, { schema }) as unknown as Db;
    return { db, close: () => pool.end() };
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { mkdirSync } = await import("node:fs");
  const dir = databaseDirPath();
  // PGlite 的 nodefs 只做单层 mkdir，父目录需要先建好
  mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  await client.waitReady;
  const db = drizzle(client, { schema }) as unknown as Db;
  return { db, close: () => client.close() };
}

async function init(): Promise<Db> {
  const { db, close } = await createDb();
  store.close = close;
  if (env.autoMigrate) {
    // 内嵌 PGlite 默认自动建表，避免"新克隆跑不起来"（迁移是幂等的）
    await runMigrations(db);
  }
  if (env.demo) {
    const { seed } = await import("@/lib/seed");
    const result = await seed(db);
    if (result.created.length) {
      console.info(`[demo] 已自动初始化：${result.created.join("、")}`);
      for (const { username, password } of result.generatedPasswords) {
        console.info(`[demo] 初始账号 ${username} 密码：${password}（登录后请立即修改）`);
      }
    }
  }
  return db;
}

/** 获取数据库单例（首次调用时建表） */
export function getDb(): Promise<Db> {
  if (!store.db) {
    store.db = init().catch((e) => {
      store.db = undefined;
      throw e;
    });
  }
  return store.db;
}

/** 关闭连接（测试 / 脚本退出时使用） */
export async function closeDb() {
  const closing = store.close;
  store.close = undefined;
  store.db = undefined;
  await closing?.();
}

/** 简单连通性检查 */
export async function pingDb(): Promise<boolean> {
  try {
    const db = await getDb();
    await db.execute(sql`select 1`);
    return true;
  } catch {
    return false;
  }
}

export { schema };