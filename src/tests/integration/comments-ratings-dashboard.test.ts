import {
  api,
  createFixtures,
  createOccurrence,
  moveTo,
  prisma,
  type Fixtures,
} from '../helpers/db';

let fx: Fixtures;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

beforeEach(async () => {
  fx = await createFixtures();
});

afterAll(() => prisma.$disconnect());

describe('comentários', () => {
  it('dono e gestor comentam e a lista sai em ordem cronológica com autor', async () => {
    const occ = await createOccurrence({
      token: fx.requester.token,
      categoryId: fx.categories.lighting.id,
    });
    const first = await api()
      .post(`/occurrences/${occ.id}/comments`)
      .set(auth(fx.requester.token))
      .send({ content: 'Está piorando' });
    const second = await api()
      .post(`/occurrences/${occ.id}/comments`)
      .set(auth(fx.manager.token))
      .send({ content: 'Técnico a caminho' });
    expect([first.status, second.status]).toEqual([201, 201]);

    const list = await api().get(`/occurrences/${occ.id}/comments`).set(auth(fx.requester.token));
    expect(
      list.body.map((c: { content: string; author: { role: string } }) => [
        c.content,
        c.author.role,
      ]),
    ).toEqual([
      ['Está piorando', 'SOLICITANTE'],
      ['Técnico a caminho', 'GESTOR'],
    ]);
  });

  it('outro solicitante não lê nem comenta → 404', async () => {
    const occ = await createOccurrence({
      token: fx.requester.token,
      categoryId: fx.categories.lighting.id,
    });
    expect(
      (await api().get(`/occurrences/${occ.id}/comments`).set(auth(fx.other.token))).status,
    ).toBe(404);
    expect(
      (
        await api()
          .post(`/occurrences/${occ.id}/comments`)
          .set(auth(fx.other.token))
          .send({ content: 'oi' })
      ).status,
    ).toBe(404);
  });

  it('comentário vazio → 400; em cancelada → 422', async () => {
    const occ = await createOccurrence({
      token: fx.requester.token,
      categoryId: fx.categories.lighting.id,
    });
    expect(
      (
        await api()
          .post(`/occurrences/${occ.id}/comments`)
          .set(auth(fx.requester.token))
          .send({ content: ' ' })
      ).status,
    ).toBe(400);
    await moveTo(fx.manager.token, occ.id, ['CANCELADA']);
    const res = await api()
      .post(`/occurrences/${occ.id}/comments`)
      .set(auth(fx.requester.token))
      .send({ content: 'oi' });
    expect(res.status).toBe(422);
  });

  it('comentários são removidos junto com a ocorrência (cascade)', async () => {
    const occ = await createOccurrence({
      token: fx.requester.token,
      categoryId: fx.categories.lighting.id,
      image: true,
    });
    await api()
      .post(`/occurrences/${occ.id}/comments`)
      .set(auth(fx.requester.token))
      .send({ content: 'oi' });
    await prisma.occurrence.delete({ where: { id: occ.id } });
    expect(await prisma.comment.count()).toBe(0);
    expect(await prisma.attachment.count()).toBe(0);
    expect(await prisma.occurrenceStatusHistory.count()).toBe(0);
  });
});

describe('avaliação', () => {
  let occId: string;

  beforeEach(async () => {
    occId = (
      await createOccurrence({ token: fx.requester.token, categoryId: fx.categories.lighting.id })
    ).id;
  });

  const rate = (token: string, body: Record<string, unknown>) =>
    api().post(`/occurrences/${occId}/rating`).set(auth(token)).send(body);

  it('dono avalia ocorrência resolvida uma única vez', async () => {
    await moveTo(fx.manager.token, occId, ['EM_ANALISE', 'EM_ATENDIMENTO', 'RESOLVIDA']);
    const res = await rate(fx.requester.token, { score: 4, comment: 'Bom atendimento' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ score: 4, comment: 'Bom atendimento' });

    const detail = await api().get(`/occurrences/${occId}`).set(auth(fx.requester.token));
    expect(detail.body.rating).toMatchObject({ score: 4 });
    expect(detail.body.permissions.canRate).toBe(false);

    const again = await rate(fx.requester.token, { score: 5 });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_RATED');
  });

  it('antes de resolver → 422 NOT_RESOLVED', async () => {
    const res = await rate(fx.requester.token, { score: 5 });
    expect(res.body.error.code).toBe('NOT_RESOLVED');
  });

  it('gestor → 403; outro solicitante → 404', async () => {
    await moveTo(fx.manager.token, occId, ['EM_ANALISE', 'EM_ATENDIMENTO', 'RESOLVIDA']);
    expect((await rate(fx.manager.token, { score: 5 })).status).toBe(403);
    expect((await rate(fx.other.token, { score: 5 })).status).toBe(404);
  });

  it.each([0, 6, 'abc'])('nota %j → 400', async (score) => {
    await moveTo(fx.manager.token, occId, ['EM_ANALISE', 'EM_ATENDIMENTO', 'RESOLVIDA']);
    expect((await rate(fx.requester.token, { score })).status).toBe(400);
  });

  it('banco garante a faixa 1..5 (CHECK constraint)', async () => {
    await expect(
      prisma.rating.create({ data: { occurrenceId: occId, score: 9 } }),
    ).rejects.toThrow();
  });
});

