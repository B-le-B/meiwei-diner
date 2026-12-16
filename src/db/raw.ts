import type { SQLWrapper } from "drizzle-orm";
import type { Db } from "./migrate";

/**
 * 执行原始 SQL 并取回行。
 * node-postgres 与 PGlite 的结果对象都有 rows 字段，但两者结果类型不同，
 * 统一在这里断言，报表类聚合查询用得到（Drizzle 的查询构造器表达不了 generate_series）。
 */
export async function rawRows<T>(db: Db, query: SQLWrapper): Promise<T[]> {
  const result = (await db.execute(query)) as unknown as { rows: T[] };
  return result.rows;
}

/** 执行并取回单行 */
export async function rawRow<T>(db: Db, query: SQLWrapper): Promise<T | undefined> {
  const rows = await rawRows<T>(db, query);
  return rows[0];
}