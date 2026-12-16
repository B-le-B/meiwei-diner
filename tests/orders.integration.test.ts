/**
 * 集成测试：真实 PGlite + 迁移 + 种子，验证下单 / 库存 / 取消 / 支付 / 状态机。
 * 直接调用 lib 层，路由层只是薄包装。
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeTempDatabase } from "./setup";

const temp = makeTempDatabase("integration");

type Mods = {
  db: typeof import("@/db");
  seedMod: typeof import("@/lib/seed");
  schema: typeof import("@/db/schema");
  ordersLib: typeof import("@/lib/orders");
  http: typeof import("@/lib/http");
  bus: typeof import("@/lib/bus");
};

let m: Mods;

beforeAll(async () => {
  m = {
    db: await import("@/db"),
    seedMod: await import("@/lib/seed"),
    schema: await import("@/db/schema"),
    ordersLib: await import("@/lib/orders"),
    http: await import("@/lib/http"),
    bus: await import("@/lib/bus"),
  };
  const db = await m.db.getDb();
  await m.seedMod.seed(db, { adminPassword: "admin-test-password", staffPassword: "staff-test-password" });
});

afterAll(async () => {
  await m.db.closeDb();
  temp.cleanup();
});

/** 构造一个"合法下单"的请求体，dishId 在测试内查询 */
async function placeOrder(
  dishId: number,
  quantity: number,
  opts: { type?: string; payment?: "cash" | "online" | "wechat" | "alipay"; selections?: Record<string, string[]> } = {},
) {
  // 复用路由处理函数，验证端到端（含服务端计价与库存扣减）
  const { POST } = await import("@/app/api/orders/route");
  const res = await withMeta(() =>
    POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: opts.type ?? "pickup",
          phone: "13800138000",
          paymentMethod: opts.payment ?? "cash",
          items: [{ dishId, quantity, selections: opts.selections ?? {} }],
        }),
      }),
    ),
  );
  return { status: res.status, body: await res.json() };
}

const { runWithRequestMeta } = await import("@/lib/requestContext");

/** 测试中模拟 Next 的请求上下文（IP / 登录态 / 同源校验） */
function withMeta<T>(fn: () => Promise<T>, user: { id: number; username: string; role: "admin" | "staff" } | null = null) {
  return runWithRequestMeta({ ip: "127.0.0.1", user }, fn);
}

async function getDish(name: string) {
  const db = await m.db.getDb();
  const { dishes } = m.schema;
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(dishes).where(eq(dishes.name, name));
  return row;
}

describe("下单与库存", () => {
  it("下单成功并扣减库存", async () => {
    const dish = await getDish("红烧肉"); // stock 20
    const before = dish.stock!;
    const { status, body } = await placeOrder(dish.id, 2);
    expect(status).toBe(201);
    expect(body.total).toBe(dish.price * 2);
    expect(body.paymentStatus).toBe("unpaid");
    const after = await getDish("红烧肉");
    expect(after.stock).toBe(before - 2);
  });

  it("库存不足返回 409 且不产生订单", async () => {
    const dish = await getDish("清蒸鲈鱼"); // stock 10
    const db = await m.db.getDb();
    const { orders } = m.schema;
    const { sql } = await import("drizzle-orm");
    const [before] = await db.select({ n: sql<number>`count(*)::int` }).from(orders);
    const { status, body } = await placeOrder(dish.id, 11); // 库存 10
    expect(status).toBe(409);
    expect(body.error).toContain("库存不足");
    const [after] = await db.select({ n: sql<number>`count(*)::int` }).from(orders);
    expect(after.n).toBe(before.n);
  });

  it("必选规格未选被拒绝", async () => {
    const dish = await getDish("宫保鸡丁"); // 有必选辣度 + 份量
    const { status, body } = await placeOrder(dish.id, 1);
    expect(status).toBe(400);
    expect(body.error).toContain("请选择");
  });

  it("规格加价计入总价", async () => {
    const dish = await getDish("宫保鸡丁");
    const { status, body } = await placeOrder(dish.id, 1, { selections: { 辣度: ["微辣"], 份量: ["大份"] } });
    expect(status).toBe(201);
    expect(body.total).toBe(dish.price + 800);
    expect(body.items[0].options).toContain("份量:大份");
  });

  it("无效请求体返回 400", async () => {
    const { POST } = await import("@/app/api/orders/route");
    const res = await withMeta(() =>
      POST(
        new Request("http://localhost/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{not json",
        }),
      ),
    );
    expect(res.status).toBe(400);
  });
});

