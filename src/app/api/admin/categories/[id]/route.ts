import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { categories } from "@/db/schema";
import { assertSameOrigin, guard } from "@/lib/auth";
import { errorResponse, json, OrderError, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function idOf(ctx: Ctx): Promise<number> {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) throw new OrderError("分类不存在", 404);
  return id;
}

export async function PATCH(req: Request, ctx: Ctx) {
  const denied = await guard("admin");
  if (denied) return denied;
  try {
    const csrf = await assertSameOrigin(req);
    if (csrf) return csrf;
    const id = await idOf(ctx);
    const body = await readJson<{ name?: unknown; sort?: unknown }>(req, 4 * 1024);
    const patch: Partial<typeof categories.$inferInsert> = {};
    if (typeof body.name === "string") {
      const name = body.name.trim().slice(0, 30);
      if (!name) throw new OrderError("名称不能为空");
      patch.name = name;
    }
    if (Number.isInteger(body.sort)) patch.sort = body.sort as number;
    if (!Object.keys(patch).length) throw new OrderError("无更新内容");
    const db = await getDb();
    const [row] = await db.update(categories).set(patch).where(eq(categories.id, id)).returning();
    if (!row) throw new OrderError("分类不存在", 404);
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
    await db.delete(categories).where(eq(categories.id, id));
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}