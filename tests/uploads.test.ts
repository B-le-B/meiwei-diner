import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const temp = mkdtempSync(path.join(os.tmpdir(), "meiwei-uploads-"));
const uploadDir = path.join(temp, "uploads");

let uploads: typeof import("@/lib/uploads");
let route: typeof import("@/app/api/admin/uploads/route");
let readRoute: typeof import("@/app/uploads/[name]/route");
let runWithRequestMeta: typeof import("@/lib/requestContext").runWithRequestMeta;

beforeAll(async () => {
  process.env.UPLOAD_DIR = uploadDir;
  uploads = await import("@/lib/uploads");
  route = await import("@/app/api/admin/uploads/route");
  readRoute = await import("@/app/uploads/[name]/route");
  ({ runWithRequestMeta } = await import("@/lib/requestContext"));
});

afterAll(() => {
  rmSync(temp, { recursive: true, force: true });
});

/** 合法的最小 PNG（1x1 透明像素） */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64)]);

function form(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  return fd;
}

const admin = { id: 1, username: "admin", role: "admin" as const };
const withAdmin = <T>(fn: () => Promise<T>) => runWithRequestMeta({ ip: "127.0.0.1", user: admin }, fn);

describe("图片存储", () => {
  it("保存 PNG，按魔数识别扩展名，文件名随机", async () => {
    const saved = await uploads.saveImage(new File([new Uint8Array(PNG)], "x.png", { type: "image/png" }));
    expect(saved.filename).toMatch(/^[a-f0-9]{32}\.png$/);
    expect(saved.url).toBe(`/uploads/${saved.filename}`);
    expect(existsSync(path.join(uploadDir, saved.filename))).toBe(true);

    const again = await uploads.saveImage(new File([new Uint8Array(PNG)], "x.png", { type: "image/png" }));
    expect(again.filename).not.toBe(saved.filename);
  });

  it("客户端声明 png 但内容不是图片时拒绝", async () => {
    const fake = new File([new Uint8Array(Buffer.from("<svg onload=alert(1)>"))], "evil.png", { type: "image/png" });
    await expect(uploads.saveImage(fake)).rejects.toThrow(/仅支持/);
  });

  it("超过 5MB 拒绝", async () => {
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.png", { type: "image/png" });
    await expect(uploads.saveImage(big)).rejects.toThrow(/5MB/);
  });

  it("空文件拒绝", async () => {
    await expect(uploads.saveImage(new File([], "empty.png", { type: "image/png" }))).rejects.toThrow();
  });

  it("读取时只接受生成的文件名格式（防目录穿越）", async () => {
    const saved = await uploads.saveImage(new File([new Uint8Array(JPEG)], "a.jpg", { type: "image/jpeg" }));
    expect((await uploads.readImage(saved.filename))?.mime).toBe("image/jpeg");
    expect(await uploads.readImage("../../package.json")).toBeNull();
    expect(await uploads.readImage("a".repeat(32) + ".exe")).toBeNull();
    expect(await uploads.readImage("f".repeat(32) + ".png")).toBeNull();
  });
});

describe("上传接口", () => {
  it("管理员上传返回 201 与可访问地址", async () => {
    const res = await withAdmin(() =>
      route.POST(
        new Request("http://localhost/api/admin/uploads", {
          method: "POST",
          body: form(new File([new Uint8Array(PNG)], "dish.png", { type: "image/png" })),
        }),
      ),
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.url).toMatch(/^\/uploads\/[a-f0-9]{32}\.png$/);

    // 图片路由能取回同样的内容
    const name = body.filename as string;
    const img = await readRoute.GET(new Request(`http://localhost/uploads/${name}`), {
      params: Promise.resolve({ name }),
    });
    expect(img.status).toBe(200);
    expect(img.headers.get("content-type")).toBe("image/png");
    expect(img.headers.get("x-content-type-options")).toBe("nosniff");
    const buf = Buffer.from(await img.arrayBuffer());
    expect(buf.equals(PNG)).toBe(true);
  });

  it("员工（非管理员）返回 403", async () => {
    const res = await runWithRequestMeta({ ip: "127.0.0.1", user: { id: 2, username: "staff", role: "staff" } }, () =>
      route.POST(
        new Request("http://localhost/api/admin/uploads", {
          method: "POST",
          body: form(new File([new Uint8Array(PNG)], "a.png", { type: "image/png" })),
        }),
      ),
    );
    expect(res.status).toBe(403);
  });

  it("未登录返回 401", async () => {
    const res = await runWithRequestMeta({ ip: "127.0.0.1", user: null }, () =>
      route.POST(
        new Request("http://localhost/api/admin/uploads", {
          method: "POST",
          body: form(new File([new Uint8Array(PNG)], "a.png", { type: "image/png" })),
        }),
      ),
    );
    expect(res.status).toBe(401);
  });

  it("非 multipart 请求返回 400", async () => {
    const res = await withAdmin(() =>
      route.POST(
        new Request("http://localhost/api/admin/uploads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        }),
      ),
    );
    expect(res.status).toBe(400);
  });

  it("缺少文件字段返回 400", async () => {
    const res = await withAdmin(() =>
      route.POST(new Request("http://localhost/api/admin/uploads", { method: "POST", body: new FormData() })),
    );
    expect(res.status).toBe(400);
  });

  it("图片路由对非法文件名返回 404", async () => {
    const img = await readRoute.GET(new Request("http://localhost/uploads/../package.json"), {
      params: Promise.resolve({ name: "../package.json" }),
    });
    expect(img.status).toBe(404);
  });
});