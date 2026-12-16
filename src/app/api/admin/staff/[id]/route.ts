import { and, eq, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { staffAccounts } from "@/db/schema";
import { assertSameOrigin, guard, getSessionUser } from "@/lib/auth";
import { errorResponse, json, OrderError, readJson } from "@/lib/http";
import { hashPassword, validatePasswordStrength } from "@/lib/password";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function idOf(ctx: Ctx): Promise<number> {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) throw new OrderError("账号不存在", 404);
  return id;
}

/** 修改角色 / 启停 / 重置密码（仅管理员） */
export async function PATCH(req: Request, ctx: Ctx) {
  const denied = await guard("admin");
  if (denied) return denied;
  try {
    const csrf = await assertSameOrigin(req);
    if (csrf) return csrf;
    const id = await idOf(ctx);
    const body = await readJson<{ role?: string; active?: boolean; password?: string }>(req, 8 * 1024);
    const me = await getSessionUser();
    const db = await getDb();

    const [target] = await db.select().from(staffAccounts).where(eq(staffAccounts.id, id));
    if (!target) throw new OrderError("账号不存在", 404);

    const patch: Partial<typeof staffAccounts.$inferInsert> = {};

    if (body.role !== undefined) {
      if (body.role !== "admin" && body.role !== "staff") throw new OrderError("角色不正确");
      patch.role = body.role;
    }
    if (body.active !== undefined) patch.active = Boolean(body.active);

    const demotingOrDisabling =
      (patch.role === "staff" && target.role === "admin") || (patch.active === false && target.active);
    if (demotingOrDisabling) {
      if (me?.id === target.id) throw new OrderError("不能停用或降级当前登录的账号");
      const [others] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(staffAccounts)
        .where(and(eq(staffAccounts.role, "admin"), eq(staffAccounts.active, true), ne(staffAccounts.id, target.id)));
      if ((others?.n ?? 0) === 0) throw new OrderError("至少需要保留一个启用状态的管理员");
    }

    if (body.password !== undefined) {
      const weak = validatePasswordStrength(String(body.password));
      if (weak) throw new OrderError(weak);
      patch.passwordHash = await hashPassword(String(body.password));
    }

    if (!Object.keys(patch).length) throw new OrderError("无更新内容");

    const [row] = await db
      .update(staffAccounts)
      .set(patch)
      .where(eq(staffAccounts.id, id))
      .returning({
        id: staffAccounts.id,
        username: staffAccounts.username,
        role: staffAccounts.role,
        active: staffAccounts.active,
      });
    return json(row);
  } catch (e) {
    return errorResponse(e);
  }
}