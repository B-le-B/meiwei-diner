"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { OrderDTO } from "./types";

/** 新订单提示音（WebAudio，无需音频文件） */
export function beep() {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.25].forEach((delay) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.2, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.2);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.2);
    });
    setTimeout(() => ctx.close(), 800);
  } catch {}
}

export type ConnectionState = "connecting" | "live" | "polling";

/**
 * 订阅 SSE 事件流，事件到达时回调 onChange。
 * 连接失败指数退避重连（1s→30s），连续失败 maxFailures 次后返回 polling 状态，
 * 由调用方退化为轮询。
 */
export function useEventStream(
  url: string | null,
  onChange: () => void,
  { maxFailures = 3 }: { maxFailures?: number } = {},
): { state: ConnectionState } {
  const [state, setState] = useState<ConnectionState>("connecting");
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!url || typeof window === "undefined" || typeof EventSource === "undefined") {
      setState("polling");
      return;
    }
    let source: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let failures = 0;
    let closed = false;
    let degraded = false;

    const connect = () => {
      if (closed) return;
      source = new EventSource(url);
      source.onopen = () => {
        failures = 0;
        setState("live");
      };
      source.onmessage = () => onChangeRef.current();
      source.onerror = () => {
        source?.close();
        source = null;
        if (closed) return;
        failures += 1;
        if (failures >= maxFailures) {
          degraded = true;
          setState("polling");
          return;
        }
        setState("connecting");
        const delay = Math.min(30_000, 1000 * 2 ** failures);
        timer = setTimeout(connect, delay);
      };
    };

    // 浏览器标签页可见性变化时重置失败计数，避免后台挂起的连接被判死
    const onVisible = () => {
      if (document.visibilityState === "visible" && !source && !degraded) {
        failures = 0;
        connect();
      }
    };

    connect();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      source?.close();
      document.removeEventListener("visibilitychange", onVisible);
    };
    // 只依赖 url：state 变化不重建连接（内部已用闭包变量记录降级状态）
  }, [url, maxFailures]);

  return { state };
}

/** 轮询后台订单，并在出现新的待接单订单时提示（SSE 兜底 / 初始加载） */
export function useAdminOrders(scope: string, intervalMs = 30_000, sound = true) {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderDTO[] | null>(null);
  const [error, setError] = useState("");
  const knownPending = useRef<Set<string> | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/orders?scope=${scope}`, { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/admin/login");
        return;
      }
      if (!res.ok) throw new Error();
      const data = await res.json();
      const list: OrderDTO[] = Array.isArray(data) ? data : (data.orders ?? []);
      setOrders(list);
      setError("");
      const pending = new Set(list.filter((o) => o.status === "pending").map((o) => o.id));
      if (knownPending.current && sound) {
        for (const id of pending) {
          if (!knownPending.current.has(id)) {
            beep();
            break;
          }
        }
      }
      knownPending.current = pending;
    } catch {
      setError("网络异常，正在重试…");
    }
  }, [scope, router, sound]);

  const { state: connection } = useEventStream("/api/admin/orders/stream", load);

  useEffect(() => {
    knownPending.current = null;
    load();
    if (connection === "polling") {
      const t = setInterval(load, intervalMs);
      return () => clearInterval(t);
    }
    // SSE 存活时只做低频兜底刷新（降低轮询压力）
    const t = setInterval(load, Math.max(intervalMs, 60_000));
    return () => clearInterval(t);
  }, [load, intervalMs, connection]);

  const update = useCallback(
    async (id: string, patch: Record<string, unknown>): Promise<string | null> => {
      const res = await fetch(`/api/admin/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return data.error || "操作失败";
      await load();
      return null;
    },
    [load],
  );

  return { orders, error, update, reload: load, connection };
}