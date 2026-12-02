import { randomUUID } from 'node:crypto';
import express from 'express';
import cors from 'cors';
import 'express-async-errors';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import authRoutes from './modules/auth/auth.routes';
import userRoutes from './modules/users/user.routes';
import categoryRoutes from './modules/categories/category.routes';
import occurrenceRoutes from './modules/occurrences/occurrence.routes';
import dashboardRoutes from './modules/dashboard/dashboard.routes';
import { errorHandler } from './shared/errors/errorHandler';
import { AppError } from './shared/errors/AppError';
import { logger } from './shared/logger';
import { prisma } from './shared/prisma';
import { swaggerDoc } from './docs/swagger';
import { env } from './config/env';

export const app = express();

const allowedOrigins = env.CORS_ORIGIN.split(',').map((origin) => origin.trim());

app.disable('x-powered-by');
app.use(
  pinoHttp({
    logger,
    genReqId: (req, res) => {
      const id = (req.headers['x-request-id'] as string) || randomUUID();
      res.setHeader('X-Request-Id', id);
      return id;
    },
    autoLogging: { ignore: (req) => req.url === '/health' },
  }),
);
app.use(cors({ origin: allowedOrigins, exposedHeaders: ['X-Request-Id'] }));
app.use(express.json({ limit: '100kb' }));

app.get('/health', async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({
    status: 'ok',
    commit: process.env.RENDER_GIT_COMMIT ?? process.env.GIT_COMMIT ?? 'local',
    timestamp: new Date().toISOString(),
  });
});
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDoc));
app.get('/docs.json', (_req, res) => res.json(swaggerDoc));
app.use('/auth', authRoutes);
app.use('/users', userRoutes);
app.use('/categories', categoryRoutes);
app.use('/occurrences', occurrenceRoutes);
app.use('/dashboard', dashboardRoutes);

app.use(() => {
  throw AppError.notFound('Rota não encontrada');
});
app.use(errorHandler);
