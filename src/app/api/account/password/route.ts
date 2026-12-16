import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { staffAccounts } from "@/db/schema";
import { assertSameOrigin, getSessionUser, makeToken, setSession } from "@/lib/auth";
import { errorResponse, json, OrderError, readJson } from "@/lib/http";
import { hashPassword, validatePasswordStrength, verifyPassword } from "@/lib/password";

export const dynamic = "force-dynamic";

/** 当前登录员工修改自己的密码 */
export async function POST(req: Request) {
  try {
    const csrf = await assertSameOrigin(req);
    if (csrf) return csrf;
    const me = await getSessionUser();
    if (!me) throw new OrderError("请先登录", 401);

    const body = await readJson<{ currentPassword?: string; newPassword?: string }>(req, 8 * 1024);
    const current = String(body.currentPassword ?? "");
    const next = String(body.newPassword ?? "");
    if (!current) throw new OrderError("请输入当前密码");
    const weak = validatePasswordStrength(next);
    if (weak) throw new OrderError(weak);
    if (current === next) throw new OrderError("新密码不能与当前密码相同");

    const db = await getDb();
    const [row] = await db.select().from(staffAccounts).where(eq(staffAccounts.id, me.id));
    if (!row || !(await verifyPassword(current, row.passwordHash))) throw new OrderError("当前密码不正确", 401);

    await db
      .update(staffAccounts)
      .set({ passwordHash: await hashPassword(next) })
      .where(eq(staffAccounts.id, me.id));
    // 重新签发会话（密码变更后旧会话仍有效，这里刷新过期时间）
    await setSession(makeToken(me.id));
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}