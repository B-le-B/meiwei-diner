/** 统一 JSON 响应：禁止缓存（订单 / 菜单都是动态数据） */
export function json(data: unknown, status = 200, init?: ResponseInit): Response {
  const headers = new Headers(init?.headers);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(data), { ...init, status, headers });
}

export class HttpError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** 业务错误的别名，保持旧代码的可读性 */
export { HttpError as OrderError };

/** 读取 JSON 请求体并限制大小（单位字节） */
export async function readJson<T = Record<string, unknown>>(req: Request, maxBytes = 64 * 1024): Promise<T> {
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > maxBytes) throw new HttpError("请求内容过大", 413);
  const text = await req.text();
  if (Buffer.byteLength(text) > maxBytes) throw new HttpError("请求内容过大", 413);
  if (!text) return {} as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new HttpError("请求格式错误");
  }
}

/** 把未知异常转成响应 */
export function errorResponse(e: unknown): Response {
  if (e instanceof HttpError) return json({ error: e.message }, e.status);
  console.error(e);
  return json({ error: "服务器错误，请稍后再试" }, 500);
}