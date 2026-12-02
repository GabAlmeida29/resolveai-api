import type { OccurrenceStatus, Priority } from '@prisma/client';
import { dashboardRepository } from './dashboard.repository';
import type { DashboardQuery } from './dashboard.schema';

const STATUSES: OccurrenceStatus[] = [
  'ABERTA',
  'EM_ANALISE',
  'EM_ATENDIMENTO',
  'RESOLVIDA',
  'CANCELADA',
];
const PRIORITIES: Priority[] = ['BAIXA', 'MEDIA', 'ALTA', 'URGENTE'];
const STALE_DAYS = 7;
const WEEKS = 8;

const round = (value: number | null) => (value === null ? null : Math.round(value * 10) / 10);

function fill<K extends string>(keys: K[], rows: { key: K; count: number }[]) {
  const result = Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;
  rows.forEach(({ key, count }) => (result[key] = count));
  return result;
}

export const dashboardService = {
  async summary(query: DashboardQuery) {
    const staleDate = new Date(Date.now() - STALE_DAYS * 24 * 60 * 60 * 1000);

    const [
      byStatusRows,
      byPriorityRows,
      byCategory,
      avgResolution,
      rating,
      stale,
      unassigned,
      weekly,
    ] = await Promise.all([
      dashboardRepository.countByStatus(query),
      dashboardRepository.countByPriority(query),
      dashboardRepository.countByCategory(query),
      dashboardRepository.avgResolutionHours(query),
      dashboardRepository.avgRating(query),
      dashboardRepository.countOpenOlderThan(staleDate),
      dashboardRepository.countUnassignedOpen(),
      dashboardRepository.weekly(WEEKS),
    ]);

    const byStatus = fill(
      STATUSES,
      byStatusRows.map((row) => ({ key: row.status, count: row._count._all })),
    );
    const byPriority = fill(
      PRIORITIES,
      byPriorityRows.map((row) => ({ key: row.priority, count: row._count._all })),
    );

    return {
      total: Object.values(byStatus).reduce((sum, count) => sum + count, 0),
      open: byStatus.ABERTA + byStatus.EM_ANALISE + byStatus.EM_ATENDIMENTO,
      byStatus,
      byPriority,
      byCategory,
      avgResolutionHours: round(avgResolution),
      avgRating: round(rating.average),
      ratingsCount: rating.count,
      openOlderThan7Days: stale,
      unassignedOpen: unassigned,
      weekly: weekly.map((row) => ({
        week: row.week.toISOString().slice(0, 10),
        opened: row.opened,
        resolved: row.resolved,
      })),
    };
  },
};
