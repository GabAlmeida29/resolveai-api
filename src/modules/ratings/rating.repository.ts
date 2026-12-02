import { prisma } from '../../shared/prisma';

export const ratingRepository = {
  findByOccurrence: (occurrenceId: string) => prisma.rating.findUnique({ where: { occurrenceId } }),

  create: (data: { occurrenceId: string; score: number; comment: string | null }) =>
    prisma.rating.create({ data }),
};
