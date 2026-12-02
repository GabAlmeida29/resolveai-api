import { prisma } from '../../shared/prisma';

const include = { author: { select: { id: true, name: true, role: true } } } as const;

export const commentRepository = {
  findByOccurrence: (occurrenceId: string) =>
    prisma.comment.findMany({ where: { occurrenceId }, orderBy: { createdAt: 'asc' }, include }),

  create: (data: { occurrenceId: string; authorId: string; content: string }) =>
    prisma.comment.create({ data, include }),
};
