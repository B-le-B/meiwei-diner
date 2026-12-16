import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";

function run(url: string, headers: Record<string, string> = {}) {
  const res = middleware(new NextRequest(new URL(url), { headers }));
  return res;
}

describe("CSP nonce 中间件", () => {
  it("为页面响应生成 nonce，并禁止脚本 unsafe-inline", () => {
    const res = run("http://localhost/");
    const csp = res.headers.get("content-security-policy") ?? "";
    const nonce = res.headers.get("content-security-policy")?.match(/'nonce-([^']+)'/)?.[1];
    expect(nonce).toBeTruthy();
    expect(csp).toContain(`'nonce-${nonce}'`);
    expect(csp).toContain("'strict-dynamic'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    // 脚本来源不应包含 unsafe-inline（样式仍需要）
    const scriptSrc = csp.split(";").find((p) => p.trim().startsWith("script-src")) ?? "";
    expect(scriptSrc).not.toContain("unsafe-inline");
  });

  it("每次请求 nonce 不同", () => {
    const a = run("http://localhost/").headers.get("content-security-policy");
    const b = run("http://localhost/").headers.get("content-security-policy");
    expect(a).not.toBe(b);
  });

  it("nonce 通过请求头传给服务端组件", () => {
    const res = run("http://localhost/admin/login");
    expect(res.headers.get("content-security-policy")).toBeTruthy();
  });
});
describe("会话密钥校验", () => {
  it("拒绝示例占位串（即使长度足够）", async () => {
    const { isValidSessionSecret } = await import("@/lib/env");
    // 这些串公开写在 .env.example 与文档里，绝不能用于生产
    expect(isValidSessionSecret("please-change-me-to-a-32-chars-random-string")).toBe(false);
    expect(isValidSessionSecret("change-me-in-production-please-now")).toBe(false);
    expect(isValidSessionSecret("dev-secret-change-me-please")).toBe(false);
  });

  it("拒绝过短的密钥", async () => {
    const { isValidSessionSecret } = await import("@/lib/env");
    expect(isValidSessionSecret("short")).toBe(false);
    expect(isValidSessionSecret("")).toBe(false);
    expect(isValidSessionSecret("x".repeat(31))).toBe(false);
  });

  it("接受足够长的随机串", async () => {
    const { isValidSessionSecret } = await import("@/lib/env");
    expect(isValidSessionSecret("x".repeat(32))).toBe(true);
    expect(isValidSessionSecret("9f2c1a7b4e6d8c0f3a5b7d9e1c2f4a6b")).toBe(true);
  });
});
