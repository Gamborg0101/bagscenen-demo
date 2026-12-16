#!/usr/bin/env bash
# Local test server in demo mode (DEMO_MODE=1: one-click logins, fictional data) on http://localhost:3001 (port 3000 is left for `npm run dev`).
# Needs Docker only (no Node on the host): Node runs in a container, Postgres in the compose container
# (npm run db:up). Every start drops and re-seeds its own database "bagscenen_demo" (fictional data),
# never the dev database, and builds into .next-demo so it doesn't clash with `npm run dev`.
set -euo pipefail
cd "$(dirname "$0")/.."
IMAGE=mcr.microsoft.com/playwright:v1.63.0-noble
docker rm -f bagscenen-test >/dev/null 2>&1 || true
# Reset, migrate and seed from inside the database's network, where it is "localhost" (the seed refuses anything else).
LOCAL=postgresql://bagscenen:bagscenen@localhost:5432/bagscenen_demo
docker run --rm --network container:bagscenen-db-1 \
  -v "$PWD":/app -v bagscenen_nm:/app/node_modules -w /app \
  -e DATABASE_URL=$LOCAL -e DATABASE_URL_UNPOOLED=$LOCAL \
  $IMAGE bash -c '
    node -e "const {PrismaClient}=require(\"@prisma/client\");const p=new PrismaClient({datasourceUrl:\"postgresql://bagscenen:bagscenen@localhost:5432/bagscenen\"});p.\$executeRawUnsafe(\"DROP DATABASE IF EXISTS bagscenen_demo WITH (FORCE)\").then(()=>p.\$executeRawUnsafe(\"CREATE DATABASE bagscenen_demo\")).then(()=>p.\$disconnect())"
    npx prisma migrate deploy >/dev/null
    npx tsx scripts/seed-demo.ts
  '
DB=postgresql://bagscenen:bagscenen@host.docker.internal:5433/bagscenen_demo
exec docker run -d --name bagscenen-test -p 127.0.0.1:3001:3001 \
  -v "$PWD":/app -v bagscenen_nm:/app/node_modules -w /app \
  -e DATABASE_URL=$DB -e DATABASE_URL_UNPOOLED=$DB \
  -e AUTH_SECRET=local-only-secret-not-used-anywhere-else-0000 -e APP_URL=http://localhost:3001 \
  -e DEMO_MODE=1 -e NEXT_TELEMETRY_DISABLED=1 -e NEXT_DIST_DIR=.next-demo -e WATCHPACK_POLLING=true \
  $IMAGE bash -c 'npx next dev -p 3001 -H 0.0.0.0'
