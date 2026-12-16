import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

/** 基础安全响应头（CSP 由 src/middleware.ts 按请求生成 nonce） */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=15552000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  /**
   * 关闭开发环境的 Next.js 浮标（左下角那个圆形的 "N"）。
   * 它会遮挡页面内容（顾客端底部结算栏附近），也容易被当成界面元素误点。
   * 只影响 `next dev`，生产构建本来就不显示。
   */
  devIndicators: false,
  // Docker 部署产物；需要 `next start` 时保持默认也可（standalone 同样支持）
  output: "standalone",
  // 运行期上传的图片在 data/uploads，不属于构建产物；
  // 明确告诉打包器不要扫描这些动态目录（否则会 tracing 整个项目）。
  outputFileTracingExcludes: {
    "*": ["data/**", "coverage/**", ".github/**"],
  },
  /**
   * 开发模式下 Next 只允许 localhost 访问 dev 资源，用局域网 IP / 127.0.0.1 打开时
   * 页面会只剩下服务端渲染的外壳（不水合、菜单不加载）。
   * 这里放行本机回环与常见局域网网段，手机扫码预览才能正常工作。
   * 仅影响 `next dev`；`next start` / 生产部署不受此限制，也无需配置。
   */
  allowedDevOrigins: [
    "127.0.0.1",
    "localhost",
    // 本机局域网 IP（10.x / 192.168.x，以及 172.16–172.31 私有网段）
    "10.*.*.*",
    "192.168.*.*",
    "172.16.*.*",
    "172.17.*.*",
    "172.18.*.*",
    "172.19.*.*",
    "172.20.*.*",
    "172.21.*.*",
    "172.22.*.*",
    "172.23.*.*",
    "172.24.*.*",
    "172.25.*.*",
    "172.26.*.*",
    "172.27.*.*",
    "172.28.*.*",
    "172.29.*.*",
    "172.30.*.*",
    "172.31.*.*",
  ],
  // PGlite 内含 WASM 与 worker，pg 是原生依赖，都不能被打包
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  poweredByHeader: false,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;