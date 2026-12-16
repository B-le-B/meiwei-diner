import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { staffAccounts } from "@/db/schema";
import { getSessionSecret, isProduction } from "./env";
import { verifyPassword } from "./password";
import { currentRequestMeta } from "./requestContext";

export type Role = "admin" | "staff";

export type SessionUser = {
  id: number;
  username: string;
  role: Role;
};

/**
 * 会话 Cookie：payload.staffId.exp.signature（HMAC-SHA256）。
 * 每次 guard 都会回查账号，停用 / 改角色即时生效。
 */
export function cookieName(): string {
  // __Host- 前缀要求 Secure + Path=/ + 无 Domain，仅在生产（HTTPS）使用
  return isProduction ? "__Host-meiwei_session" : "meiwei_session";
}

function sign(value: string) {
  return crypto.createHmac("sha256", getSessionSecret()).update(value).digest("hex");
}

function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

const SESSION_DAYS = 7;

export function makeToken(staffId: number) {
  const exp = Date.now() + SESSION_DAYS * 24 * 3600 * 1000;
  const payload = `${staffId}.${exp}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyToken(token?: string): { staffId: number; exp: number } | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [staffIdRaw, expRaw, sig] = parts;
  if (!safeEqual(sig, sign(`${staffIdRaw}.${expRaw}`))) return null;
  const exp = Number(expRaw);
  const staffId = Number(staffIdRaw);
  if (!Number.isInteger(staffId) || staffId <= 0) return null;
  if (!Number.isFinite(exp) || exp < Date.now()) return null;
  return { staffId, exp };
}

export const SESSION_MAX_AGE = SESSION_DAYS * 24 * 3600;

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: isProduction,
    maxAge: SESSION_MAX_AGE,
  };
}

export async function setSession(token: string) {
  const store = await cookies();
  store.set(cookieName(), token, sessionCookieOptions());
}

export async function clearSession() {
  const store = await cookies();
  store.delete(cookieName());
}

/** 读取当前登录员工（每次回查数据库） */
export async function getSessionUser(): Promise<SessionUser | null> {
  const meta = currentRequestMeta();
  if (meta) return meta.user ?? null;
  const store = await cookies();
  const parsed = verifyToken(store.get(cookieName())?.value);
  if (!parsed) return null;
  const db = await getDb();
  const [row] = await db
    .select({ id: staffAccounts.id, username: staffAccounts.username, role: staffAccounts.role })
    .from(staffAccounts)
    .where(and(eq(staffAccounts.id, parsed.staffId), eq(staffAccounts.active, true)));
  if (!row) return null;
  return { id: row.id, username: row.username, role: row.role === "admin" ? "admin" : "staff" };
}

/** 兼容旧调用：返回角色 */
export async function getRole(): Promise<Role | null> {
  return (await getSessionUser())?.role ?? null;
}

/** 接口鉴权：返回 null 表示通过，否则返回错误响应。staff 级别接口 admin 也可访问 */
export async function guard(level: "staff" | "admin"): Promise<Response | null> {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "请先登录" }, { status: 401 });
  if (level === "admin" && user.role !== "admin") {
    return Response.json({ error: "没有权限" }, { status: 403 });
  }
  return null;
}

/** 校验用户名 + 密码 */
export async function authenticate(username: string, password: string): Promise<SessionUser | null> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(staffAccounts)
    .where(and(eq(staffAccounts.username, username), eq(staffAccounts.active, true)));
  if (!row) {
    // 未查到时也做一次哈希校验，避免通过响应时间判断账号是否存在
    await verifyPassword(password, "scrypt$32768$8$1$00000000000000000000000000000000$" + "00".repeat(32));
    return null;
  }
  if (!(await verifyPassword(password, row.passwordHash))) return null;
  await db.update(staffAccounts).set({ lastLoginAt: new Date() }).where(eq(staffAccounts.id, row.id));
  return { id: row.id, username: row.username, role: row.role === "admin" ? "admin" : "staff" };
}

/**
 * CSRF 兜底：写接口校验请求来源与 Host 一致。
 * 配合 JSON-only 请求体和 SameSite=Lax Cookie 使用。
 */
export async function assertSameOrigin(req: Request): Promise<Response | null> {
  const meta = currentRequestMeta();
  if (meta) return null; // 测试注入的请求上下文，跳过同源校验
  const h = await headers();
  const host = h.get("host") ?? "";
  // 反向代理后 Host 可能是内部地址，公开域名在 X-Forwarded-Host
  const forwardedHost = (h.get("x-forwarded-host") ?? "").split(",")[0].trim();
  const source = req.headers.get("origin") ?? req.headers.get("referer");
  if (!source) {
    // 同源 fetch 在部分浏览器/客户端可能不带 Origin；无 Origin 时检查是否 JSON 请求
    const ct = req.headers.get("content-type") ?? "";
    return ct.includes("application/json") ? null : Response.json({ error: "无效的请求来源" }, { status: 403 });
  }
  try {
    const originHost = new URL(source).host;
    if (originHost === host || (forwardedHost && originHost === forwardedHost)) return null;
  } catch {
    /* fallthrough */
  }
  return Response.json({ error: "无效的请求来源" }, { status: 403 });
}

/** 客户端 IP（用于限流；部署在反代后请确保透传 X-Forwarded-For） */
export async function clientIp(): Promise<string> {
  const meta = currentRequestMeta();
  if (meta) return meta.ip;
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return h.get("x-real-ip") ?? "local";
}