describe('dashboard', () => {
  const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3600 * 1000);

  async function scenario() {
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      ids.push(
        (
          await createOccurrence({
            token: i < 3 ? fx.requester.token : fx.other.token,
            categoryId: i < 4 ? fx.categories.lighting.id : fx.categories.leak.id,
          })
        ).id,
      );
    }
    await moveTo(fx.manager.token, ids[0], ['EM_ANALISE', 'EM_ATENDIMENTO', 'RESOLVIDA']);
    await moveTo(fx.manager.token, ids[1], ['EM_ANALISE', 'EM_ATENDIMENTO', 'RESOLVIDA']);
    await moveTo(fx.manager.token, ids[2], ['EM_ANALISE']);
    await moveTo(fx.manager.token, ids[3], ['CANCELADA']);
    await api()
      .patch(`/occurrences/${ids[4]}/priority`)
      .set(auth(fx.manager.token))
      .send({ priority: 'URGENTE' });

    await prisma.occurrence.update({
      where: { id: ids[0] },
      data: { createdAt: hoursAgo(10), resolvedAt: hoursAgo(0) },
    });
    await prisma.occurrence.update({
      where: { id: ids[1] },
      data: { createdAt: hoursAgo(20), resolvedAt: hoursAgo(0) },
    });
    await prisma.occurrence.update({
      where: { id: ids[4] },
      data: { createdAt: hoursAgo(24 * 10) },
    });

    await api()
      .post(`/occurrences/${ids[0]}/rating`)
      .set(auth(fx.requester.token))
      .send({ score: 5 });
    await api()
      .post(`/occurrences/${ids[1]}/rating`)
      .set(auth(fx.requester.token))
      .send({ score: 4 });
    return ids;
  }

  it('consolida indicadores do cenário', async () => {
    await scenario();
    const res = await api().get('/dashboard/summary').set(auth(fx.manager.token));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      total: 5,
      open: 2,
      byStatus: { ABERTA: 1, EM_ANALISE: 1, EM_ATENDIMENTO: 0, RESOLVIDA: 2, CANCELADA: 1 },
      byPriority: { BAIXA: 0, MEDIA: 4, ALTA: 0, URGENTE: 1 },
      avgResolutionHours: 15,
      avgRating: 4.5,
      ratingsCount: 2,
      openOlderThan7Days: 1,
      unassignedOpen: 1,
    });
    expect(res.body.byCategory).toEqual([
      { categoryId: fx.categories.lighting.id, name: 'Iluminação', count: 4 },
      { categoryId: fx.categories.leak.id, name: 'Vazamento', count: 1 },
    ]);
    expect(res.body.weekly).toHaveLength(8);
    const totals = res.body.weekly.reduce(
      (acc: { opened: number; resolved: number }, w: { opened: number; resolved: number }) => ({
        opened: acc.opened + w.opened,
        resolved: acc.resolved + w.resolved,
      }),
      { opened: 0, resolved: 0 },
    );
    expect(totals).toEqual({ opened: 5, resolved: 2 });
  });

  it('filtra por período de criação', async () => {
    await scenario();
    const from = hoursAgo(24 * 5).toISOString();
    const res = await api().get(`/dashboard/summary?from=${from}`).set(auth(fx.manager.token));
    expect(res.body.total).toBe(4);
    expect(res.body.byPriority.URGENTE).toBe(0);
  });

  it('banco vazio devolve zeros e nulos', async () => {
    const res = await api().get('/dashboard/summary').set(auth(fx.manager.token));
    expect(res.body).toMatchObject({
      total: 0,
      open: 0,
      avgResolutionHours: null,
      avgRating: null,
      ratingsCount: 0,
    });
  });

  it('solicitante → 403; período invertido → 400', async () => {
    expect((await api().get('/dashboard/summary').set(auth(fx.requester.token))).status).toBe(403);
    expect(
      (
        await api()
          .get('/dashboard/summary?from=2026-12-31&to=2026-01-01')
          .set(auth(fx.manager.token))
      ).status,
    ).toBe(400);
  });
});
