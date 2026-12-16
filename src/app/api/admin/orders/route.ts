import { and, asc, desc, eq, inArray, lt, gte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { orders } from "@/db/schema";
import { guard } from "@/lib/auth";
import { json } from "@/lib/http";
import { attachItems } from "@/lib/orders";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 100;

/**
 * 订单列表。
 * scope: active 进行中 | done 已完成 | cancelled 已取消 | today 今日全部（默认）
 * before: ISO 时间游标，用于分页（取更早的记录）
 */
export async function GET(req: Request) {
  const denied = await guard("staff");
  if (denied) return denied;

  const url = new URL(req.url);
  const scope = url.searchParams.get("scope") || "active";
  const beforeRaw = url.searchParams.get("before");
  const before = beforeRaw ? new Date(beforeRaw) : null;
  const limit = Math.min(Number(url.searchParams.get("limit")) || PAGE_SIZE, 200);

  const db = await getDb();
  const cursor = before && !Number.isNaN(before.getTime()) ? lt(orders.createdAt, before) : undefined;

  let rows;
  if (scope === "active") {
    // 进行中按创建时间升序（最老的先处理），不分页
    rows = await db
      .select()
      .from(orders)
      .where(inArray(orders.status, ["pending", "preparing", "ready"]))
      .orderBy(asc(orders.createdAt))
      .limit(200);
  } else if (scope === "done") {
    rows = await db
      .select()
      .from(orders)
      .where(and(eq(orders.status, "completed"), cursor))
      .orderBy(desc(orders.createdAt))
      .limit(limit);
  } else if (scope === "cancelled") {
    rows = await db
      .select()
      .from(orders)
      .where(and(eq(orders.status, "cancelled"), cursor))
      .orderBy(desc(orders.createdAt))
      .limit(limit);
  } else {
    rows = await db
      .select()
      .from(orders)
      .where(and(gte(orders.createdAt, sql`date_trunc('day', now())`), cursor))
      .orderBy(desc(orders.createdAt))
      .limit(limit);
  }
  const list = await attachItems(db, rows);
  return json({ orders: list, hasMore: rows.length === limit && scope !== "active" });
}