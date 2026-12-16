# syntax=docker/dockerfile:1

# ---------- 依赖安装 ----------
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# ---------- 构建 ----------
FROM node:20-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# 构建期不需要真实数据库（页面都是动态渲染）
RUN npm run build

# ---------- 迁移（保留完整依赖与 tsx，用于部署前执行 db:migrate / db:seed） ----------
FROM builder AS migrator
ENV NODE_ENV=production
CMD ["npm", "run", "db:migrate"]

# ---------- 运行 ----------
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs

# standalone 产物
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
# 迁移文件（运行时不自动迁移，见 docker-compose 的 migrate 服务）
COPY --from=builder --chown=nextjs:nodejs /app/drizzle ./drizzle

# 上传目录：预先创建并交给运行用户，避免挂载具名卷后属主为 root 导致无法写入
RUN mkdir -p /app/uploads && chown nextjs:nodejs /app/uploads

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# 启动前执行迁移：standalone 产物内不包含 tsx，生产环境请用 docker-compose 的 migrate 服务
# 或部署前在 CI 中执行 `npm run db:migrate`。
CMD ["node", "server.js"]