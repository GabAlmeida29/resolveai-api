import type { OccurrenceStatus, PrismaClient } from '@prisma/client';
import { env } from '../config/env';
import { hashPassword } from './auth/password';
import { logger } from './logger';
import { prisma } from './prisma';
import { SEED_CATEGORIES, SEED_OCCURRENCES, SEED_USERS, type SeedUserKey } from './seed-data';

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000);

export async function runSeed(client: PrismaClient = prisma) {
  for (const name of SEED_CATEGORIES) {
    await client.category.upsert({ where: { name }, update: {}, create: { name } });
  }

  const passwordHash = await hashPassword(env.SEED_PASSWORD);
  const users = {} as Record<SeedUserKey, string>;
  for (const [key, user] of Object.entries(SEED_USERS) as [
    SeedUserKey,
    (typeof SEED_USERS)[SeedUserKey],
  ][]) {
    const saved = await client.user.upsert({
      where: { email: user.email },
      update: {},
      create: { ...user, passwordHash },
    });
    users[key] = saved.id;
  }

  if ((await client.occurrence.count()) > 0) {
    logger.info('Seed: ocorrências já existem, mantendo dados atuais');
    return;
  }

  const categories = Object.fromEntries(
    (await client.category.findMany()).map((category) => [category.name, category.id]),
  );

  for (const item of SEED_OCCURRENCES) {
    const finalStep = item.steps.at(-1);
    const status: OccurrenceStatus = finalStep?.to ?? 'ABERTA';
    const createdAt = hoursAgo(item.createdHoursAgo);
    const resolvedStep = item.steps.find((step) => step.to === 'RESOLVIDA');

    await client.occurrence.create({
      data: {
        title: item.title,
        description: item.description,
        locationText: item.locationText,
        priority: item.priority,
        status,
        categoryId: categories[item.category],
        requesterId: users[item.requester],
        assigneeId: item.assignee ? users[item.assignee] : null,
        solution: item.solution ?? null,
        resolvedAt: resolvedStep ? hoursAgo(resolvedStep.hoursAgo) : null,
        createdAt,
        updatedAt: finalStep ? hoursAgo(finalStep.hoursAgo) : createdAt,
        history: {
          create: [
            {
              fromStatus: null,
              toStatus: 'ABERTA',
              changedById: users[item.requester],
              changedAt: createdAt,
            },
            ...item.steps.map((step, index) => ({
              fromStatus: index === 0 ? ('ABERTA' as const) : item.steps[index - 1].to,
              toStatus: step.to,
              changedById: users[step.by],
              note: step.note ?? null,
              changedAt: hoursAgo(step.hoursAgo),
            })),
          ],
        },
        comments: {
          create: (item.comments ?? []).map((comment) => ({
            authorId: users[comment.by],
            content: comment.content,
            createdAt: hoursAgo(comment.hoursAgo),
          })),
        },
        ...(item.rating
          ? {
              rating: {
                create: { score: item.rating.score, comment: item.rating.comment ?? null },
              },
            }
          : {}),
      },
    });
  }

  logger.info(`Seed: ${SEED_OCCURRENCES.length} ocorrências criadas`);
}

export async function runSeedIfEnabled() {
  if (env.AUTO_SEED !== 'true') return;
  await runSeed();
}
