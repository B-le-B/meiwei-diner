import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { orders } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { ORDER_TYPES, PAYMENT_METHODS, PAYMENT_STATUS, STATUS_LABEL, yuan } from "@/lib/constants";
import { attachItems } from "@/lib/orders";
import { getShopSafe } from "@/lib/shop";
import PrintOnMount from "./PrintOnMount";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 后厨 / 前台小票：58mm 纸宽，进入即弹打印对话框（不套后台导航） */
export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/admin/login");

  const { id } = await params;
  if (!UUID.test(id)) redirect("/admin/orders");
  const db = await getDb();
  const [row] = await db.select().from(orders).where(eq(orders.id, id));
  if (!row) redirect("/admin/orders");
  const [order] = await attachItems(db, [row]);
  const shop = await getShopSafe(db);

  return (
    <div className="mx-auto max-w-[320px] bg-white p-4 font-mono text-[13px] leading-relaxed text-black">
      <PrintOnMount />
      <div className="text-center">
        <div className="text-lg font-bold">{shop.name}</div>
        <div className="text-xs">扫码点餐 · 到店自取 · 外卖</div>
      </div>
      <div className="my-2 border-t border-dashed border-black" />
      <div className="flex justify-between">
        <span>单号</span>
        <span className="text-lg font-bold">#{order.no}</span>
      </div>
      <div className="flex justify-between">
        <span>类型</span>
        <span>
          {ORDER_TYPES[order.type]}
          {order.tableCode ? ` · ${order.tableCode} 桌` : ""}
        </span>
      </div>
      <div className="flex justify-between">
        <span>时间</span>
        <span>{new Date(order.createdAt).toLocaleString("zh-CN", { hour12: false })}</span>
      </div>
      <div className="flex justify-between">
        <span>状态</span>
        <span>{STATUS_LABEL[order.status]}</span>
      </div>
      <div className="my-2 border-t border-dashed border-black" />
      <table className="w-full">
        <tbody>
          {order.items.map((it) => (
            <tr key={it.id} className="align-top">
              <td className="pr-1">
                <div className="font-bold">
                  {it.name} ×{it.quantity}
                </div>
                {(it.options || it.note) && (
                  <div className="text-xs">
                    {it.options}
                    {it.note ? `${it.options ? "；" : ""}备注:${it.note}` : ""}
                  </div>
                )}
              </td>
              <td className="whitespace-nowrap text-right">{yuan(it.price * it.quantity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="my-2 border-t border-dashed border-black" />
      <div className="flex justify-between text-base font-bold">
        <span>合计</span>
        <span>{yuan(order.total)}</span>
      </div>
      <div className="flex justify-between">
        <span>支付</span>
        <span>
          {PAYMENT_METHODS[order.paymentMethod]} · {PAYMENT_STATUS[order.paymentStatus]}
        </span>
      </div>
      {(order.customerName || order.phone) && (
        <div className="flex justify-between">
          <span>顾客</span>
          <span>
            {order.customerName} {order.phone}
          </span>
        </div>
      )}
      {order.address && <div>地址：{order.address}</div>}
      {order.note && <div className="mt-1 font-bold">备注：{order.note}</div>}
      {order.cancelReason && <div className="mt-1">取消原因：{order.cancelReason}</div>}
      <div className="my-2 border-t border-dashed border-black" />
      <div className="text-center text-xs">谢谢光临，欢迎下次再来</div>

      <style>{`@page { size: 58mm auto; margin: 4mm; } @media print { body { background: #fff; } }`}</style>
    </div>
  );
}