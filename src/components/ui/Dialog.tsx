"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type Common = {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  busy?: boolean;
  onClose: () => void;
};

type ConfirmProps = Common & { onConfirm: () => void };
type PromptProps = Common & {
  label?: string;
  placeholder?: string;
  defaultValue?: string;
  required?: boolean;
  /** 返回错误文案表示校验失败 */
  onSubmit: (value: string) => string | null | void;
};

function Shell({
  open,
  title,
  description,
  children,
  actions,
  onClose,
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  actions: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      // 仅 Esc 关闭；点击遮罩不会关闭，避免误触丢失已填写的内容
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    ref.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl outline-none"
      >
        <h3 className="text-lg font-bold text-stone-900">{title}</h3>
        {description && <div className="mt-1 text-sm text-stone-500">{description}</div>}
        {children && <div className="mt-4">{children}</div>}
        <div className="mt-5 flex justify-end gap-2">{actions}</div>
      </div>
    </div>
  );
}

const BTN = "rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50";
const INPUT =
  "w-full rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-base outline-none focus:border-orange-400";

export function ConfirmDialog({
  open,
  title,
  description,
  confirmText = "确定",
  cancelText = "取消",
  danger,
  busy,
  onConfirm,
  onClose,
}: ConfirmProps) {
  return (
    <Shell
      open={open}
      title={title}
      description={description}
      onClose={onClose}
      actions={
        <>
          <button className={`${BTN} bg-stone-100 text-stone-600`} onClick={onClose} disabled={busy}>
            {cancelText}
          </button>
          <button
            className={`${BTN} ${danger ? "bg-red-600 text-white" : "bg-orange-600 text-white"}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "处理中…" : confirmText}
          </button>
        </>
      }
    />
  );
}

export function PromptDialog({
  open,
  title,
  description,
  label,
  placeholder,
  defaultValue = "",
  confirmText = "确定",
  cancelText = "取消",
  danger,
  busy,
  required = true,
  onSubmit,
  onClose,
}: PromptProps) {
  const [value, setValue] = useState(defaultValue);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setValue(defaultValue);
      setError("");
    }
  }, [open, defaultValue]);

  function submit() {
    if (required && !value.trim()) {
      setError("请填写内容");
      return;
    }
    const err = onSubmit(value.trim());
    if (err) setError(err);
  }

  return (
    <Shell
      open={open}
      title={title}
      description={description}
      onClose={onClose}
      actions={
        <>
          <button className={`${BTN} bg-stone-100 text-stone-600`} onClick={onClose} disabled={busy}>
            {cancelText}
          </button>
          <button
            className={`${BTN} ${danger ? "bg-red-600 text-white" : "bg-orange-600 text-white"}`}
            onClick={submit}
            disabled={busy}
          >
            {busy ? "处理中…" : confirmText}
          </button>
        </>
      }
    >
      <label className="block">
        {label && <span className="mb-1 block text-sm text-stone-500">{label}</span>}
        <input
          autoFocus
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError("");
          }}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder={placeholder}
          className={INPUT}
        />
      </label>
      {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
    </Shell>
  );
}