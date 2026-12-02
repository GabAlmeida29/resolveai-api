import { api, createFixtures, prisma, type Fixtures } from '../helpers/db';

let fx: Fixtures;

beforeEach(async () => {
  fx = await createFixtures();
});

afterAll(() => prisma.$disconnect());

describe('infra', () => {
  it('GET /health responde e checa o banco', async () => {
    const res = await api().get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', commit: 'local' });
  });

  it('propaga X-Request-Id', async () => {
    const res = await api().get('/health').set('X-Request-Id', 'abc-123');
    expect(res.headers['x-request-id']).toBe('abc-123');
  });

  it('gera X-Request-Id quando não enviado', async () => {
    const res = await api().get('/health');
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('rota inexistente → 404 NOT_FOUND', async () => {
    const res = await api().get('/nao-existe');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('JSON malformado → 400 INVALID_JSON', async () => {
    const res = await api()
      .post('/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('Swagger publica o documento', async () => {
    const res = await api().get('/docs.json');
    expect(res.body.paths['/occurrences/{id}/status']).toBeDefined();
  });

  it('não expõe x-powered-by', async () => {
    const res = await api().get('/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('POST /auth/register', () => {
  it('cria SOLICITANTE e devolve token utilizável', async () => {
    const res = await api()
      .post('/auth/register')
      .send({ name: 'Maria', email: 'MARIA@Test.com', password: '123456' });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: 'maria@test.com', role: 'SOLICITANTE' });
    expect(res.body.user).not.toHaveProperty('passwordHash');

    const me = await api().get('/auth/me').set('Authorization', `Bearer ${res.body.token}`);
    expect(me.body.email).toBe('maria@test.com');
  });

  it('ignora tentativa de se cadastrar como GESTOR', async () => {
    const res = await api()
      .post('/auth/register')
      .send({ name: 'Hacker', email: 'h@test.com', password: '123456', role: 'GESTOR' });
    expect(res.body.user.role).toBe('SOLICITANTE');
  });

  it('e-mail duplicado → 409 EMAIL_IN_USE', async () => {
    const res = await api()
      .post('/auth/register')
      .send({ name: 'João', email: 'joao@test.com', password: '123456' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_IN_USE');
  });

  it('dados inválidos → 400 com detalhes por campo', async () => {
    const res = await api().post('/auth/register').send({ name: 'J', email: 'x', password: '1' });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual([
      'email',
      'name',
      'password',
    ]);
  });
});

describe('POST /auth/login e GET /auth/me', () => {
  it('login válido', async () => {
    const res = await api()
      .post('/auth/login')
      .send({ email: 'carla@test.com', password: '123456' });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('GESTOR');
  });

  it.each([
    ['senha errada', { email: 'carla@test.com', password: 'errada' }],
    ['e-mail inexistente', { email: 'ninguem@test.com', password: '123456' }],
  ])('%s → 401 com mensagem genérica', async (_case, body) => {
    const res = await api().post('/auth/login').send(body);
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('E-mail ou senha inválidos');
  });

  it('/auth/me sem token → 401', async () => {
    expect((await api().get('/auth/me')).status).toBe(401);
  });

  it('/auth/me com usuário removido → 401', async () => {
    await prisma.user.delete({ where: { id: fx.other.id } });
    const res = await api().get('/auth/me').set('Authorization', `Bearer ${fx.other.token}`);
    expect(res.status).toBe(401);
  });
});

describe('categorias e usuários', () => {
  it('lista só categorias ativas, em ordem alfabética', async () => {
    const res = await api().get('/categories').set('Authorization', `Bearer ${fx.requester.token}`);
    expect(res.body.map((c: { name: string }) => c.name)).toEqual(['Iluminação', 'Vazamento']);
  });

  it('gestor lista gestores', async () => {
    const res = await api()
      .get('/users/managers')
      .set('Authorization', `Bearer ${fx.manager.token}`);
    expect(res.body.map((u: { email: string }) => u.email)).toEqual([
      'carla@test.com',
      'roberto@test.com',
    ]);
  });

  it('solicitante não lista gestores → 403', async () => {
    const res = await api()
      .get('/users/managers')
      .set('Authorization', `Bearer ${fx.requester.token}`);
    expect(res.status).toBe(403);
  });

  it('gestor promove solicitante', async () => {
    const res = await api()
      .patch(`/users/${fx.requester.id}/role`)
      .set('Authorization', `Bearer ${fx.manager.token}`)
      .send({ role: 'GESTOR' });
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('GESTOR');
  });

  it('gestor não altera o próprio papel', async () => {
    const res = await api()
      .patch(`/users/${fx.manager.id}/role`)
      .set('Authorization', `Bearer ${fx.manager.token}`)
      .send({ role: 'SOLICITANTE' });
    expect(res.status).toBe(400);
  });

  it('papel inválido → 400', async () => {
    const res = await api()
      .patch(`/users/${fx.requester.id}/role`)
      .set('Authorization', `Bearer ${fx.manager.token}`)
      .send({ role: 'ADMIN' });
    expect(res.status).toBe(400);
  });

  it('usuário inexistente → 404', async () => {
    const res = await api()
      .patch('/users/00000000-0000-4000-8000-000000000000/role')
      .set('Authorization', `Bearer ${fx.manager.token}`)
      .send({ role: 'GESTOR' });
    expect(res.status).toBe(404);
  });
});
