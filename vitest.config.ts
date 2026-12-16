import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // PGlite 初始化较慢，单个集成测试文件放宽超时
    testTimeout: 120_000,
    hookTimeout: 120_000,
    // 每个文件独立的 PGlite 目录，避免并发写同一个库
    fileParallelism: true,
    pool: "forks",
    // PGlite 是 WASM 版 Postgres，每个实例初始化都要吃一大块内存。
    // 并发太多会抛 RuntimeError: unreachable / Aborted（WASM 内存不足），
    // 因此限制同时运行的测试文件数；单文件仍然全速。
    maxWorkers: 2,
    minWorkers: 1,
    env: {
      NODE_ENV: "test",
      DATABASE_URL: "",
      DEMO_SEED: "0",
      SESSION_SECRET: "test-secret-test-secret-test-secret-1234",
    },
  },
});
