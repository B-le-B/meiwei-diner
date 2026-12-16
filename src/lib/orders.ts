import { and, eq, inArray, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db";
import { dishes, orderItems, orders, payments } from "@/db/schema";
import { OrderError } from "./http";
import { mockTransactionId } from "./payment";
import type { OrderDTO } from "./types";

export type OrderRow = typeof orders.$inferSelect;
export type OrderItemRow = typeof orderItems.$inferSelect;

export { HttpError as OrderError } from "./http";

export async function attachItems(db: Db, rows: OrderRow[]): Promise<OrderDTO[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const items = await db.select().from(orderItems).where(inArray(orderItems.orderId, ids)).orderBy(orderItems.id);
  const byOrder = new Map<string, OrderItemRow[]>();
  for (const it of items) {
    const list = byOrder.get(it.orderId) ?? [];
    list.push(it);
    byOrder.set(it.orderId, list);
  }
  return rows.map((r) => ({
    id: r.id,
    no: r.no,
    type: r.type,
    tableCode: r.tableCode,
    customerName: r.customerName,
    phone: r.phone,
    address: r.address,
    note: r.note,
    status: r.status,
    paymentMethod: r.paymentMethod,
    paymentStatus: r.paymentStatus,
    total: r.total,
    cancelReason: r.cancelReason,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    items: (byOrder.get(r.id) ?? []).map((i) => ({
      id: i.id,
      name: i.name,
      price: i.price,
      quantity: i.quantity,
      options: i.options,
      note: i.note,
    })),
  }));
}

/** 取消订单时归还库存（仅归还有限库存的菜品） */
export async function restoreStock(tx: Tx, orderId: string) {
  const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  for (const it of items) {
    if (it.dishId == null) continue;
    await tx
      .update(dishes)
      .set({ stock: sql`${dishes.stock} + ${it.quantity}` })
      .where(sql`${dishes.id} = ${it.dishId} and ${dishes.stock} is not null`);
  }
}

export type PaymentProvider = "cashier" | "mock" | "qrcode" | "gateway";

/**
 * 记录一笔成功收款，并把订单标记为已支付。
 * 幂等：订单已支付时直接返回 false，不重复写流水。
 * method 缺省时沿用订单自身的支付渠道（收银台确认、完成订单自动收款都走这条）。
 */
export async function recordPayment(
  tx: Tx,
  orderId: string,
  method?: string,
  provider: PaymentProvider = "mock",
  transactionId?: string,
): Promise<boolean> {
  const [row] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
  if (!row) throw new OrderError("订单不存在", 404);
  if (row.paymentStatus === "paid") return false;
  if (row.paymentStatus === "refunded") throw new OrderError("订单已退款", 409);
  if (row.status === "cancelled") throw new OrderError("订单已取消，无法收款", 409);
  await tx.insert(payments).values({
    orderId,
    method: method ?? row.paymentMethod,
    amount: row.total,
    kind: "payment",
    status: "succeeded",
    provider,
    transactionId: transactionId ?? mockTransactionId(provider),
  });
  await tx.update(orders).set({ paymentStatus: "paid", updatedAt: new Date() }).where(eq(orders.id, orderId));
  return true;
}

/**
 * 退款：把已收款的订单标记为已退款，并写一条负数方向的退款流水。
 * 已退款时幂等返回 false。退款金额取该订单所有成功收款之和。
 */
export async function recordRefund(tx: Tx, orderId: string, remark = ""): Promise<boolean> {
  const [row] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
  if (!row) throw new OrderError("订单不存在", 404);
  if (row.paymentStatus === "refunded") return false;
  if (row.paymentStatus !== "paid") throw new OrderError("订单未收款，无需退款", 409);

  const [sum] = await tx
    .select({ total: sql<number>`coalesce(sum(${payments.amount}), 0)::int` })
    .from(payments)
    .where(and(eq(payments.orderId, orderId), eq(payments.kind, "payment")));
  const amount = sum?.total ?? 0;

  await tx.insert(payments).values({
    orderId,
    method: row.paymentMethod,
    amount,
    kind: "refund",
    status: "refunded",
    provider: "cashier",
    transactionId: mockTransactionId("refund"),
    remark: remark.trim().slice(0, 100),
  });
  await tx.update(orders).set({ paymentStatus: "refunded", updatedAt: new Date() }).where(eq(orders.id, orderId));
  return true;
}

/** 按支付渠道统计近 7 日实收（收款减退款），用于报表 */
export async function revenueByChannel(db: Db): Promise<{ method: string; amount: number; count: number }[]> {
  const rows = await db
    .select({
      method: payments.method,
      amount: sql<number>`coalesce(sum(case when ${payments.kind} = 'refund' then -${payments.amount} else ${payments.amount} end), 0)::int`,
      count: sql<number>`count(*)::int`,
    })
    .from(payments)
    .where(sql`${payments.createdAt} >= current_date - 6`)
    .groupBy(payments.method);
  return rows;
}

/** 报表 / 对账：某订单的有效实收金额（收款减退款） */
export async function paidAmountOf(db: Db, orderId: string): Promise<number> {
  const [row] = await db
    .select({
      total: sql<number>`coalesce(sum(case when ${payments.kind} = 'refund' then -${payments.amount} else ${payments.amount} end), 0)::int`,
    })
    .from(payments)
    .where(eq(payments.orderId, orderId));
  return row?.total ?? 0;
}