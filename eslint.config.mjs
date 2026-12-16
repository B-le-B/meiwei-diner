import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  ...nextCoreWebVitals,
  {
    rules: {
      // 本项目的数据获取模式是「effect 内调用 load()」，load 会 setState。
      // React 官方建议改用数据请求库，但对这个规模的内部系统引入数据层收益不大，
      // 这里明确接受该模式（首次加载 + 轮询刷新）。
      "react-hooks/set-state-in-effect": "off",
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "coverage/**", "drizzle/**"]),
]);