"use client";

import { useEffect } from "react";

/** 打开页面后自动调起打印（打印预览中可取消） */
export default function PrintOnMount() {
  useEffect(() => {
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, []);
  return null;
}