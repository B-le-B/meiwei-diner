import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { rawRow, rawRows } from "@/db/raw";
import { guard } from "@/lib/auth";
import { json } from "@/lib/http";
import { revenueByChannel } from "@/lib/orders";

export const dynamic = "force-dynamic";

export type ReportPayload = {
  today: { orders: number; revenue: number; avg: number };
  active: number;
  cancelledToday: number;
  payments: { count: number; amount: number; unpaidOrders: number; refunded: number };
  daily: { day: string; revenue: number; orders: number }[];
  top: { name: string; qty: number; revenue: number }[];
  byType: { type: string; orders: number; revenue: number }[];
  /** 按支付渠道拆分的近 7 日实收（收款减退款） */
  byChannel: { method: string; amount: number; count: number }[];
};

export async function GET() {
  const denied = await guard("admin");
  if (denied) return denied;
  const db = await getDb();

  const today = await rawRow<{ orders: number; revenue: number }>(db, sql`
    select count(*)::int as orders,
           coalesce(sum(total), 0)::int as revenue
    from orders
    where status <> 'cancelled' and created_at >= date_trunc('day', now())
  `);
  const pending = await rawRow<{ n: number }>(db, sql`
    select count(*)::int as n from orders where status in ('pending','preparing','ready')
  `);
  const cancelledToday = await rawRow<{ n: number }>(db, sql`
    select count(*)::int as n from orders where status = 'cancelled' and created_at >= date_trunc('day', now())
  `);
  const paymentStats = await rawRow<{ count: number; amount: number; unpaid_orders: number; refunded: number }>(db, sql`
    select (select count(*)::int from payments where kind = 'payment' and created_at >= date_trunc('day', now())) as count,
           (select coalesce(sum(case when kind = 'refund' then -amount else amount end), 0)::int
              from payments where created_at >= date_trunc('day', now())) as amount,
           (select count(*)::int from orders
              where payment_status = 'unpaid' and status in ('pending','preparing','ready')) as unpaid_orders,
           (select count(*)::int from orders where payment_status = 'refunded' and created_at >= date_trunc('day', now())) as refunded
  `);
  const daily = await rawRows<{ day: string; revenue: number; orders: number }>(db, sql`
    select to_char(d, 'MM-DD') as day,
           coalesce(sum(o.total), 0)::int as revenue,
           count(o.id)::int as orders
    from generate_series((current_date - 6)::timestamp, current_date::timestamp, interval '1 day') d
    left join orders o on o.created_at::date = d::date and o.status <> 'cancelled'
    group by d order by d
  `);
  const top = await rawRows<{ name: string; qty: number; revenue: number }>(db, sql`
    select oi.name as name,
           sum(oi.quantity)::int as qty,
           sum(oi.price * oi.quantity)::int as revenue
    from order_items oi join orders o on o.id = oi.order_id
    where o.status <> 'cancelled' and o.created_at >= current_date - 6
    group by oi.name order by qty desc limit 8
  `);
  const byType = await rawRows<{ type: string; orders: number; revenue: number }>(db, sql`
    select type, count(*)::int as orders, coalesce(sum(total), 0)::int as revenue
    from orders
    where status <> 'cancelled' and created_at >= current_date - 6
    group by type order by orders desc
  `);

  const byChannel = await revenueByChannel(db);

  const t = today ?? { orders: 0, revenue: 0 };
  const p = paymentStats ?? { count: 0, amount: 0, unpaid_orders: 0, refunded: 0 };
  const body: ReportPayload = {
    today: { orders: t.orders, revenue: t.revenue, avg: t.orders ? Math.round(t.revenue / t.orders) : 0 },
    active: pending?.n ?? 0,
    cancelledToday: cancelledToday?.n ?? 0,
    payments: { count: p.count, amount: p.amount, unpaidOrders: p.unpaid_orders, refunded: p.refunded },
    daily,
    top,
    byType,
    byChannel,
  };
  return json(body);
}