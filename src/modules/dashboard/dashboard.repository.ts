import { Prisma } from '@prisma/client';
import { prisma } from '../../shared/prisma';
import type { DashboardQuery } from './dashboard.schema';

function createdAtFilter({ from, to }: DashboardQuery): Prisma.OccurrenceWhereInput {
  if (!from && !to) return {};
  return { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } };
}

function createdAtSql({ from, to }: DashboardQuery, column = Prisma.sql`created_at`) {
  const parts = [Prisma.sql`TRUE`];
  if (from) parts.push(Prisma.sql`${column} >= ${from}`);
  if (to) parts.push(Prisma.sql`${column} <= ${to}`);
  return Prisma.join(parts, ' AND ');
}

export const dashboardRepository = {
  countByStatus: (query: DashboardQuery) =>
    prisma.occurrence.groupBy({
      by: ['status'],
      where: createdAtFilter(query),
      _count: { _all: true },
    }),

  countByPriority: (query: DashboardQuery) =>
    prisma.occurrence.groupBy({
      by: ['priority'],
      where: createdAtFilter(query),
      _count: { _all: true },
    }),

  countByCategory: (query: DashboardQuery) =>
    prisma.$queryRaw<{ categoryId: string; name: string; count: number }[]>`
      SELECT c.id AS "categoryId", c.name, COUNT(o.id)::int AS count
      FROM categories c
      LEFT JOIN occurrences o ON o.category_id = c.id AND ${createdAtSql(query, Prisma.sql`o.created_at`)}
      WHERE c.active = TRUE
      GROUP BY c.id, c.name
      ORDER BY count DESC, c.name ASC
    `,

  async avgResolutionHours(query: DashboardQuery) {
    const [row] = await prisma.$queryRaw<{ hours: number | null }[]>`
      SELECT (AVG(EXTRACT(EPOCH FROM (resolved_at - created_at))) / 3600)::float AS hours
      FROM occurrences
      WHERE status = 'RESOLVIDA' AND resolved_at IS NOT NULL AND ${createdAtSql(query)}
    `;
    return row?.hours ?? null;
  },

  async avgRating(query: DashboardQuery) {
    const result = await prisma.rating.aggregate({
      _avg: { score: true },
      _count: { _all: true },
      where: { occurrence: createdAtFilter(query) },
    });
    return { average: result._avg.score, count: result._count._all };
  },

  countOpenOlderThan: (date: Date) =>
    prisma.occurrence.count({
      where: {
        status: { in: ['ABERTA', 'EM_ANALISE', 'EM_ATENDIMENTO'] },
        createdAt: { lt: date },
      },
    }),

  countUnassignedOpen: () =>
    prisma.occurrence.count({
      where: { status: { in: ['ABERTA', 'EM_ANALISE', 'EM_ATENDIMENTO'] }, assigneeId: null },
    }),

  weekly: (weeks: number) =>
    prisma.$queryRaw<{ week: Date; opened: number; resolved: number }[]>`
      WITH weeks AS (
        SELECT generate_series(
          date_trunc('week', now() AT TIME ZONE 'UTC') - (${weeks - 1}::int * interval '1 week'),
          date_trunc('week', now() AT TIME ZONE 'UTC'),
          interval '1 week'
        ) AS week
      )
      SELECT
        w.week,
        (SELECT COUNT(*)::int FROM occurrences o WHERE date_trunc('week', o.created_at) = w.week) AS opened,
        (SELECT COUNT(*)::int FROM occurrences o WHERE date_trunc('week', o.resolved_at) = w.week) AS resolved
      FROM weeks w
      ORDER BY w.week
    `,
};
