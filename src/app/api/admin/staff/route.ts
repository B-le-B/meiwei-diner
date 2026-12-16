import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { staffAccounts } from "@/db/schema";
import { assertSameOrigin, guard } from "@/lib/auth";
import { errorResponse, json, OrderError, readJson } from "@/lib/http";
import { hashPassword, validatePasswordStrength } from "@/lib/password";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await guard("admin");
  if (denied) return denied;
  const db = await getDb();
  const rows = await db
    .select({
      id: staffAccounts.id,
      username: staffAccounts.username,
      role: staffAccounts.role,
      active: staffAccounts.active,
      createdAt: staffAccounts.createdAt,
      lastLoginAt: staffAccounts.lastLoginAt,
    })
    .from(staffAccounts)
    .orderBy(asc(staffAccounts.id));
  return json(
    rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      lastLoginAt: r.lastLoginAt?.toISOString() ?? null,
    })),
  );
}

export async function POST(req: Request) {
  const denied = await guard("admin");
  if (denied) return denied;
  try {
    const csrf = await assertSameOrigin(req);
    if (csrf) return csrf;
    const body = await readJson<{ username?: string; password?: string; role?: string }>(req, 8 * 1024);
    const username = String(body.username ?? "").trim().slice(0, 40);
    const password = String(body.password ?? "");
    const role = body.role === "admin" ? "admin" : "staff";

    if (!/^[a-zA-Z0-9_.-]{3,40}$/.test(username)) throw new OrderError("用户名需为 3–40 位字母、数字或 _ . -");
    const weak = validatePasswordStrength(password);
    if (weak) throw new OrderError(weak);

    const db = await getDb();
    const [existing] = await db.select({ id: staffAccounts.id }).from(staffAccounts).where(eq(staffAccounts.username, username));
    if (existing) throw new OrderError("用户名已存在", 409);

    const [row] = await db
      .insert(staffAccounts)
      .values({ username, passwordHash: await hashPassword(password), role })
      .returning({ id: staffAccounts.id, username: staffAccounts.username, role: staffAccounts.role });
    return json(row, 201);
  } catch (e) {
    return errorResponse(e);
  }
}