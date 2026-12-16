import { channelOf, sseResponse } from "@/lib/bus";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 顾客端订单实时推送（凭订单 uuid，与 GET /api/orders/[id] 的可见性一致） */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return new Response("not found", { status: 404 });
  return sseResponse([channelOf(id)], req);
}