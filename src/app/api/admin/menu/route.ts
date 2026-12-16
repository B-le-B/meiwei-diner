import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { categories, dishes } from "@/db/schema";
import { guard } from "@/lib/auth";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await guard("admin");
  if (denied) return denied;
  const db = await getDb();
  const [cats, ds] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.sort), asc(categories.id)),
    db.select().from(dishes).orderBy(asc(dishes.sort), asc(dishes.id)),
  ]);
  return json({
    categories: cats,
    dishes: ds.map((d) => ({ ...d, createdAt: d.createdAt.toISOString() })),
  });
}