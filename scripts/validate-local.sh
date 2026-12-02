#!/usr/bin/env bash
set -uo pipefail
cd "$(dirname "$0")/.."
LOG="validate.log"
: > "$LOG"
exec > >(tee -a "$LOG") 2>&1

step() { echo; echo "=== $1"; }
fail() { echo "FALHOU: $1"; echo "=== FIM (com falha)"; exit 1; }

step "Ambiente"
node -v || fail "Node não encontrado"
docker info >/dev/null 2>&1 || fail "Docker não está rodando (abra o Docker Desktop)"
[ -f .env ] || cp .env.example .env

step "Banco (docker compose up -d db)"
docker compose up -d db || fail "subir banco"
for i in $(seq 1 30); do
  docker compose exec -T db pg_isready -U resolveai -d resolveai >/dev/null 2>&1 && break
  sleep 1
done

step "npm ci"
npm ci --no-audit --no-fund || fail "npm ci"

step "prisma generate"
npx prisma generate || fail "prisma generate"

step "prisma migrate reset (recria banco + seed)"
npx prisma migrate reset --force || fail "migrate reset"

step "Drift entre migration e schema.prisma"
npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code
case $? in
  0) echo "OK: migration bate com o schema" ;;
  2) fail "migration diverge do schema (ver diff acima)" ;;
  *) fail "migrate diff" ;;
esac

step "Lint"
npm run lint || fail "lint"

step "Build"
npm run build || fail "build"

step "Subindo API (dist)"
lsof -ti tcp:3333 >/dev/null 2>&1 && fail "porta 3333 ocupada"
NODE_ENV=development node dist/server.js > api.log 2>&1 &
API_PID=$!
for i in $(seq 1 30); do
  curl -sf http://localhost:3333/health >/dev/null && break
  sleep 1
done
curl -sf http://localhost:3333/health || { kill $API_PID; tail -30 api.log; fail "API não respondeu"; }

step "Smoke test"
npm run smoke
SMOKE=$?
kill $API_PID 2>/dev/null
[ $SMOKE -eq 0 ] || { echo "--- api.log"; tail -40 api.log; fail "smoke test"; }

step "API em container (docker compose up api)"
docker compose up -d --build api || fail "docker compose up api"
HEALTHY=false
for i in $(seq 1 40); do
  curl -sf http://localhost:3333/health && { HEALTHY=true; break; }
  sleep 3
done
if [ "$HEALTHY" != true ]; then
  docker compose logs api | tail -40
  docker compose stop api
  fail "container da API não respondeu"
fi
echo
npm run smoke || { docker compose logs api | tail -40; docker compose stop api; fail "smoke no container"; }
docker compose stop api

echo
echo "=== FIM: tudo OK"
