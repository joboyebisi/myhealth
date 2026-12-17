# myHealth Production Container (Next.js 15 Standalone)
# Created: 2026-12-17
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json ./
COPY packages/clinical-core/package.json ./packages/clinical-core/
COPY apps/web/package.json ./apps/web/
RUN npm install

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
COPY --from=builder /app/apps/web/.next/standalone ./
COPY --from=builder /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder /app/apps/web/public ./apps/web/public

EXPOSE 3000
CMD ["node", "apps/web/server.js"]
