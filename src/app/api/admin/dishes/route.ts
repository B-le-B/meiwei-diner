import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { categories, dishes } from "@/db/schema";
import { assertSameOrigin, guard } from "@/lib/auth";
import { parseDish } from "@/lib/dishInput";
import { errorResponse, json, OrderError, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const denied = await guard("admin");
  if (denied) return denied;
  try {
    const csrf = await assertSameOrigin(req);
    if (csrf) return csrf;
    const body = await readJson(req, 32 * 1024);
    const { data, error } = parseDish(body, false);
    if (error || !data) throw new OrderError(error ?? "参数错误");
    const db = await getDb();
    const [cat] = await db.select().from(categories).where(eq(categories.id, data.categoryId!));
    if (!cat) throw new OrderError("分类不存在");
    const [max] = await db
      .select({ m: sql<number>`coalesce(max(${dishes.sort}), 0)::int` })
      .from(dishes)
      .where(eq(dishes.categoryId, cat.id));
    const [row] = await db
      .insert(dishes)
      .values({
        categoryId: data.categoryId!,
        name: data.name!,
        price: data.price!,
        description: data.description,
        emoji: data.emoji,
        imageUrl: data.imageUrl,
        stock: data.stock ?? null,
        available: data.available ?? true,
        optionGroups: data.optionGroups ?? [],
        sort: max.m + 1,
      })
      .returning();
    return json(row, 201);
  } catch (e) {
    return errorResponse(e);
  }
}