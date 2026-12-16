import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { diningTables, dishes, orderItems, orders, type PaymentChannel } from "@/db/schema";
import { publish } from "@/lib/bus";
import { errorResponse, json, OrderError, readJson } from "@/lib/http";
import { attachItems } from "@/lib/orders";
import { channelConfig, isPaymentChannel, publicChannels } from "@/lib/payment";
import { rateLimit } from "@/lib/rateLimit";
import { clientIp } from "@/lib/auth";
import { getShop } from "@/lib/shop";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_TOTAL = 1_000_000; // 单笔订单上限 1 万元

/** 顾客按本机保存的订单号查询自己的订单列表 */
export async function GET(req: Request) {
  const ids = (new URL(req.url).searchParams.get("ids") || "")
    .split(",")
    .filter((s) => UUID.test(s))
    .slice(0, 50);
  if (!ids.length) return json([]);
  const db = await getDb();
  const rows = await db.select().from(orders).where(inArray(orders.id, ids)).orderBy(desc(orders.createdAt));
  return json(await attachItems(db, rows));
}

type ItemInput = {
  dishId?: number;
  quantity?: number;
  selections?: Record<string, string[]>;
  note?: string;
};

export async function POST(req: Request) {
  try {
    const ip = await clientIp();
    // 公开下单接口限流：同一 IP 每分钟 20 单
    if (!rateLimit(`order:${ip}`, { limit: 20, windowMs: 60_000 }).ok) {
      throw new OrderError("下单过于频繁，请稍后再试", 429);
    }

    const body = await readJson<{
      type?: string;
      tableCode?: string;
      customerName?: string;
      phone?: string;
      address?: string;
      note?: string;
      paymentMethod?: string;
      items?: ItemInput[];
    }>(req);

    const type = body.type ?? "";
    if (!["dine_in", "pickup", "takeout"].includes(type)) throw new OrderError("请选择用餐方式");
    const customerName = String(body.customerName ?? "").trim().slice(0, 30);
    const phone = String(body.phone ?? "").trim().slice(0, 20);
    const address = String(body.address ?? "").trim().slice(0, 200);
    const note = String(body.note ?? "").trim().slice(0, 200);
    let tableCode: string | null = null;

    const db = await getDb();
    const shop = await getShop(db);

    // 支付方式必须是商家启用中的渠道，避免顾客提交未开放的支付方式
    // 兼容旧客户端：paymentMethod="online" 视为「第一个可用的线上渠道」
    const rawMethod = String(body.paymentMethod ?? "cash");
    const legacyOnline = rawMethod === "online";
    const enabledOnline = publicChannels(shop.paymentConfig).find((c) => c.online);
    const channel = (legacyOnline
      ? (enabledOnline?.channel ?? "cash")
      : isPaymentChannel(rawMethod)
        ? rawMethod
        : "cash") as PaymentChannel;
    if (!channelConfig(shop.paymentConfig, channel).enabled) {
      throw new OrderError("该支付方式暂不可用，请重新选择");
    }

    if (type === "dine_in") {
      const code = String(body.tableCode ?? "").trim().slice(0, 20);
      if (!code) throw new OrderError("请选择桌号");
      const [t] = await db.select().from(diningTables).where(eq(diningTables.code, code));
      if (!t) throw new OrderError("桌号不存在，请重新选择");
      tableCode = t.code;
    } else {
      if (!/^[0-9+\- ]{6,20}$/.test(phone)) throw new OrderError("请填写正确的手机号");
      if (type === "takeout" && address.length < 4) throw new OrderError("请填写配送地址");
    }

    const inputs = Array.isArray(body.items) ? body.items : [];
    if (!inputs.length) throw new OrderError("购物车是空的");
    if (inputs.length > 60) throw new OrderError("单次下单菜品过多");

    const ids = [...new Set(inputs.map((i) => Number(i.dishId)).filter((n) => Number.isInteger(n)))];
    const dishRows = ids.length ? await db.select().from(dishes).where(inArray(dishes.id, ids)) : [];
    const dishMap = new Map(dishRows.map((d) => [d.id, d]));

    let total = 0;
    const qtyByDish = new Map<number, number>();
    const lines: { dishId: number; name: string; price: number; quantity: number; options: string; note: string }[] = [];

    for (const input of inputs) {
      const dish = dishMap.get(Number(input.dishId));
      if (!dish || !dish.available) throw new OrderError("部分菜品已下架，请刷新菜单后重试");
      const quantity = Number(input.quantity);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw new OrderError("菜品数量不正确");

      let unit = dish.price;
      const parts: string[] = [];
      const selections = input.selections ?? {};
      for (const g of dish.optionGroups) {
        const raw = selections[g.name];
        const sel = Array.isArray(raw) ? raw.map(String) : [];
        if (g.required && sel.length === 0) throw new OrderError(`「${dish.name}」请选择${g.name}`);
        if (!g.multiple && sel.length > 1) throw new OrderError(`「${dish.name}」${g.name}只能选一项`);
        for (const s of sel) {
          const choice = g.choices.find((c) => c.name === s);
          if (!choice) throw new OrderError(`「${dish.name}」的选项已变更，请刷新后重试`);
          unit += choice.price;
        }
        if (sel.length) parts.push(`${g.name}:${sel.join("/")}`);
      }
      total += unit * quantity;
      if (total > MAX_TOTAL) throw new OrderError("订单金额超出限制");
      qtyByDish.set(dish.id, (qtyByDish.get(dish.id) ?? 0) + quantity);
      lines.push({
        dishId: dish.id,
        name: dish.name,
        price: unit,
        quantity,
        options: parts.join("；"),
        note: String(input.note ?? "").trim().slice(0, 100),
      });
    }

    const orderId = await db.transaction(async (tx) => {
      for (const [dishId, q] of qtyByDish) {
        const dish = dishMap.get(dishId)!;
        if (dish.stock === null) continue;
        const updated = await tx
          .update(dishes)
          .set({ stock: sql`${dishes.stock} - ${q}` })
          .where(and(eq(dishes.id, dishId), sql`${dishes.stock} >= ${q}`))
          .returning({ id: dishes.id });
        if (!updated.length) throw new OrderError(`「${dish.name}」库存不足`, 409);
      }
      const [order] = await tx
        .insert(orders)
        .values({
          type,
          tableCode,
          customerName,
          phone,
          address: type === "takeout" ? address : "",
          note,
          // 在线支付统一在下单后由收银台发起（/api/orders/[id]/pay）
          paymentMethod: channel,
          paymentStatus: "unpaid",
          total,
        })
        .returning({ id: orders.id });
      await tx.insert(orderItems).values(lines.map((l) => ({ ...l, orderId: order.id })));
      return order.id;
    });

    publish({ type: "order:created", orderId });

    const [row] = await db.select().from(orders).where(eq(orders.id, orderId));
    const [dto] = await attachItems(db, [row]);
    return json(dto, 201);
  } catch (e) {
    return errorResponse(e);
  }
}