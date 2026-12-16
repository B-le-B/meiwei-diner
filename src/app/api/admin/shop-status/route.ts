import { getDb } from "@/db";
import { assertSameOrigin, guard } from "@/lib/auth";
import { errorResponse, json, readJson } from "@/lib/http";
import { shopStatus } from "@/lib/businessHours";
import { getShop, updateShop } from "@/lib/shop";

export const dynamic = "force-dynamic";

/**
 * 后台导航栏的快速营业开关。
 * 只读写「手动非营业」这一个字段，不影响营业时间配置。
 */
export async function POST(req: Request) {
  const denied = await guard("staff");
  if (denied) return denied;
  try {
    const csrf = await assertSameOrigin(req);
    if (csrf) return csrf;

    const body = await readJson<{ manuallyClosed?: unknown }>(req, 4 * 1024);
    const db = await getDb();
    const shop = await updateShop(db, { manuallyClosed: Boolean(body.manuallyClosed) });
    return json({ shop, status: shopStatus(shop) });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 当前营业状态（供后台按钮与顾客端共用判定逻辑） */
export async function GET() {
  const denied = await guard("staff");
  if (denied) return denied;
  const db = await getDb();
  const shop = await getShop(db);
  return json({ shop, status: shopStatus(shop) });
}