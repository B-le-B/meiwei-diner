import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { diningTables } from "@/db/schema";
import { assertSameOrigin, guard } from "@/lib/auth";
import { errorResponse, json, OrderError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = await guard("admin");
  if (denied) return denied;
  try {
    const csrf = await assertSameOrigin(req);
    if (csrf) return csrf;
    const id = Number((await ctx.params).id);
    if (!Number.isInteger(id) || id <= 0) throw new OrderError("桌台不存在", 404);
    const db = await getDb();
    await db.delete(diningTables).where(eq(diningTables.id, id));
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}