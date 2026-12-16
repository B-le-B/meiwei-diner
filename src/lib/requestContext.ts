import { AsyncLocalStorage } from "node:async_hooks";

/**
 * 请求上下文。
 *
 * 正常运行时（Next.js 服务端）这是空的，`clientIp()` 走 `headers()`。
 * 测试中直接调用路由处理函数时没有 Next 的请求作用域，可以在上下文里
 * 注入 IP / Origin，模拟真实请求。
 */
import type { SessionUser } from "./auth";

type RequestMeta = {
  ip: string;
  /** 测试中模拟的登录员工 */
  user?: SessionUser | null;
};

const storage = new AsyncLocalStorage<RequestMeta>();

export function runWithRequestMeta<T>(meta: RequestMeta, fn: () => Promise<T>): Promise<T> {
  return storage.run(meta, fn);
}

export function currentRequestMeta(): RequestMeta | undefined {
  return storage.getStore();
}