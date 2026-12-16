import { guard } from "@/lib/auth";
import { CHANNEL_ALL, sseResponse } from "@/lib/bus";

export const dynamic = "force-dynamic";

/** 后台 / 后厨订单实时推送 */
export async function GET(req: Request) {
  const denied = await guard("staff");
  if (denied) return denied;
  return sseResponse([CHANNEL_ALL], req);
}