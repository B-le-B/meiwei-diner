import { pingDb } from "@/db";
import { json } from "@/lib/http";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  const ok = await pingDb();
  return json(
    {
      ok,
      driver: env.databaseUrl ? "postgres" : "pglite",
      time: new Date().toISOString(),
    },
    ok ? 200 : 503,
  );
}