describe("订单状态与取消", () => {
  it("顾客取消待接单订单会归还库存", async () => {
    const dish = await getDish("杨枝甘露"); // stock 15
    const before = (await getDish("杨枝甘露")).stock!;
    const created = await placeOrder(dish.id, 3);
    expect((await getDish("杨枝甘露")).stock).toBe(before - 3);

    const { PATCH } = await import("@/app/api/orders/[id]/route");
    const res = await withMeta(() =>
      PATCH(
        new Request(`http://localhost/api/orders/${created.body.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "cancel" }),
        }),
        { params: Promise.resolve({ id: created.body.id }) },
      ),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("cancelled");
    expect((await getDish("杨枝甘露")).stock).toBe(before);
  });

  it("商家接单后顾客无法取消", async () => {
    const dish = await getDish("可乐");
    const created = await placeOrder(dish.id, 1);
    const db = await m.db.getDb();
    const { orders } = m.schema;
    const { eq } = await import("drizzle-orm");
    await db.update(orders).set({ status: "preparing" }).where(eq(orders.id, created.body.id));

    const { PATCH } = await import("@/app/api/orders/[id]/route");
    const res = await withMeta(() =>
      PATCH(
        new Request(`http://localhost/api/orders/${created.body.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "cancel" }),
        }),
        { params: Promise.resolve({ id: created.body.id }) },
      ),
    );
    expect(res.status).toBe(409);
  });

  it("已取消订单重复取消返回 409", async () => {
    const dish = await getDish("拍黄瓜");
    const created = await placeOrder(dish.id, 1);
    const { PATCH } = await import("@/app/api/orders/[id]/route");
    const ctx = { params: Promise.resolve({ id: created.body.id }) };
    const make = () =>
      withMeta(() =>
        PATCH(
          new Request(`http://localhost/api/orders/${created.body.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "cancel" }),
          }),
          ctx,
        ),
      );
    expect((await make()).status).toBe(200);
    expect((await make()).status).toBe(409);
  });
});

describe("支付流水", () => {
  it("在线支付落流水，重复支付幂等", async () => {
    const dish = await getDish("柠檬红茶");
    const created = await placeOrder(dish.id, 1, {
      payment: "online",
      selections: { 冰量: ["少冰"], 甜度: ["半糖"] },
    });
    expect(created.body.paymentStatus).toBe("unpaid");

    const { POST } = await import("@/app/api/orders/[id]/pay/route");
    const ctx = { params: Promise.resolve({ id: created.body.id }) };
    const pay = () =>
      withMeta(() =>
        POST(
          new Request(`http://localhost/api/orders/${created.body.id}/pay`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ method: "online" }),
          }),
          ctx,
        ),
      );

    const first = await pay();
    expect(first.status).toBe(200);
    expect((await first.json()).order.paymentStatus).toBe("paid");

    const second = await pay();
    expect(second.status).toBe(200);
    expect((await second.json()).order.paymentStatus).toBe("paid");

    const db = await m.db.getDb();
    const { payments } = m.schema;
    const { eq, sql } = await import("drizzle-orm");
    const [count] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(payments)
      .where(eq(payments.orderId, created.body.id));
    expect(count.n).toBe(1);
    expect(await m.ordersLib.paidAmountOf(db, created.body.id)).toBe(created.body.total);
  });

  it("到店付款订单不能走在线支付", async () => {
    const dish = await getDish("红豆双皮奶");
    const created = await placeOrder(dish.id, 1, { payment: "cash" });
    const { POST } = await import("@/app/api/orders/[id]/pay/route");
    const res = await withMeta(() =>
      POST(
        new Request(`http://localhost/api/orders/${created.body.id}/pay`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ method: "online" }),
        }),
        { params: Promise.resolve({ id: created.body.id }) },
      ),
    );
    expect(res.status).toBe(409);
  });

  it("已收款订单不允许取消（需先退款）", async () => {
    const dish = await getDish("扬州炒饭");
    const created = await placeOrder(dish.id, 1, { payment: "online" });
    const { POST } = await import("@/app/api/orders/[id]/pay/route");
    const payRes = await withMeta(() =>
      POST(
        new Request(`http://localhost/api/orders/${created.body.id}/pay`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ method: "online" }),
        }),
        { params: Promise.resolve({ id: created.body.id }) },
      ),
    );
    expect(payRes.status).toBe(200);

    const { PATCH } = await import("@/app/api/admin/orders/[id]/route");
    const staffUser = { id: 1, username: "admin", role: "admin" as const };
    const res = await withMeta(
      () =>
        PATCH(
          new Request(`http://localhost/api/admin/orders/${created.body.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "cancelled" }),
          }),
          { params: Promise.resolve({ id: created.body.id }) },
        ),
      staffUser,
    );
    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain("退款");
  });
});

describe("退款", () => {
  /** 下单 + 支付成功的订单 */
  async function paidOrder(payment: "wechat" | "alipay") {
    const dish = await getDish("蒜蓉西兰花");
    const created = await placeOrder(dish.id, 1, { payment });
    const { POST } = await import("@/app/api/orders/[id]/pay/route");
    const res = await withMeta(() =>
      POST(
        new Request(`http://localhost/api/orders/${created.body.id}/pay`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ channel: payment }),
        }),
        { params: Promise.resolve({ id: created.body.id }) },
      ),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).order.paymentStatus).toBe("paid");
    return created.body.id as string;
  }

  async function refund(id: string, reason = "菜品问题") {
    const { PATCH } = await import("@/app/api/admin/orders/[id]/route");
    return withMeta(
      () =>
        PATCH(
          new Request(`http://localhost/api/admin/orders/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ paymentStatus: "refunded", refundReason: reason }),
          }),
          { params: Promise.resolve({ id }) },
        ),
      { id: 1, username: "admin", role: "admin" as const },
    );
  }

  it("退款写入退款流水并把订单标记为已退款", async () => {
    const id = await paidOrder("wechat");
    const res = await refund(id);
    expect(res.status).toBe(200);
    expect((await res.json()).paymentStatus).toBe("refunded");

    const db = await m.db.getDb();
    const { payments } = m.schema;
    const { eq } = await import("drizzle-orm");
    const rows = await db.select().from(payments).where(eq(payments.orderId, id));
    expect(rows.filter((r) => r.kind === "payment")).toHaveLength(1);
    expect(rows.filter((r) => r.kind === "refund")).toHaveLength(1);
    // 实收金额归零
    expect(await m.ordersLib.paidAmountOf(db, id)).toBe(0);
  });

  it("退款幂等：重复退款不重复写流水", async () => {
    const id = await paidOrder("alipay");
    expect((await refund(id)).status).toBe(200);
    expect((await refund(id)).status).toBe(200);

    const db = await m.db.getDb();
    const { payments } = m.schema;
    const { and, eq } = await import("drizzle-orm");
    const rows = await db
      .select()
      .from(payments)
      .where(and(eq(payments.orderId, id), eq(payments.kind, "refund")));
    expect(rows).toHaveLength(1);
  });

  it("未收款订单不能退款", async () => {
    const dish = await getDish("拍黄瓜");
    const created = await placeOrder(dish.id, 1, { payment: "cash" });
    const res = await refund(created.body.id);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain("未收款");
  });

  it("退款后可以取消订单（不再被已收款拦住）", async () => {
    const id = await paidOrder("wechat");
    await refund(id);
    const { PATCH } = await import("@/app/api/admin/orders/[id]/route");
    const res = await withMeta(
      () =>
        PATCH(
          new Request(`http://localhost/api/admin/orders/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "cancelled" }),
          }),
          { params: Promise.resolve({ id }) },
        ),
      { id: 1, username: "admin", role: "admin" as const },
    );
    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe("cancelled");
  });

  it("支付方式可改选：订单记录实际渠道", async () => {
    const dish = await getDish("可乐");
    const created = await placeOrder(dish.id, 1, { payment: "wechat" });
    const { POST } = await import("@/app/api/orders/[id]/pay/route");
    const res = await withMeta(() =>
      POST(
        new Request(`http://localhost/api/orders/${created.body.id}/pay`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ channel: "alipay" }),
        }),
        { params: Promise.resolve({ id: created.body.id }) },
      ),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).order.paymentMethod).toBe("alipay");
  });
});

describe("事件总线", () => {
  it("下单后发布 order:created 事件", async () => {
    const received: import("@/lib/bus").BusEvent[] = [];
    const unsubscribe = m.bus.subscribe([m.bus.CHANNEL_ALL], (e) => received.push(e));
    const dish = await getDish("小笼包(8只)");
    const created = await placeOrder(dish.id, 1);
    unsubscribe();
    expect(received.some((e) => e.type === "order:created" && e.orderId === created.body.id)).toBe(true);
  });
});

describe("健康检查", () => {
  it("数据库可用时返回 ok", async () => {
    const { GET } = await import("@/app/api/health/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.driver).toBe("pglite");
  });
});