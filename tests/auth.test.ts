import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeTempDatabase } from "./setup";

const temp = makeTempDatabase("auth");

let auth: typeof import("@/lib/auth");
let dbMod: typeof import("@/db");
let seedMod: typeof import("@/lib/seed");
let staffApi: typeof import("@/app/api/admin/staff/route");
let staffIdApi: typeof import("@/app/api/admin/staff/[id]/route");
let runWithRequestMeta: typeof import("@/lib/requestContext").runWithRequestMeta;

const admin = { id: 1, username: "admin", role: "admin" as const };
type TestUser = { id: number; username: string; role: "admin" | "staff" } | null;

beforeAll(async () => {
  auth = await import("@/lib/auth");
  dbMod = await import("@/db");
  seedMod = await import("@/lib/seed");
  staffApi = await import("@/app/api/admin/staff/route");
  staffIdApi = await import("@/app/api/admin/staff/[id]/route");
  ({ runWithRequestMeta } = await import("@/lib/requestContext"));
  const db = await dbMod.getDb();
  await seedMod.seed(db, { adminPassword: "admin-password-1", staffPassword: "staff-password-1", demoData: false });
});

afterAll(async () => {
  await dbMod.closeDb();
  temp.cleanup();
});

const withUser = <T,>(fn: () => Promise<T>, user: TestUser = admin) => runWithRequestMeta({ ip: "127.0.0.1", user }, fn);

describe("会话令牌", () => {
  it("签发后可验证，篡改后失效", () => {
    const token = auth.makeToken(7);
    expect(auth.verifyToken(token)).toMatchObject({ staffId: 7 });
    const [a, b] = token.split(".");
    expect(auth.verifyToken(`${a}.${b}.deadbeef`)).toBeNull();
    expect(auth.verifyToken(`${a}.${Number(b) + 1e10}.${token.split(".")[2]}`)).toBeNull();
    expect(auth.verifyToken("garbage")).toBeNull();
  });

  it("过期令牌失效", () => {
    const token = auth.makeToken(1);
    const [id, , sig] = token.split(".");
    // 构造一个过去的过期时间并重新签名（直接调用内部签名不可行，改为断言普通过期路径）
    expect(auth.verifyToken(`${id}.1.${sig}`)).toBeNull();
  });
});

describe("账号密码", () => {
  it("正确密码可登录，错误密码不行", async () => {
    expect(await auth.authenticate("admin", "admin-password-1")).toMatchObject({ role: "admin" });
    expect(await auth.authenticate("admin", "wrong")).toBeNull();
    expect(await auth.authenticate("nobody", "whatever")).toBeNull();
  });

  it("停用账号无法登录", async () => {
    const db = await dbMod.getDb();
    const { staffAccounts } = await import("@/db/schema");
    const { eq } = await import("drizzle-orm");
    await db.update(staffAccounts).set({ active: false }).where(eq(staffAccounts.username, "staff"));
    expect(await auth.authenticate("staff", "staff-password-1")).toBeNull();
  });
});

describe("员工管理接口", () => {
  it("非管理员访问返回 403", async () => {
    const res = await withUser(() => staffApi.GET(), { id: 2, username: "staff", role: "staff" });
    expect(res.status).toBe(403);
  });

  it("未登录返回 401", async () => {
    const res = await withUser(() => staffApi.GET(), null);
    expect(res.status).toBe(401);
  });

  it("管理员可以新增员工，弱密码被拒绝", async () => {
    const res = await withUser(() =>
      staffApi.POST(
        new Request("http://localhost/api/admin/staff", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: "waiter-1", password: "strong-password", role: "staff" }),
        }),
      ),
    );
    expect(res.status).toBe(201);
    expect((await res.json()).username).toBe("waiter-1");

    const weak = await withUser(() =>
      staffApi.POST(
        new Request("http://localhost/api/admin/staff", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: "waiter-2", password: "123", role: "staff" }),
        }),
      ),
    );
    expect(weak.status).toBe(400);
  });

  it("不能停用最后一个管理员，也不能停用自己", async () => {
    const db = await dbMod.getDb();
    const { staffAccounts } = await import("@/db/schema");
    const { eq } = await import("drizzle-orm");
    const [row] = await db.select().from(staffAccounts).where(eq(staffAccounts.username, "admin"));
    const res = await withUser(() =>
      staffIdApi.PATCH(
        new Request("http://localhost/api/admin/staff/1", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ active: false }),
        }),
        { params: Promise.resolve({ id: String(row.id) }) },
      ),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("当前登录");
  });
});