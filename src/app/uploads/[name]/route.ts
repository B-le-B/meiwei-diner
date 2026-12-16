import { readImage } from "@/lib/uploads";

export const dynamic = "force-dynamic";

/** 提供上传的菜品图片（文件名随机，内容不可变，可长期缓存） */
export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  const found = await readImage(decodeURIComponent(name));
  if (!found) return new Response("Not Found", { status: 404 });

  return new Response(new Uint8Array(found.data), {
    headers: {
      "Content-Type": found.mime,
      "Content-Length": String(found.data.byteLength),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}