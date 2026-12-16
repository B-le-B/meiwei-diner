/**
 * 进程内事件总线，用于 SSE 推送订单变更。
 *
 * 接口刻意保持最小（publish / subscribe），多实例部署时把这一个文件
 * 换成 Redis pub/sub 实现即可，调用方无需改动。
 */
import { EventEmitter } from "node:events";

export type BusEvent =
  | { type: "order:created"; orderId: string }
  | { type: "order:updated"; orderId: string; status?: string }
  | { type: "order:paid"; orderId: string };

type Handler = (event: BusEvent) => void;

const globalForBus = globalThis as typeof globalThis & { __meiweiBus?: EventEmitter };
const emitter = (globalForBus.__meiweiBus ??= (() => {
  const e = new EventEmitter();
  e.setMaxListeners(1000);
  return e;
})());

/**
 * 频道：
 * - `orders`  后台 / 后厨订阅所有订单变更
 * - `order:<id>` 顾客端订阅单个订单
 */
export const CHANNEL_ALL = "orders";
export function channelOf(orderId: string) {
  return `order:${orderId}`;
}

export function publish(event: BusEvent): void {
  emitter.emit(CHANNEL_ALL, event);
  emitter.emit(channelOf(event.orderId), event);
}

export function subscribe(channels: string[], handler: Handler): () => void {
  for (const ch of channels) emitter.on(ch, handler);
  return () => {
    for (const ch of channels) emitter.off(ch, handler);
  };
}

/** 创建 SSE Response（带心跳，超时自动关闭） */
export function sseResponse(
  channels: string[],
  request: Request,
  options: { heartbeatMs?: number; maxMs?: number } = {},
): Response {
  const { heartbeatMs = 15_000, maxMs = 25 * 60_000 } = options;
  const encoder = new TextEncoder();
  let cleanup: (() => void) | undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          /* 已关闭 */
        }
      };

      send(`retry: 3000\n\n`);
      const unsubscribe = subscribe(channels, (event) => send(`data: ${JSON.stringify(event)}\n\n`));
      const heartbeat = setInterval(() => send(`: ping ${Date.now()}\n\n`), heartbeatMs);
      const timeout = setTimeout(() => controller.close?.(), maxMs);

      cleanup = () => {
        clearInterval(heartbeat);
        clearTimeout(timeout);
        unsubscribe();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };
      request.signal.addEventListener("abort", () => cleanup?.());
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}