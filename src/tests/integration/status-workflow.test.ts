import {
  api,
  changeStatus,
  createFixtures,
  createOccurrence,
  moveTo,
  prisma,
  type Fixtures,
} from '../helpers/db';

let fx: Fixtures;
let occId: string;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

beforeEach(async () => {
  fx = await createFixtures();
  occId = (
    await createOccurrence({ token: fx.requester.token, categoryId: fx.categories.lighting.id })
  ).id;
});

afterAll(() => prisma.$disconnect());

const history = () =>
  prisma.occurrenceStatusHistory.findMany({
    where: { occurrenceId: occId },
    orderBy: { changedAt: 'asc' },
  });

describe('ciclo de vida completo', () => {
  it('ABERTA → EM_ANALISE → EM_ATENDIMENTO → RESOLVIDA com histórico completo', async () => {
    const analyzed = await changeStatus(fx.manager.token, occId, {
      status: 'EM_ANALISE',
      note: 'Verificando',
    });
    expect(analyzed.status).toBe(200);
    expect(analyzed.body.assignee).toEqual({ id: fx.manager.id, name: 'Carla Gestora' });

    await changeStatus(fx.manager2.token, occId, { status: 'EM_ATENDIMENTO' });
    const resolved = await changeStatus(fx.manager.token, occId, {
      status: 'RESOLVIDA',
      solution: 'Lâmpada LED trocada',
      note: 'Concluído',
    });
    expect(resolved.body).toMatchObject({ status: 'RESOLVIDA', solution: 'Lâmpada LED trocada' });
    expect(resolved.body.resolvedAt).toBeTruthy();
    expect(resolved.body.permissions.allowedTransitions).toEqual([]);

    const rows = await history();
    expect(rows.map((h) => [h.fromStatus, h.toStatus, h.changedById, h.note])).toEqual([
      [null, 'ABERTA', fx.requester.id, null],
      ['ABERTA', 'EM_ANALISE', fx.manager.id, 'Verificando'],
      ['EM_ANALISE', 'EM_ATENDIMENTO', fx.manager2.id, null],
      ['EM_ATENDIMENTO', 'RESOLVIDA', fx.manager.id, 'Concluído'],
    ]);
    rows.reduce((previous, current) => {
      expect(current.changedAt.getTime()).toBeGreaterThanOrEqual(previous.changedAt.getTime());
      return current;
    });
  });

  it('GET /history devolve a linha do tempo com o usuário de cada mudança', async () => {
    await moveTo(fx.manager.token, occId, ['EM_ANALISE']);
    const res = await api().get(`/occurrences/${occId}/history`).set(auth(fx.requester.token));
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[1]).toMatchObject({
      fromStatus: 'ABERTA',
      toStatus: 'EM_ANALISE',
      changedBy: { id: fx.manager.id, name: 'Carla Gestora', role: 'GESTOR' },
    });
    expect(res.body[1].changedBy).not.toHaveProperty('passwordHash');
  });

  it('GET /history de outro solicitante → 404', async () => {
    expect(
      (await api().get(`/occurrences/${occId}/history`).set(auth(fx.other.token))).status,
    ).toBe(404);
  });

  it('não sobrescreve responsável já atribuído ao analisar', async () => {
    await api()
      .patch(`/occurrences/${occId}/assignee`)
      .set(auth(fx.manager.token))
      .send({ assigneeId: fx.manager2.id });
    const res = await changeStatus(fx.manager.token, occId, { status: 'EM_ANALISE' });
    expect(res.body.assignee.id).toBe(fx.manager2.id);
  });
});

