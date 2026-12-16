import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { categories } from "@/db/schema";
import { assertSameOrigin, guard } from "@/lib/auth";
import { errorResponse, json, OrderError, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const denied = await guard("admin");
  if (denied) return denied;
  try {
    const csrf = await assertSameOrigin(req);
    if (csrf) return csrf;
    const body = await readJson<{ name?: string }>(req, 4 * 1024);
    const name = String(body.name ?? "").trim().slice(0, 30);
    if (!name) throw new OrderError("请输入分类名称");
    const db = await getDb();
    const [max] = await db.select({ m: sql<number>`coalesce(max(${categories.sort}), 0)::int` }).from(categories);
    const [row] = await db.insert(categories).values({ name, sort: max.m + 1 }).returning();
    return json(row, 201);
  } catch (e) {
    return errorResponse(e);
  }
}