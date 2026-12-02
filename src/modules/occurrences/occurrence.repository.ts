import type { OccurrenceStatus, Prisma } from '@prisma/client';
import { prisma } from '../../shared/prisma';

const userSummary = { select: { id: true, name: true } } as const;

export const occurrenceListInclude = {
  category: { select: { id: true, name: true } },
  requester: userSummary,
  assignee: userSummary,
  attachment: { select: { id: true } },
} satisfies Prisma.OccurrenceInclude;

export const occurrenceDetailInclude = {
  ...occurrenceListInclude,
  rating: { select: { score: true, comment: true, createdAt: true } },
} satisfies Prisma.OccurrenceInclude;

export type OccurrenceListRow = Prisma.OccurrenceGetPayload<{
  include: typeof occurrenceListInclude;
}>;
export type OccurrenceDetailRow = Prisma.OccurrenceGetPayload<{
  include: typeof occurrenceDetailInclude;
}>;

export interface StatusChange {
  id: string;
  from: OccurrenceStatus;
  to: OccurrenceStatus;
  changedById: string;
  note: string | null;
  data: Prisma.OccurrenceUncheckedUpdateManyInput;
}

export const occurrenceRepository = {
  findById: (id: string) => prisma.occurrence.findUnique({ where: { id } }),

  findDetail: (id: string) =>
    prisma.occurrence.findUnique({ where: { id }, include: occurrenceDetailInclude }),

  async list(
    where: Prisma.OccurrenceWhereInput,
    orderBy: Prisma.OccurrenceOrderByWithRelationInput[],
    skip: number,
    take: number,
  ) {
    const [rows, total] = await prisma.$transaction([
      prisma.occurrence.findMany({ where, orderBy, skip, take, include: occurrenceListInclude }),
      prisma.occurrence.count({ where }),
    ]);
    return { rows, total };
  },

  create: (data: Prisma.OccurrenceUncheckedCreateInput, tx: Prisma.TransactionClient = prisma) =>
    tx.occurrence.create({ data }),

  createHistory: (
    data: Prisma.OccurrenceStatusHistoryUncheckedCreateInput,
    tx: Prisma.TransactionClient = prisma,
  ) => tx.occurrenceStatusHistory.create({ data }),

  async changeStatus(change: StatusChange, tx: Prisma.TransactionClient) {
    const { count } = await tx.occurrence.updateMany({
      where: { id: change.id, status: change.from },
      data: { ...change.data, status: change.to },
    });
    if (count === 0) return false;
    await tx.occurrenceStatusHistory.create({
      data: {
        occurrenceId: change.id,
        fromStatus: change.from,
        toStatus: change.to,
        changedById: change.changedById,
        note: change.note,
      },
    });
    return true;
  },

  update: (id: string, data: Prisma.OccurrenceUncheckedUpdateInput) =>
    prisma.occurrence.update({ where: { id }, data }),

  findHistory: (occurrenceId: string) =>
    prisma.occurrenceStatusHistory.findMany({
      where: { occurrenceId },
      orderBy: { changedAt: 'asc' },
      include: { changedBy: { select: { id: true, name: true, role: true } } },
    }),
};