describe('regras de transição', () => {
  it.each([
    [[], 'RESOLVIDA'],
    [[], 'EM_ATENDIMENTO'],
    [['EM_ANALISE'], 'ABERTA'],
    [['EM_ANALISE', 'EM_ATENDIMENTO'], 'EM_ANALISE'],
    [['EM_ANALISE', 'EM_ATENDIMENTO', 'RESOLVIDA'], 'CANCELADA'],
    [['CANCELADA'], 'EM_ANALISE'],
  ])('após %j, ir para %s → 422 sem gravar histórico', async (path, target) => {
    await moveTo(fx.manager.token, occId, path);
    const before = (await history()).length;
    const res = await changeStatus(fx.manager.token, occId, {
      status: target,
      note: 'x',
      solution: 'x',
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_TRANSITION');
    expect(await history()).toHaveLength(before);
  });

  it('resolver sem solução → 400', async () => {
    await moveTo(fx.manager.token, occId, ['EM_ANALISE', 'EM_ATENDIMENTO']);
    const res = await changeStatus(fx.manager.token, occId, { status: 'RESOLVIDA' });
    expect(res.status).toBe(400);
    expect((await prisma.occurrence.findUniqueOrThrow({ where: { id: occId } })).status).toBe(
      'EM_ATENDIMENTO',
    );
  });

  it('cancelar sem observação → 400', async () => {
    const res = await changeStatus(fx.manager.token, occId, { status: 'CANCELADA' });
    expect(res.status).toBe(400);
  });
});

describe('cancelamento pelo solicitante', () => {
  it('dono cancela enquanto ABERTA', async () => {
    const res = await changeStatus(fx.requester.token, occId, {
      status: 'CANCELADA',
      note: 'Abri por engano',
    });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CANCELADA');
    const last = (await history()).at(-1);
    expect(last).toMatchObject({
      toStatus: 'CANCELADA',
      changedById: fx.requester.id,
      note: 'Abri por engano',
    });
  });

  it('dono não cancela depois da análise → 403', async () => {
    await moveTo(fx.manager.token, occId, ['EM_ANALISE']);
    const res = await changeStatus(fx.requester.token, occId, {
      status: 'CANCELADA',
      note: 'Desisti',
    });
    expect(res.status).toBe(403);
  });

  it('dono não avança status → 403', async () => {
    expect((await changeStatus(fx.requester.token, occId, { status: 'EM_ANALISE' })).status).toBe(
      403,
    );
  });

  it('outro solicitante → 404', async () => {
    expect(
      (await changeStatus(fx.other.token, occId, { status: 'CANCELADA', note: 'x' })).status,
    ).toBe(404);
  });
});

describe('concorrência', () => {
  it('duas mudanças simultâneas: só uma vence e o histórico não duplica', async () => {
    const results = await Promise.all([
      changeStatus(fx.manager.token, occId, { status: 'EM_ANALISE' }),
      changeStatus(fx.manager2.token, occId, { status: 'EM_ANALISE' }),
      changeStatus(fx.manager.token, occId, { status: 'CANCELADA', note: 'Duplicada' }),
    ]);
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    expect(statuses.every((s) => [200, 409, 422].includes(s))).toBe(true);
    expect(await history()).toHaveLength(2);
  });
});

describe('prioridade e responsável', () => {
  it('gestor altera prioridade', async () => {
    const res = await api()
      .patch(`/occurrences/${occId}/priority`)
      .set(auth(fx.manager.token))
      .send({ priority: 'ALTA' });
    expect(res.status).toBe(200);
    expect(res.body.priority).toBe('ALTA');
  });

  it('solicitante não altera prioridade nem responsável → 403', async () => {
    const priority = await api()
      .patch(`/occurrences/${occId}/priority`)
      .set(auth(fx.requester.token))
      .send({ priority: 'ALTA' });
    const assignee = await api()
      .patch(`/occurrences/${occId}/assignee`)
      .set(auth(fx.requester.token))
      .send({ assigneeId: fx.manager.id });
    expect([priority.status, assignee.status]).toEqual([403, 403]);
  });

  it('prioridade inválida → 400', async () => {
    const res = await api()
      .patch(`/occurrences/${occId}/priority`)
      .set(auth(fx.manager.token))
      .send({ priority: 'MAXIMA' });
    expect(res.status).toBe(400);
  });

  it('atribui e remove responsável', async () => {
    const assigned = await api()
      .patch(`/occurrences/${occId}/assignee`)
      .set(auth(fx.manager.token))
      .send({ assigneeId: fx.manager2.id });
    expect(assigned.body.assignee.id).toBe(fx.manager2.id);
    const removed = await api()
      .patch(`/occurrences/${occId}/assignee`)
      .set(auth(fx.manager.token))
      .send({ assigneeId: null });
    expect(removed.body.assignee).toBeNull();
  });

  it('solicitante como responsável → 422 INVALID_ASSIGNEE', async () => {
    const res = await api()
      .patch(`/occurrences/${occId}/assignee`)
      .set(auth(fx.manager.token))
      .send({ assigneeId: fx.requester.id });
    expect(res.body.error.code).toBe('INVALID_ASSIGNEE');
  });

  it('ocorrência finalizada não muda prioridade nem responsável → 422 OCCURRENCE_CLOSED', async () => {
    await moveTo(fx.manager.token, occId, ['CANCELADA']);
    const priority = await api()
      .patch(`/occurrences/${occId}/priority`)
      .set(auth(fx.manager.token))
      .send({ priority: 'BAIXA' });
    const assignee = await api()
      .patch(`/occurrences/${occId}/assignee`)
      .set(auth(fx.manager.token))
      .send({ assigneeId: null });
    expect([priority.body.error.code, assignee.body.error.code]).toEqual([
      'OCCURRENCE_CLOSED',
      'OCCURRENCE_CLOSED',
    ]);
  });
});
