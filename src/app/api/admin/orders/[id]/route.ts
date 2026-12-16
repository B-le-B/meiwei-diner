import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { orders } from "@/db/schema";
import { assertSameOrigin, guard } from "@/lib/auth";
import { publish } from "@/lib/bus";
import { errorResponse, json, OrderError, readJson } from "@/lib/http";
import { canTransition, isOrderStatus, transitionError } from "@/lib/orderState";
import { attachItems, recordPayment, recordRefund, restoreStock } from "@/lib/orders";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = await guard("staff");
  if (denied) return denied;
  try {
    const csrf = await assertSameOrigin(req);
    if (csrf) return csrf;

    const { id } = await ctx.params;
    if (!UUID.test(id)) throw new OrderError("订单不存在", 404);

    const body = await readJson<{
      status?: string;
      paymentStatus?: string;
      cancelReason?: string;
      refundReason?: string;
    }>(req, 8 * 1024);
    const status = body.status;
    const paymentStatus = body.paymentStatus;
    if (status !== undefined && !isOrderStatus(status)) throw new OrderError("状态不正确");
    if (paymentStatus !== undefined && !["paid", "unpaid", "refunded"].includes(paymentStatus)) {
      throw new OrderError("支付状态不正确");
    }
    if (!status && !paymentStatus) throw new OrderError("无更新内容");
    if (paymentStatus === "unpaid") throw new OrderError("已收款订单不支持改回未支付");

    const db = await getDb();
    const events: ("updated" | "paid")[] = [];

    await db.transaction(async (tx) => {
      const [row] = await tx.select().from(orders).where(eq(orders.id, id)).for("update");
      if (!row) throw new OrderError("订单不存在", 404);

      const patch: Partial<typeof orders.$inferInsert> = { updatedAt: new Date() };

      if (status && status !== row.status) {
        if (!canTransition(row.status, status, "staff")) {
          throw new OrderError(transitionError(row.status, status, "staff"), 409);
        }
        if (status === "cancelled") {
          if (row.paymentStatus === "paid") throw new OrderError("订单已收款，请先办理退款后再取消", 409);
          await restoreStock(tx, id);
          patch.cancelReason = String(body.cancelReason ?? "").trim().slice(0, 100) || "商家取消";
        }
        patch.status = status;
        events.push("updated");

        // 完成订单视为已收款（餐饮习惯），按订单实际渠道补一笔流水
        if (status === "completed" && row.paymentStatus === "unpaid") {
          const recorded = await recordPayment(tx, id, row.paymentMethod, "cashier");
          if (recorded) events.push("paid");
        }
      }

      if (paymentStatus === "paid") {
        const recorded = await recordPayment(tx, id, row.paymentMethod, "cashier");
        if (recorded) events.push("paid");
      }

      // 退款：写一条退款流水并把订单标记为已退款
      if (paymentStatus === "refunded") {
        const refunded = await recordRefund(tx, id, String(body.refundReason ?? "").trim());
        if (refunded) events.push("paid");
      }

      await tx.update(orders).set(patch).where(eq(orders.id, id));
    });

    if (events.includes("updated")) publish({ type: "order:updated", orderId: id, status });
    if (events.includes("paid")) publish({ type: "order:paid", orderId: id });

    const [row] = await db.select().from(orders).where(eq(orders.id, id));
    const [dto] = await attachItems(db, [row]);
    return json(dto);
  } catch (e) {
    return errorResponse(e);
  }
}