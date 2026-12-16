import { NextResponse, type NextRequest } from "next/server";

/**
 * 基于 nonce 的 CSP：每次导航生成随机 nonce，
 * Next 会自动把它加到内联脚本上，因此脚本来源无需 'unsafe-inline'。
 * （开发环境仍需 'unsafe-eval'，Turbopack / React Refresh 依赖它。）
 */
export function middleware(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV !== "production";

  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    // 样式由 Tailwind 以内联 <style> / style 属性注入
    "style-src 'self' 'unsafe-inline'",
    // 上传图片走同源 /uploads，外链图片允许任意 https 与 blob 预览
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  // 跳过静态资源、图片优化接口与 Service Worker
  matcher: [
    {
      source:
        "/((?!_next/static|_next/image|favicon.ico|sw.js|pwa-icon|icon|apple-icon|manifest.webmanifest|uploads).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};