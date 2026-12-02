import {
  PNG_1PX,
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

describe('POST /occurrences', () => {
  it('cria com imagem, nasce ABERTA/MEDIA e grava histórico inicial', async () => {
    const occ = await createOccurrence({
      token: fx.requester.token,
      categoryId: fx.categories.lighting.id,
      image: true,
    });

    expect(occ).toMatchObject({
      status: 'ABERTA',
      priority: 'MEDIA',
      assignee: null,
      hasImage: true,
      imageUrl: `/occurrences/${occ.id}/image`,
      requester: { id: fx.requester.id },
      category: { name: 'Iluminação' },
    });

    const history = await prisma.occurrenceStatusHistory.findMany({
      where: { occurrenceId: occ.id },
    });
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      fromStatus: null,
      toStatus: 'ABERTA',
      changedById: fx.requester.id,
    });
  });

  it('cria sem imagem e com coordenadas', async () => {
    const res = await api()
      .post('/occurrences')
      .set(auth(fx.requester.token))
      .field('title', 'Vazamento na garagem')
      .field('description', 'Infiltração pingando sobre a vaga 32.')
      .field('categoryId', fx.categories.leak.id)
      .field('locationText', 'Garagem')
      .field('latitude', '-28.2620')
      .field('longitude', '-52.4083');
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      hasImage: false,
      imageUrl: null,
      latitude: -28.262,
      longitude: -52.4083,
    });
  });

  it('aceita JSON quando não há imagem', async () => {
    const res = await api().post('/occurrences').set(auth(fx.requester.token)).send({
      title: 'Lâmpada queimada',
      description: 'Lâmpada do hall queimada.',
      categoryId: fx.categories.lighting.id,
      locationText: 'Hall',
    });
    expect(res.status).toBe(201);
  });

  it('rejeita formato de imagem não suportado → 415', async () => {
    const res = await api()
      .post('/occurrences')
      .set(auth(fx.requester.token))
      .field('title', 'Documento PDF')
      .field('description', 'Tentando anexar um PDF.')
      .field('categoryId', fx.categories.lighting.id)
      .field('locationText', 'Hall')
      .attach('image', Buffer.from('%PDF-1.4'), {
        filename: 'doc.pdf',
        contentType: 'application/pdf',
      });
    expect(res.status).toBe(415);
    expect(await prisma.occurrence.count()).toBe(0);
  });

  it('rejeita imagem acima do limite → 413', async () => {
    const res = await api()
      .post('/occurrences')
      .set(auth(fx.requester.token))
      .field('title', 'Imagem gigante')
      .field('description', 'Arquivo acima do limite.')
      .field('categoryId', fx.categories.lighting.id)
      .field('locationText', 'Hall')
      .attach('image', Buffer.alloc(1.5 * 1024 * 1024), {
        filename: 'big.png',
        contentType: 'image/png',
      });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
  });

  it('categoria inativa → 422 INVALID_CATEGORY', async () => {
    const res = await api().post('/occurrences').set(auth(fx.requester.token)).send({
      title: 'Categoria antiga',
      description: 'Categoria desativada.',
      categoryId: fx.categories.inactive.id,
      locationText: 'Hall',
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_CATEGORY');
  });

  it('campos inválidos → 400', async () => {
    const res = await api().post('/occurrences').set(auth(fx.requester.token)).send({ title: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('sem token → 401', async () => {
    expect((await api().post('/occurrences').send({})).status).toBe(401);
  });
});

describe('GET /occurrences/:id e /image', () => {
  it('dono e gestor acessam; outro solicitante recebe 404', async () => {
    const occ = await createOccurrence({
      token: fx.requester.token,
      categoryId: fx.categories.lighting.id,
    });
    expect((await api().get(`/occurrences/${occ.id}`).set(auth(fx.requester.token))).status).toBe(
      200,
    );
    expect((await api().get(`/occurrences/${occ.id}`).set(auth(fx.manager.token))).status).toBe(
      200,
    );
    expect((await api().get(`/occurrences/${occ.id}`).set(auth(fx.other.token))).status).toBe(404);
  });

  it('id inválido ou inexistente → 404', async () => {
    expect((await api().get('/occurrences/abc').set(auth(fx.manager.token))).status).toBe(404);
    expect(
      (
        await api()
          .get('/occurrences/00000000-0000-4000-8000-000000000000')
          .set(auth(fx.manager.token))
      ).status,
    ).toBe(404);
  });

  it('retorna o binário da imagem com cabeçalhos', async () => {
    const occ = await createOccurrence({
      token: fx.requester.token,
      categoryId: fx.categories.lighting.id,
      image: true,
    });
    const res = await api()
      .get(`/occurrences/${occ.id}/image`)
      .set(auth(fx.manager.token))
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
    expect(res.headers['cache-control']).toBe('private, max-age=300');
    expect(Buffer.compare(res.body as Buffer, PNG_1PX)).toBe(0);
  });

  it('imagem: sem anexo → 404; outro solicitante → 404', async () => {
    const withImage = await createOccurrence({
      token: fx.requester.token,
      categoryId: fx.categories.lighting.id,
      image: true,
    });
    const withoutImage = await createOccurrence({
      token: fx.requester.token,
      categoryId: fx.categories.lighting.id,
    });
    expect(
      (await api().get(`/occurrences/${withoutImage.id}/image`).set(auth(fx.requester.token)))
        .status,
    ).toBe(404);
    expect(
      (await api().get(`/occurrences/${withImage.id}/image`).set(auth(fx.other.token))).status,
    ).toBe(404);
  });
});

describe('GET /occurrences (listagem)', () => {
  beforeEach(async () => {
    const a = await createOccurrence({
      token: fx.requester.token,
      categoryId: fx.categories.lighting.id,
      title: 'Lâmpada do hall',
    });
    const b = await createOccurrence({
      token: fx.requester.token,
      categoryId: fx.categories.leak.id,
      title: 'Vazamento garagem',
      description: 'Cano estourado perto do elevador.',
    });
    await createOccurrence({
      token: fx.other.token,
      categoryId: fx.categories.leak.id,
      title: 'Torneira pingando',
      description: 'Torneira da churrasqueira pingando sem parar.',
    });
    await moveTo(fx.manager.token, b.id, ['EM_ANALISE']);
    await api()
      .patch(`/occurrences/${a.id}/priority`)
      .set(auth(fx.manager.token))
      .send({ priority: 'URGENTE' });
  });

  it('solicitante vê apenas as próprias', async () => {
    const res = await api().get('/occurrences').set(auth(fx.requester.token));
    expect(res.body.meta.total).toBe(2);
    expect(
      res.body.data.every((o: { requester: { id: string } }) => o.requester.id === fx.requester.id),
    ).toBe(true);
  });

  it('solicitante não burla o filtro com outros parâmetros', async () => {
    const res = await api().get(`/occurrences?q=Torneira`).set(auth(fx.requester.token));
    expect(res.body.meta.total).toBe(0);
  });

  it('gestor vê todas, mais recentes primeiro', async () => {
    const res = await api().get('/occurrences').set(auth(fx.manager.token));
    expect(res.body.meta.total).toBe(3);
    expect(res.body.data[0].title).toBe('Torneira pingando');
    expect(res.body.data[0]).not.toHaveProperty('description');
  });

  it.each([
    ['status=EM_ANALISE', ['Vazamento garagem']],
    ['priority=URGENTE', ['Lâmpada do hall']],
    ['q=elevador', ['Vazamento garagem']],
    ['q=LÂMPADA', ['Lâmpada do hall']],
  ])('filtro %s', async (query, titles) => {
    const res = await api()
      .get(`/occurrences?${encodeURI(query)}`)
      .set(auth(fx.manager.token));
    expect(res.body.data.map((o: { title: string }) => o.title)).toEqual(titles);
  });

  it('filtro por categoria e responsável', async () => {
    const byCategory = await api()
      .get(`/occurrences?categoryId=${fx.categories.leak.id}`)
      .set(auth(fx.manager.token));
    expect(byCategory.body.meta.total).toBe(2);
    const byAssignee = await api()
      .get(`/occurrences?assigneeId=${fx.manager.id}`)
      .set(auth(fx.manager.token));
    expect(byAssignee.body.data.map((o: { title: string }) => o.title)).toEqual([
      'Vazamento garagem',
    ]);
  });

  it('ordena por prioridade desc', async () => {
    const res = await api().get('/occurrences?sort=priority:desc').set(auth(fx.manager.token));
    expect(res.body.data[0].priority).toBe('URGENTE');
  });

  it('paginação', async () => {
    const res = await api().get('/occurrences?page=2&size=2').set(auth(fx.manager.token));
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta).toEqual({ page: 2, size: 2, total: 3, totalPages: 2 });
  });

  it.each(['sort=foo', 'size=100', 'status=FECHADA', 'categoryId=abc'])(
    'parâmetro inválido %s → 400',
    async (query) => {
      expect((await api().get(`/occurrences?${query}`).set(auth(fx.manager.token))).status).toBe(
        400,
      );
    },
  );
});
