import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { categories, dishes } from "@/db/schema";
import { assertSameOrigin, guard } from "@/lib/auth";
import { parseDish } from "@/lib/dishInput";
import { errorResponse, json, OrderError, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function idOf(ctx: Ctx): Promise<number> {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) throw new OrderError("菜品不存在", 404);
  return id;
}

export async function PATCH(req: Request, ctx: Ctx) {
  const denied = await guard("admin");
  if (denied) return denied;
  try {
    const csrf = await assertSameOrigin(req);
    if (csrf) return csrf;
    const id = await idOf(ctx);
    const body = await readJson(req, 32 * 1024);
    const { data, error } = parseDish(body, true);
    if (error || !data) throw new OrderError(error ?? "参数错误");
    if (!Object.keys(data).length) throw new OrderError("无更新内容");
    const db = await getDb();
    if (data.categoryId !== undefined) {
      const [cat] = await db.select().from(categories).where(eq(categories.id, data.categoryId));
      if (!cat) throw new OrderError("分类不存在");
    }
    const [row] = await db.update(dishes).set(data).where(eq(dishes.id, id)).returning();
    if (!row) throw new OrderError("菜品不存在", 404);
    return json(row);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  const denied = await guard("admin");
  if (denied) return denied;
  try {
    const csrf = await assertSameOrigin(req);
    if (csrf) return csrf;
    const id = await idOf(ctx);
    const db = await getDb();
    await db.delete(dishes).where(eq(dishes.id, id));
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}