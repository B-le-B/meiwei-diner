import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { diningTables } from "@/db/schema";
import { assertSameOrigin, guard } from "@/lib/auth";
import { errorResponse, json, OrderError, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await guard("admin");
  if (denied) return denied;
  const db = await getDb();
  const rows = await db.select().from(diningTables).orderBy(asc(diningTables.code));
  return json(rows);
}

export async function POST(req: Request) {
  const denied = await guard("admin");
  if (denied) return denied;
  try {
    const csrf = await assertSameOrigin(req);
    if (csrf) return csrf;
    const body = await readJson<{ code?: string }>(req, 4 * 1024);
    const code = String(body.code ?? "").trim().slice(0, 20);
    if (!code || !/^[\w一-龥-]+$/.test(code)) {
      throw new OrderError("桌号只能包含字母、数字、中文、下划线或短横线");
    }
    const db = await getDb();
    const [row] = await db.insert(diningTables).values({ code }).onConflictDoNothing().returning();
    if (!row) throw new OrderError("该桌号已存在", 409);
    return json(row, 201);
  } catch (e) {
    return errorResponse(e);
  }
}