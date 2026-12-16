"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Dish = { name: string; emoji: string; imageUrl: string; description?: string };

const MIN_SCALE = 1;
const MAX_SCALE = 5;
const DOUBLE_TAP_SCALE = 2.5;

/**
 * 菜品图片查看器：全屏展示 + 双指缩放 / 拖动 / 双击放大。
 *
 * 不引第三方手势库：统一处理 pointer 事件，鼠标与触摸共用同一套逻辑
 * （鼠标 = 单指拖动；触摸 = 双指捏合缩放）。
 * 遮罩点击不关闭（与项目其他对话框一致），只能点关闭按钮或按 Esc。
 */
export default function ImageViewer({
  dish,
  onClose,
  onOpenDetail,
}: {
  dish: Dish;
  onClose: () => void;
  /** 从大图直接进入菜品详情（无此回调时不显示按钮） */
  onOpenDetail?: () => void;
}) {
  const [scale, setScaleState] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLDivElement>(null);

  // 手势状态：所有活跃指针 + 上一次双指间距
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchStart = useRef<{ dist: number; scale: number } | null>(null);
  const dragStart = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  // 手势回调在同一个事件轮次里连续触发，直接读 state 会拿到旧值；用 ref 跟踪实时缩放
  const scaleRef = useRef(1);
  const setScale = useCallback((s: number) => {
    scaleRef.current = s;
    setScaleState(s);
  }, []);

  const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

  /** 缩放后限制平移范围，避免图片被拖出可视区 */
  const clampOffset = useCallback((x: number, y: number, s: number) => {
    const box = imgRef.current?.getBoundingClientRect();
    if (!box) return { x, y };
    const maxX = Math.max(0, (box.width * (s - 1)) / 2);
    const maxY = Math.max(0, (box.height * (s - 1)) / 2);
    return { x: Math.min(maxX, Math.max(-maxX, x)), y: Math.min(maxY, Math.max(-maxY, y)) };
  }, []);

  const reset = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, [setScale]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "0") reset();
    };
    document.addEventListener("keydown", onKey);
    // 打开时锁住背景滚动
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, reset]);

  function onPointerDown(e: React.PointerEvent) {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.current.size === 1) {
      dragStart.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
      setDragging(true);
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchStart.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), scale: scaleRef.current };
      setDragging(false);
    }
  }

  /** 双击 / 双击还原。单独处理，避免与 pointerup 的"缩回 1 倍就归位"互相覆盖 */
  function toggleZoom() {
    if (scaleRef.current > 1.01) {
      reset();
    } else {
      const next = DOUBLE_TAP_SCALE;
      setScale(next);
      setOffset((o) => clampOffset(o.x, o.y, next));
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.current.size >= 2 && pinchStart.current) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      let next = clampScale((pinchStart.current.scale * dist) / (pinchStart.current.dist || 1));
      // 捏合收到 1 倍以下时吸附回 1，避免"看起来还原了但状态还停在 1.2 倍"
      if (next < 1.05) next = MIN_SCALE;
      setScale(next);
      setOffset((o) => clampOffset(o.x, o.y, next));
      return;
    }

    if (pointers.current.size === 1 && dragStart.current && scaleRef.current > 1) {
      const dx = e.clientX - dragStart.current.x;
      const dy = e.clientY - dragStart.current.y;
      setOffset(clampOffset(dragStart.current.ox + dx, dragStart.current.oy + dy, scaleRef.current));
    }
  }

  function onPointerUp(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinchStart.current = null;
    if (pointers.current.size === 0) {
      dragStart.current = null;
      setDragging(false);
      // 完全缩小回 1 倍时归位（双击放大由 dblclick 处理，不在此处判定）
      if (scaleRef.current <= 1.01) {
        setScale(1);
        setOffset({ x: 0, y: 0 });
      }
    }
  }

  /** 桌面端滚轮缩放 */
  function onWheel(e: React.WheelEvent) {
    if (!e.deltaY) return;
    const next = clampScale(scaleRef.current * (e.deltaY < 0 ? 1.12 : 1 / 1.12));
    setScale(next);
    setOffset((o) => clampOffset(o.x, o.y, next));
  }

  const zoomed = scale > 1.01;

  return (
    <div
      ref={containerRef}
      data-testid="image-viewer"
      role="dialog"
      aria-modal="true"
      aria-label={`${dish.name} 大图`}
      className="fixed inset-0 z-[90] flex flex-col bg-black select-none"
      style={{ touchAction: "none" }}
    >
      <div className="flex items-center justify-between px-4 pb-2 pt-[max(env(safe-area-inset-top),1rem)] text-white">
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold">{dish.name}</h2>
          <p className="text-xs text-white/50">
            {zoomed ? `${scale.toFixed(1)}× · 双击还原` : "双指缩放 · 双击放大"}
          </p>
        </div>
        <button
          onClick={onClose}
          aria-label="关闭"
          className="-m-2 shrink-0 p-2 text-3xl leading-none text-white/80 active:text-white"
        >
          ×
        </button>
      </div>

      <div
        className="relative flex-1 overflow-hidden"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        onDoubleClick={toggleZoom}
        style={{ cursor: zoomed ? (dragging ? "grabbing" : "grab") : "zoom-in" }}
      >
        <div ref={imgRef} className="absolute inset-0 flex items-center justify-center p-4">
          {dish.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={dish.imageUrl}
              alt={dish.name}
              draggable={false}
              className="max-h-full max-w-full rounded-2xl object-contain"
              style={{
                transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
                transition: dragging ? "none" : "transform 0.18s ease-out",
              }}
            />
          ) : (
            // 没有图片时放大展示 emoji，让"点图看大图"的行为保持一致
            <div
              className="flex h-64 w-64 items-center justify-center rounded-3xl bg-white/5 text-[10rem]"
              style={{
                transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
                transition: dragging ? "none" : "transform 0.18s ease-out",
              }}
            >
              {dish.emoji}
            </div>
          )}
        </div>

        {dish.description && !zoomed && (
          <p className="pointer-events-none absolute inset-x-0 bottom-6 px-8 text-center text-sm text-white/70">
            {dish.description}
          </p>
        )}
      </div>

      <div className="safe-bottom px-4 pb-2 pt-1">
        {onOpenDetail && (
          <button
            onClick={() => {
              onClose();
              onOpenDetail();
            }}
            className="mb-2 w-full rounded-full bg-orange-600 py-3 font-semibold text-white active:bg-orange-700"
          >
            查看详情并点餐
          </button>
        )}
        <div className="flex items-center justify-center gap-2 text-xs text-white/40">
          <span>点关闭按钮或按 Esc 退出</span>
          {zoomed && (
            <button onClick={reset} className="rounded-full bg-white/10 px-3 py-1 text-white/80 active:bg-white/20">
              还原
            </button>
          )}
        </div>
      </div>
    </div>
  );
}