import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { orders } from "@/db/schema";
import { clientIp } from "@/lib/auth";
import { publish } from "@/lib/bus";
import { errorResponse, json, OrderError, readJson } from "@/lib/http";
import { attachItems, recordPayment } from "@/lib/orders";
import { channelConfig, isPaymentChannel, isOnlineChannel, mockTransactionId, publicChannels } from "@/lib/payment";
import { rateLimit } from "@/lib/rateLimit";
import { getShop } from "@/lib/shop";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 收银台所需信息：订单当前支付状态 + 本单可用渠道 + 已选渠道的收款码。
 * 顾客可以在这里改选渠道，所以渠道列表要跟着订单一起给。
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    if (!UUID.test(id)) throw new OrderError("订单不存在", 404);

    const db = await getDb();
    const [order] = await db.select().from(orders).where(eq(orders.id, id));
    if (!order) throw new OrderError("订单不存在", 404);

    const shop = await getShop(db);
    const cfg = channelConfig(shop.paymentConfig, order.paymentMethod as never);
    const channels = publicChannels(shop.paymentConfig).filter((c) => c.online || c.channel === "cash");

    return json({
      order: (await attachItems(db, [order]))[0],
      channels,
      payment: {
        channel: order.paymentMethod,
        mode: cfg.mode,
        qrUrl: cfg.mode === "qrcode" ? cfg.qrUrl : "",
        accountName: cfg.accountName,
        note: cfg.note,
        redirectUrl: "",
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}

/**
 * 顾客发起支付。
 *
 * - 模拟模式：直接写入收款流水并标记已支付（演示环境）
 * - 收款码模式：返回收款码，顾客扫码后由店员确认到账
 * - 网关模式：返回待跳转状态，真实接入时在这里调用网关下单接口拿支付链接
 *
 * 幂等：已支付订单重复调用直接返回当前状态，不重复写流水。
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const ip = await clientIp();
    if (!rateLimit(`pay:${ip}`, { limit: 20, windowMs: 60_000 }).ok) {
      throw new OrderError("操作过于频繁，请稍后再试", 429);
    }

    const { id } = await ctx.params;
    if (!UUID.test(id)) throw new OrderError("订单不存在", 404);
    const body = await readJson<{ channel?: string; method?: string }>(req, 4 * 1024);

    const db = await getDb();
    const [order] = await db.select().from(orders).where(eq(orders.id, id));
    if (!order) throw new OrderError("订单不存在", 404);
    if (order.status === "cancelled") throw new OrderError("订单已取消，无法支付", 409);
    if (order.paymentStatus === "refunded") throw new OrderError("订单已退款", 409);
    if (order.paymentStatus === "paid") {
      const [dto] = await attachItems(db, [order]);
      return json({ order: dto, payment: { channel: order.paymentMethod, mode: "simulated", qrUrl: "", accountName: "", note: "", redirectUrl: "" } });
    }

    // 允许顾客改选支付方式；未指定时沿用下单时的渠道
    const requested = body.channel ?? (body.method === "online" ? order.paymentMethod : undefined);
    const channel = requested === undefined ? order.paymentMethod : String(requested);
    if (!isPaymentChannel(channel)) throw new OrderError("支付方式不正确");

    const shop = await getShop(db);
    const cfg = channelConfig(shop.paymentConfig, channel);
    if (!cfg.enabled) throw new OrderError("该支付方式暂不可用，请选择其他方式", 409);
    if (!isOnlineChannel(channel)) throw new OrderError("到店付款无需在线支付", 409);

    // 改选渠道时同步到订单，后台与报表都按实际渠道记账
    if (channel !== order.paymentMethod) {
      await db.update(orders).set({ paymentMethod: channel, updatedAt: new Date() }).where(eq(orders.id, id));
    }

    let paid = false;
    if (cfg.mode === "simulated") {
      paid = await db.transaction((tx) => recordPayment(tx, id, channel, "mock", mockTransactionId(`mock_${channel}`)));
      if (paid) publish({ type: "order:paid", orderId: id });
    }

    const [row] = await db.select().from(orders).where(eq(orders.id, id));
    const [dto] = await attachItems(db, [row]);

    // 待支付时把收款码 / 跳转所需信息一并返回，前端据此渲染下一步；
    // 收款码只在收款码模式下下发，避免把商户凭据误发给顾客
    return json({
      order: dto,
      payment: {
        channel,
        mode: cfg.mode,
        qrUrl: cfg.mode === "qrcode" ? cfg.qrUrl : "",
        accountName: cfg.accountName,
        note: cfg.note,
        // 网关模式下真实接入会返回支付链接；演示环境为空
        redirectUrl: "",
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}