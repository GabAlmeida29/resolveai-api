import { registerSchema, loginSchema } from '../../modules/auth/auth.schema';
import {
  assignSchema,
  changeStatusSchema,
  createOccurrenceSchema,
  listOccurrencesSchema,
} from '../../modules/occurrences/occurrence.schema';
import { createRatingSchema } from '../../modules/ratings/rating.schema';
import { createCommentSchema } from '../../modules/comments/comment.schema';
import { dashboardQuerySchema } from '../../modules/dashboard/dashboard.schema';
import { toDetail, toListItem } from '../../modules/occurrences/occurrence.mapper';
import {
  CATEGORY_ID,
  buildDetailRow,
  manager,
  otherRequester,
  requester,
} from '../helpers/factories';

const validOccurrence = {
  title: 'Lâmpada queimada',
  description: 'Lâmpada do hall queimada há dois dias',
  categoryId: CATEGORY_ID,
  locationText: 'Hall',
};

describe('schemas', () => {
  it('register normaliza e-mail', () => {
    expect(
      registerSchema.parse({ name: ' Ana ', email: ' ANA@Test.com ', password: '123456' }),
    ).toEqual({
      name: 'Ana',
      email: 'ana@test.com',
      password: '123456',
    });
  });

  it.each([
    { name: 'A', email: 'a@a.com', password: '123456' },
    { name: 'Ana', email: 'invalido', password: '123456' },
    { name: 'Ana', email: 'a@a.com', password: '123' },
  ])('register rejeita %o', (data) => {
    expect(registerSchema.safeParse(data).success).toBe(false);
  });

  it('login exige senha', () => {
    expect(loginSchema.safeParse({ email: 'a@a.com', password: '' }).success).toBe(false);
  });

  it('ocorrência válida sem coordenadas', () => {
    expect(createOccurrenceSchema.parse(validOccurrence)).toMatchObject(validOccurrence);
  });

  it('coordenadas chegam como texto do multipart', () => {
    const parsed = createOccurrenceSchema.parse({
      ...validOccurrence,
      latitude: '-28.26',
      longitude: '-52.40',
    });
    expect(parsed).toMatchObject({ latitude: -28.26, longitude: -52.4 });
  });

  it('coordenadas vazias são ignoradas', () => {
    const parsed = createOccurrenceSchema.parse({
      ...validOccurrence,
      latitude: '',
      longitude: '',
    });
    expect(parsed.latitude).toBeUndefined();
  });

  it.each([
    { title: 'abc' },
    { description: 'curta' },
    { categoryId: 'nao-uuid' },
    { locationText: 'ab' },
    { latitude: '91', longitude: '0' },
    { latitude: '10' },
  ])('ocorrência inválida %o', (override) => {
    expect(createOccurrenceSchema.safeParse({ ...validOccurrence, ...override }).success).toBe(
      false,
    );
  });

  it('listagem com defaults e filtros vazios ignorados', () => {
    expect(listOccurrencesSchema.parse({ status: '', q: '' })).toEqual({
      page: 1,
      size: 10,
      sort: 'createdAt:desc',
      status: undefined,
      priority: undefined,
      categoryId: undefined,
      assigneeId: undefined,
      q: undefined,
    });
  });

  it.each(['title:asc', 'priority', 'createdAt:up'])('sort inválido %s', (sort) => {
    expect(listOccurrencesSchema.safeParse({ sort }).success).toBe(false);
  });

  it('status desconhecido é rejeitado', () => {
    expect(changeStatusSchema.safeParse({ status: 'FECHADA' }).success).toBe(false);
  });

  it('assignee aceita null', () => {
    expect(assignSchema.parse({ assigneeId: null })).toEqual({ assigneeId: null });
  });

  it.each([0, 6, 3.5])('nota %s inválida', (score) => {
    expect(createRatingSchema.safeParse({ score }).success).toBe(false);
  });

  it('comentário vazio inválido', () => {
    expect(createCommentSchema.safeParse({ content: '   ' }).success).toBe(false);
  });

  it('dashboard exige from <= to', () => {
    expect(dashboardQuerySchema.safeParse({ from: '2026-12-01', to: '2026-01-01' }).success).toBe(
      false,
    );
    expect(dashboardQuerySchema.safeParse({ from: '2026-01-01', to: '2026-12-01' }).success).toBe(
      true,
    );
  });
});

describe('occurrence.mapper', () => {
  it('listagem não expõe descrição e informa imagem', () => {
    const item = toListItem(buildDetailRow({}, { attachment: { id: 'a1' } }) as never);
    expect(item).not.toHaveProperty('description');
    expect(item.hasImage).toBe(true);
  });

  it('detalhe converte coordenadas Decimal para número', () => {
    const row = buildDetailRow({
      latitude: { toString: () => '-28.262' } as never,
      longitude: { toString: () => '-52.408' } as never,
    });
    const detail = toDetail(row as never, manager);
    expect(detail.latitude).toBe(-28.262);
    expect(detail.longitude).toBe(-52.408);
    expect(detail.imageUrl).toBeNull();
  });

  it('dono pode avaliar resolvida ainda não avaliada', () => {
    const detail = toDetail(buildDetailRow({ status: 'RESOLVIDA' }) as never, requester);
    expect(detail.permissions).toEqual({
      allowedTransitions: [],
      canRate: true,
      canComment: true,
      canManage: false,
    });
  });

  it('não pode avaliar duas vezes nem comentar em cancelada', () => {
    const rated = toDetail(
      buildDetailRow({ status: 'RESOLVIDA' }, { rating: { score: 5 } }) as never,
      requester,
    );
    expect(rated.permissions.canRate).toBe(false);
    const canceled = toDetail(buildDetailRow({ status: 'CANCELADA' }) as never, manager);
    expect(canceled.permissions.canComment).toBe(false);
  });

  it('gestor recebe transições de gestão', () => {
    const detail = toDetail(buildDetailRow({ status: 'EM_ANALISE' }) as never, manager);
    expect(detail.permissions.allowedTransitions).toEqual(['EM_ATENDIMENTO', 'CANCELADA']);
    expect(detail.permissions.canManage).toBe(true);
  });

  it('outro solicitante não tem transições', () => {
    expect(
      toDetail(buildDetailRow() as never, otherRequester).permissions.allowedTransitions,
    ).toEqual([]);
  });
});
