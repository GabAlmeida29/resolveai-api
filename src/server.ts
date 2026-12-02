import { app } from './app';
import { env } from './config/env';
import { logger } from './shared/logger';
import { prisma } from './shared/prisma';
import { runSeedIfEnabled } from './shared/seed';

async function bootstrap() {
  await runSeedIfEnabled();

  const server = app.listen(env.PORT, '0.0.0.0', () => {
    logger.info(`API rodando em http://localhost:${env.PORT}`);
    logger.info(`Swagger em http://localhost:${env.PORT}/docs`);
  });

  const shutdown = (signal: string) => {
    logger.info(`${signal} recebido, encerrando...`);
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  logger.fatal({ err }, 'Falha ao iniciar a API');
  process.exit(1);
});
