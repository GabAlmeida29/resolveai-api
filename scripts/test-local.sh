#!/usr/bin/env bash
set -uo pipefail
cd "$(dirname "$0")/.."
LOG="test.log"
: > "$LOG"
exec > >(tee -a "$LOG") 2>&1

step() { echo; echo "=== $1"; }
fail() { echo "FALHOU: $1"; echo "=== FIM (com falha)"; exit 1; }

step "Ambiente"
docker info >/dev/null 2>&1 || fail "Docker não está rodando (abra o Docker Desktop)"
[ -f .env.test ] || fail ".env.test não encontrado"
docker compose up -d db || fail "subir banco"
for i in $(seq 1 30); do
  docker compose exec -T db pg_isready -U resolveai -d resolveai >/dev/null 2>&1 && break
  sleep 1
done

step "Dependências"
npm ci --no-audit --no-fund >/dev/null || fail "npm ci"
npx prisma generate >/dev/null || fail "prisma generate"

step "Typecheck (código + testes)"
npm run typecheck || fail "typecheck"

step "Lint"
npm run lint || fail "lint"

step "Testes unitários + integração com cobertura"
npm run test:cov || fail "testes"

step "Resumo da cobertura"
node -e "const t=require('./coverage/coverage-summary.json').total;for(const k of ['lines','statements','functions','branches'])console.log(k.padEnd(11),t[k].pct+'%')"

echo
echo "=== FIM: tudo OK"
