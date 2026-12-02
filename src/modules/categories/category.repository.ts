import { prisma } from '../../shared/prisma';

export const categoryRepository = {
  findActive: () =>
    prisma.category.findMany({
      where: { active: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    }),

  findActiveById: (id: string) => prisma.category.findFirst({ where: { id, active: true } }),
};
