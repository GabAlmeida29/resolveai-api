import { dashboardService } from '../../modules/dashboard/dashboard.service';
import { dashboardRepository } from '../../modules/dashboard/dashboard.repository';

vi.mock('../../modules/dashboard/dashboard.repository', () => ({
  dashboardRepository: {
    countByStatus: vi.fn(),
    countByPriority: vi.fn(),
    countByCategory: vi.fn(),
    avgResolutionHours: vi.fn(),
    avgRating: vi.fn(),
    countOpenOlderThan: vi.fn(),
    countUnassignedOpen: vi.fn(),
    weekly: vi.fn(),
  },
}));

const repo = vi.mocked(dashboardRepository);

beforeEach(() => {
  vi.clearAllMocks();
  repo.countByStatus.mockResolvedValue([
    { status: 'ABERTA', _count: { _all: 3 } },
    { status: 'EM_ATENDIMENTO', _count: { _all: 2 } },
    { status: 'RESOLVIDA', _count: { _all: 5 } },
  ] as never);
  repo.countByPriority.mockResolvedValue([{ priority: 'ALTA', _count: { _all: 10 } }] as never);
  repo.countByCategory.mockResolvedValue([{ categoryId: 'c1', name: 'Iluminação', count: 10 }]);
  repo.avgResolutionHours.mockResolvedValue(26.456);
  repo.avgRating.mockResolvedValue({ average: 4.333, count: 3 });
  repo.countOpenOlderThan.mockResolvedValue(1);
  repo.countUnassignedOpen.mockResolvedValue(2);
  repo.weekly.mockResolvedValue([
    { week: new Date('2026-11-23T00:00:00Z'), opened: 4, resolved: 2 },
  ]);
});

describe('dashboardService.summary', () => {
  it('consolida os indicadores', async () => {
    const summary = await dashboardService.summary({});
    expect(summary).toMatchObject({
      total: 10,
      open: 5,
      byStatus: { ABERTA: 3, EM_ANALISE: 0, EM_ATENDIMENTO: 2, RESOLVIDA: 5, CANCELADA: 0 },
      byPriority: { BAIXA: 0, MEDIA: 0, ALTA: 10, URGENTE: 0 },
      avgResolutionHours: 26.5,
      avgRating: 4.3,
      ratingsCount: 3,
      openOlderThan7Days: 1,
      unassignedOpen: 2,
      weekly: [{ week: '2026-11-23', opened: 4, resolved: 2 }],
    });
  });

  it('retorna null quando não há resoluções nem avaliações', async () => {
    repo.avgResolutionHours.mockResolvedValue(null);
    repo.avgRating.mockResolvedValue({ average: null, count: 0 });
    const summary = await dashboardService.summary({});
    expect(summary.avgResolutionHours).toBeNull();
    expect(summary.avgRating).toBeNull();
  });

  it('repassa o filtro de período e calcula 7 dias para o envelhecimento', async () => {
    const query = { from: new Date('2026-11-01'), to: new Date('2026-11-30') };
    const before = Date.now();
    await dashboardService.summary(query);
    expect(repo.countByStatus).toHaveBeenCalledWith(query);
    const staleDate = repo.countOpenOlderThan.mock.calls[0][0];
    expect(before - staleDate.getTime()).toBeGreaterThanOrEqual(7 * 24 * 3600 * 1000 - 1000);
    expect(repo.weekly).toHaveBeenCalledWith(8);
  });
});
