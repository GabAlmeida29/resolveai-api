# resolveai-api

[![CI/CD](https://github.com/GabAlmeida29/resolveai-api/actions/workflows/ci.yml/badge.svg)](https://github.com/GabAlmeida29/resolveai-api/actions/workflows/ci.yml)

API REST do **Resolve Aí**, a plataforma de gestão de ocorrências do Hackathon da Fase 5 (FIAP Full Stack Development).

Stack: Node 20 · TypeScript · Express 4 · Prisma 5 · PostgreSQL 16 · Zod · JWT · Pino · Swagger · Vitest

Arquitetura, requisitos e decisões estão em [`../resolveai-docs`](../resolveai-docs).

## Rodando localmente

Pré-requisitos: Node 20+ e Docker.

```bash
cp .env.example .env
docker compose up -d db
npm install
npx prisma migrate deploy
npm run db:seed
npm run dev
```

- API: http://localhost:3333
- Swagger: http://localhost:3333/docs
- Health: http://localhost:3333/health

### Tudo em Docker (banco + API)

```bash
docker compose up -d --build
```

O container aplica as migrations e roda o seed (`AUTO_SEED=true`) ao subir.

## Credenciais de demonstração

| Perfil | E-mail | Senha |
|---|---|---|
| Gestor | gestor@resolveai.com | 123456 |
| Gestor | gestora@resolveai.com | 123456 |
| Solicitante | joao@resolveai.com | 123456 |
| Solicitante | ana@resolveai.com | 123456 |

## Scripts

| Script | O que faz |
|---|---|
| `npm run dev` | API com hot reload (tsx) |
| `npm run build` / `npm start` | Compila e roda o `dist/` |
| `npm run lint` / `npm run format` | ESLint e Prettier |
| `npm test` / `npm run test:cov` | Todos os testes / com cobertura (mínimo de 80%) |
| `npm run test:unit` | Só unitários (sem banco) |
| `npm run test:integration` | Só integração (Postgres `resolveai_test`) |
| `npm run typecheck` | Tipos do código e dos testes |
| `npm run smoke` | Smoke test ponta a ponta contra a API rodando |
| `npm run db:seed` | Popula categorias, usuários e ocorrências de exemplo |
| `npm run db:reset` | Recria o banco e roda o seed |
| `npm run prisma:studio` | Interface visual do banco |

## Variáveis de ambiente

| Variável | Padrão | Descrição |
|---|---|---|
| `DATABASE_URL` | — | Conexão PostgreSQL (local: porta **5434**) |
| `PORT` | 3333 | Porta HTTP |
| `NODE_ENV` | development | development, test ou production |
| `AUTO_SEED` | false | Roda o seed ao iniciar |
| `CORS_ORIGIN` | http://localhost:5173 | Origens permitidas, separadas por vírgula |
| `JWT_SECRET` | segredo de dev | **Obrigatório em produção** (mínimo de 16 caracteres) |
| `JWT_EXPIRES_IN` | 8h | Expiração do token |
| `MAX_IMAGE_SIZE_MB` | 5 | Tamanho máximo da imagem |
| `SEED_PASSWORD` | 123456 | Senha dos usuários do seed |

## Estrutura

```
src/
├── app.ts / server.ts
├── config/env.ts
├── docs/swagger.ts
├── shared/        auth, errors, http (paginação, upload, params), storage, logger, prisma, seed
└── modules/
    ├── auth/         register, login, me
    ├── users/        gestores, troca de papel
    ├── categories/
    ├── occurrences/  CRUD, filtros, imagem, policy de status, histórico
    ├── comments/
    ├── ratings/
    └── dashboard/
```

A regra central fica em `modules/occurrences/occurrence-status.policy.ts`. O status e o histórico são gravados na mesma transação, com controle de concorrência otimista (`409` se outro usuário alterou antes).

## Testes

- **Unitários** (`src/tests/unit`): policy de status, services com repositórios mockados, schemas, mapper, middlewares e tratamento de erros.
- **Integração** (`src/tests/integration`): Supertest contra a API com PostgreSQL real (`resolveai_test`, recriado a cada execução).

```bash
./scripts/test-local.sh   # sobe o banco, roda typecheck, lint e testes com cobertura
```

## CI/CD

O workflow `.github/workflows/ci.yml` roda em todo push e PR:

1. **test**: typecheck, lint e testes com cobertura (Postgres como service).
2. **smoke**: `docker compose up --build` e `scripts/smoke.mjs` ponta a ponta.
3. **deploy** (só na `main`): dispara o deploy do commit no Render e confere o SHA em `/health`.

O passo a passo do deploy (Neon, Render e secrets) está em `resolveai-docs/docs/09-pipeline-deploy.md`.
