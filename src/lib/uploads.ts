import crypto from "node:crypto";
import path from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { env } from "./env";
import { HttpError } from "./http";

/**
 * 菜品图片的本地存储。
 *
 * 文件落在 UPLOAD_DIR（默认 data/uploads），通过 /uploads/<文件名> 对外提供。
 * 文件名随机生成 + 可由魔数反推扩展名，不接受客户端传来的文件名。
 *
 * 上线若改用对象存储（OSS / S3 / R2），只需替换 saveImage 与 readImage 两处实现。
 */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function uploadsDir(): string {
  const dir = process.env.UPLOAD_DIR?.trim() || "data/uploads";
  return path.isAbsolute(dir) ? dir : path.join(/*turbopackIgnore: true*/ env.root, dir);
}

type ImageKind = { mime: string; ext: string };

/** 按文件头判断真实类型，避免仅信任客户端声明的 Content-Type */
function detectImage(buf: Buffer): ImageKind | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mime: "image/png", ext: "png" };
  }
  const head6 = buf.subarray(0, 6).toString("latin1");
  if (head6 === "GIF87a" || head6 === "GIF89a") return { mime: "image/gif", ext: "gif" };
  if (buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

export type SavedImage = { url: string; filename: string; size: number; mime: string };

/** 继承 HttpError，路由层统一 errorResponse 会按 status 返回 */
export class UploadError extends HttpError {}

/** 保存一张图片，返回可直接放进 dishes.image_url 的地址 */
export async function saveImage(file: File): Promise<SavedImage> {
  if (!file || typeof file === "string") throw new UploadError("请选择图片文件");
  if (file.size === 0) throw new UploadError("图片文件为空");
  if (file.size > MAX_IMAGE_BYTES) throw new UploadError("图片不能超过 5MB", 413);

  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.byteLength > MAX_IMAGE_BYTES) throw new UploadError("图片不能超过 5MB", 413);

  const kind = detectImage(buf);
  if (!kind) throw new UploadError("仅支持 JPG / PNG / GIF / WebP 图片");

  const filename = `${crypto.randomBytes(16).toString("hex")}.${kind.ext}`;
  const dir = uploadsDir();
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(/*turbopackIgnore: true*/ dir, filename), buf);

  return { url: `/uploads/${filename}`, filename, size: buf.byteLength, mime: kind.mime };
}

const SAFE_NAME = /^[a-f0-9]{32}\.(jpg|png|gif|webp)$/;
const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
};

/** 读取已保存的图片；文件名不合法或不存在时返回 null */
export async function readImage(name: string): Promise<{ data: Buffer; mime: string } | null> {
  if (!SAFE_NAME.test(name)) return null;
  const ext = name.split(".").pop()!;
  try {
    const data = await readFile(path.join(/*turbopackIgnore: true*/ uploadsDir(), name));
    return { data, mime: MIME_BY_EXT[ext] ?? "application/octet-stream" };
  } catch {
    return null;
  }
}