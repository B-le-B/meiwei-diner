"use client";

import { useId, useState } from "react";

const MAX_UPLOAD_MB = 5;

/** 图片字段：支持本地上传、粘贴外链、清空；上传后立即预览（菜品图片与店铺 logo 共用） */
export default function ImageUploadField({
  value,
  fallbackEmoji,
  previewClassName = "h-24 w-24",
  onChange,
}: {
  value: string;
  /** 没有图片时展示的占位（菜品用 emoji，店铺 logo 用文字图标） */
  fallbackEmoji?: string;
  previewClassName?: string;
  onChange: (url: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [urlDraft, setUrlDraft] = useState("");
  const inputId = useId();

  async function upload(file: File) {
    setError("");
    if (!file.type.startsWith("image/")) {
      setError("请选择图片文件");
      return;
    }
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
      setError(`图片不能超过 ${MAX_UPLOAD_MB}MB`);
      return;
    }
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/admin/uploads", { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "上传失败");
      onChange(data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "上传失败");
    } finally {
      setUploading(false);
    }
  }

  function applyUrl() {
    const url = urlDraft.trim();
    setError("");
    if (!url) return;
    if (!/^(https?:\/\/|\/)/.test(url)) {
      setError("外链需以 http(s):// 或 / 开头");
      return;
    }
    onChange(url);
    setUrlDraft("");
  }

  const thumb = `flex ${previewClassName} shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-orange-50`;

  return (
    <div className="space-y-2">
      <div className="flex items-start gap-3">
        <div className={thumb}>
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="图片预览" className="h-full w-full object-cover" />
          ) : (
            <span className="text-4xl">{fallbackEmoji || "🍽️"}</span>
          )}
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void upload(file);
          }}
          className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed px-4 py-4 text-center text-sm transition ${
            dragOver ? "border-orange-400 bg-orange-50" : "border-stone-200 bg-stone-50"
          }`}
        >
          <input
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            className="sr-only"
            disabled={uploading}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void upload(file);
              e.target.value = ""; // 允许重复选择同一文件
            }}
          />
          <label htmlFor={inputId} className={`cursor-pointer font-medium ${uploading ? "text-stone-400" : "text-orange-600"}`}>
            {uploading ? "上传中…" : value ? "更换图片" : "点击选择或拖入图片"}
          </label>
          <span className="text-xs text-stone-400">JPG / PNG / GIF / WebP，最大 {MAX_UPLOAD_MB}MB</span>
        </div>

        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="shrink-0 rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-500"
          >
            移除
          </button>
        )}
      </div>

      <div className="flex gap-2">
        <input
          value={urlDraft}
          onChange={(e) => {
            setUrlDraft(e.target.value);
            setError("");
          }}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), applyUrl())}
          placeholder="或粘贴图片外链 https://…"
          className="min-w-0 flex-1 rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-orange-400"
        />
        <button type="button" onClick={applyUrl} disabled={!urlDraft.trim()} className="rounded-lg bg-stone-100 px-3 py-2 text-sm disabled:opacity-50">
          使用外链
        </button>
      </div>
      {error && <p className="text-sm text-red-500">{error}</p>}
    </div>
  );
}
