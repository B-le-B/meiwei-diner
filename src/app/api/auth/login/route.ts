import { authenticate, clientIp, setSession, makeToken } from "@/lib/auth";
import { json, OrderError, readJson } from "@/lib/http";
import { checkLoginRate } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const ip = await clientIp();
    const body = await readJson<{ username?: string; password?: string }>(req, 4 * 1024);
    const username = String(body.username ?? "").trim().slice(0, 40);
    const password = String(body.password ?? "");

    // 限流放宽一点，避免误伤多人共用出口 IP 的门店
    const limited = checkLoginRate(ip, username || "-");
    if (!limited.ok) {
      return json(
        { error: `登录尝试过多，请 ${limited.retryAfter} 秒后再试` },
        429,
        { headers: { "Retry-After": String(limited.retryAfter) } },
      );
    }

    if (!username || !password) throw new OrderError("请输入用户名和密码");
    const user = await authenticate(username, password);
    if (!user) throw new OrderError("用户名或密码错误", 401);

    await setSession(makeToken(user.id));
    return json({ ok: true, role: user.role, username: user.username });
  } catch (e) {
    if (e instanceof OrderError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "服务器错误，请稍后再试" }, 500);
  }
}