import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { orders } from "@/db/schema";
import { assertSameOrigin } from "@/lib/auth";
import { publish } from "@/lib/bus";
import { errorResponse, json, OrderError, readJson } from "@/lib/http";
import { canTransition, transitionError } from "@/lib/orderState";
import { attachItems, restoreStock } from "@/lib/orders";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return json({ error: "订单不存在" }, 404);
  const db = await getDb();
  const [row] = await db.select().from(orders).where(eq(orders.id, id));
  if (!row) return json({ error: "订单不存在" }, 404);
  const [dto] = await attachItems(db, [row]);
  return json(dto);
}

/** 顾客仅可在商家接单前取消订单 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const denied = await assertSameOrigin(req);
    if (denied) return denied;

    const { id } = await ctx.params;
    if (!UUID.test(id)) throw new OrderError("订单不存在", 404);
    const body = await readJson<{ action?: string }>(req, 4 * 1024);
    if (body.action !== "cancel") throw new OrderError("不支持的操作");

    const db = await getDb();
    await db.transaction(async (tx) => {
      const [row] = await tx.select().from(orders).where(eq(orders.id, id)).for("update");
      if (!row) throw new OrderError("订单不存在", 404);
      if (!canTransition(row.status, "cancelled", "customer")) {
        throw new OrderError(transitionError(row.status, "cancelled", "customer"), 409);
      }
      if (row.paymentStatus === "paid") throw new OrderError("订单已支付，请联系店员处理退款", 409);
      await restoreStock(tx, id);
      await tx
        .update(orders)
        .set({ status: "cancelled", cancelReason: "顾客取消", updatedAt: new Date() })
        .where(eq(orders.id, id));
    });

    publish({ type: "order:updated", orderId: id, status: "cancelled" });

    const [row] = await db.select().from(orders).where(eq(orders.id, id));
    const [dto] = await attachItems(db, [row]);
    return json(dto);
  } catch (e) {
    return errorResponse(e);
  }
}