import { ImageResponse } from "next/og";
import { IconArt } from "@/lib/iconArt";

export async function GET(_req: Request, ctx: { params: Promise<{ size: string }> }) {
  const raw = Number((await ctx.params).size);
  const s = raw === 512 ? 512 : 192;
  return new ImageResponse(<IconArt size={s} />, { width: s, height: s });
}
