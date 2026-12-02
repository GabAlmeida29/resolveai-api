const BASE = process.env.API_URL ?? 'http://localhost:3333';
const PASSWORD = process.env.SEED_PASSWORD ?? '123456';

let passed = 0;
let failed = 0;

function check(name, condition, extra = '') {
  if (condition) {
    passed++;
    console.log(`  ✅ ${name}`);
  } else {
    failed++;
    console.log(`  ❌ ${name} ${extra}`);
  }
}

async function call(method, path, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(BASE + path, { method, headers, body: payload });
  const type = res.headers.get('content-type') ?? '';
  const data = type.includes('application/json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, data, type };
}

const login = async (email) =>
  (await call('POST', '/auth/login', { body: { email, password: PASSWORD } })).data.token;

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function main() {
  console.log(`\nSmoke test em ${BASE}\n`);

  console.log('Infra');
  const health = await call('GET', '/health');
  check('GET /health 200', health.status === 200);
  check('GET /docs.json tem paths', Object.keys((await call('GET', '/docs.json')).data.paths ?? {}).length > 10);
  check('rota inexistente 404 NOT_FOUND', (await call('GET', '/nao-existe')).data.error?.code === 'NOT_FOUND');

  console.log('\nAuth');
  const email = `smoke.${Date.now()}@resolveai.com`;
  const reg = await call('POST', '/auth/register', { body: { name: 'Smoke Test', email, password: '123456' } });
  check('register 201 como SOLICITANTE', reg.status === 201 && reg.data.user.role === 'SOLICITANTE');
  const dup = await call('POST', '/auth/register', { body: { name: 'Smoke Test', email, password: '123456' } });
  check('register duplicado 409 EMAIL_IN_USE', dup.status === 409 && dup.data.error.code === 'EMAIL_IN_USE');
  const bad = await call('POST', '/auth/register', { body: { name: 'X', email: 'x', password: '1' } });
  check('register inválido 400 VALIDATION_ERROR', bad.status === 400 && bad.data.error.code === 'VALIDATION_ERROR');
  const wrong = await call('POST', '/auth/login', { body: { email, password: 'errada' } });
  check('login com senha errada 401', wrong.status === 401);
  const requester = reg.data.token;
  const manager = await login('gestor@resolveai.com');
  const otherRequester = await login('ana@resolveai.com');
  check('login gestor do seed', Boolean(manager));
  check('GET /auth/me', (await call('GET', '/auth/me', { token: requester })).data.email === email);
  check('sem token 401', (await call('GET', '/occurrences')).status === 401);

  console.log('\nCategorias e usuários');
  const categories = (await call('GET', '/categories', { token: requester })).data;
  check('8 categorias do seed', Array.isArray(categories) && categories.length === 8);
  const managers = await call('GET', '/users/managers', { token: manager });
  check('gestor lista gestores', managers.status === 200 && managers.data.length >= 2);
  check('solicitante não lista gestores (403)', (await call('GET', '/users/managers', { token: requester })).status === 403);

  console.log('\nCriar ocorrência');
  const form = new FormData();
  form.append('title', 'Lâmpada queimada no corredor');
  form.append('description', 'Corredor do 2º andar sem iluminação desde ontem à noite.');
  form.append('categoryId', categories[0].id);
  form.append('locationText', 'Bloco C, 2º andar');
  form.append('image', new Blob([PNG_1PX], { type: 'image/png' }), 'foto.png');
  const created = await call('POST', '/occurrences', { token: requester, form });
  check('POST /occurrences 201', created.status === 201, JSON.stringify(created.data));
  const occ = created.data;
  check('nasce ABERTA, MEDIA, sem responsável', occ.status === 'ABERTA' && occ.priority === 'MEDIA' && occ.assignee === null);
  check('hasImage e imageUrl', occ.hasImage === true && occ.imageUrl === `/occurrences/${occ.id}/image`);
  check('solicitante só pode cancelar', JSON.stringify(occ.permissions.allowedTransitions) === '["CANCELADA"]');

  const image = await call('GET', `/occurrences/${occ.id}/image`, { token: requester });
  check('GET imagem retorna image/png', image.status === 200 && image.type.startsWith('image/png'));

  const badType = new FormData();
  badType.append('title', 'Arquivo inválido');
  badType.append('description', 'Tentando enviar um PDF como imagem.');
  badType.append('categoryId', categories[0].id);
  badType.append('locationText', 'Portaria');
  badType.append('image', new Blob(['%PDF'], { type: 'application/pdf' }), 'doc.pdf');
  const r415 = await call('POST', '/occurrences', { token: requester, form: badType });
  check('imagem PDF 415 UNSUPPORTED_MEDIA_TYPE', r415.status === 415);

  const big = new FormData();
  big.append('title', 'Imagem gigante');
  big.append('description', 'Arquivo acima do limite permitido.');
  big.append('categoryId', categories[0].id);
  big.append('locationText', 'Portaria');
  big.append('image', new Blob([Buffer.alloc(6 * 1024 * 1024)], { type: 'image/png' }), 'big.png');
  check('imagem > 5MB 413 FILE_TOO_LARGE', (await call('POST', '/occurrences', { token: requester, form: big })).status === 413);

  const noCat = new FormData();
  noCat.append('title', 'Categoria inexistente');
  noCat.append('description', 'Categoria que não existe no banco.');
  noCat.append('categoryId', '00000000-0000-4000-8000-000000000000');
  noCat.append('locationText', 'Portaria');
  check('categoria inexistente 422', (await call('POST', '/occurrences', { token: requester, form: noCat })).status === 422);

  console.log('\nVisibilidade');
  check('outro solicitante recebe 404', (await call('GET', `/occurrences/${occ.id}`, { token: otherRequester })).status === 404);
  const mine = (await call('GET', '/occurrences', { token: requester })).data;
  check('solicitante lista só as próprias', mine.data.every((o) => o.requester.id === reg.data.user.id) && mine.meta.total === 1);
  const all = (await call('GET', '/occurrences?size=50', { token: manager })).data;
  check('gestor vê todas (seed + nova)', all.meta.total >= 13);
  const filtered = (await call('GET', '/occurrences?status=RESOLVIDA&priority=BAIXA', { token: manager })).data;
  check('filtro status + prioridade', filtered.data.every((o) => o.status === 'RESOLVIDA' && o.priority === 'BAIXA'));
  const searched = (await call('GET', `/occurrences?q=${encodeURIComponent('elevador')}`, { token: manager })).data;
  check('busca textual (q=elevador)', searched.meta.total >= 1);
  check('sort inválido 400', (await call('GET', '/occurrences?sort=foo', { token: manager })).status === 400);
  check('id inválido 404', (await call('GET', '/occurrences/abc', { token: manager })).status === 404);

  console.log('\nWorkflow de status');
  check('solicitante não pode analisar (403)',
    (await call('PATCH', `/occurrences/${occ.id}/status`, { token: requester, body: { status: 'EM_ANALISE' } })).status === 403);
  check('pular etapa ABERTA→RESOLVIDA 422 INVALID_TRANSITION',
    (await call('PATCH', `/occurrences/${occ.id}/status`, { token: manager, body: { status: 'RESOLVIDA', solution: 'x' } })).data.error?.code === 'INVALID_TRANSITION');
  check('solicitante não altera prioridade (403)',
    (await call('PATCH', `/occurrences/${occ.id}/priority`, { token: requester, body: { priority: 'ALTA' } })).status === 403);

  const analyzed = await call('PATCH', `/occurrences/${occ.id}/status`, { token: manager, body: { status: 'EM_ANALISE', note: 'Verificando' } });
  check('ABERTA→EM_ANALISE 200', analyzed.status === 200 && analyzed.data.status === 'EM_ANALISE');
  check('gestor vira responsável automaticamente', analyzed.data.assignee?.name === 'Carla Mendes');

  const prio = await call('PATCH', `/occurrences/${occ.id}/priority`, { token: manager, body: { priority: 'URGENTE' } });
  check('altera prioridade para URGENTE', prio.data.priority === 'URGENTE');

  const roberto = managers.data.find((m) => m.email === 'gestora@resolveai.com');
  check('atribui outro gestor', (await call('PATCH', `/occurrences/${occ.id}/assignee`, { token: manager, body: { assigneeId: roberto.id } })).data.assignee?.id === roberto.id);
  check('atribuir solicitante 422 INVALID_ASSIGNEE',
    (await call('PATCH', `/occurrences/${occ.id}/assignee`, { token: manager, body: { assigneeId: reg.data.user.id } })).data.error?.code === 'INVALID_ASSIGNEE');
  check('solicitante não cancela fora de ABERTA (403)',
    (await call('PATCH', `/occurrences/${occ.id}/status`, { token: requester, body: { status: 'CANCELADA', note: 'desisti' } })).status === 403);

  check('EM_ANALISE→EM_ATENDIMENTO 200',
    (await call('PATCH', `/occurrences/${occ.id}/status`, { token: manager, body: { status: 'EM_ATENDIMENTO' } })).data.status === 'EM_ATENDIMENTO');
  check('resolver sem solução 400',
    (await call('PATCH', `/occurrences/${occ.id}/status`, { token: manager, body: { status: 'RESOLVIDA' } })).status === 400);
  check('avaliar antes de resolver 422 NOT_RESOLVED',
    (await call('POST', `/occurrences/${occ.id}/rating`, { token: requester, body: { score: 5 } })).data.error?.code === 'NOT_RESOLVED');

  const resolved = await call('PATCH', `/occurrences/${occ.id}/status`, { token: manager, body: { status: 'RESOLVIDA', solution: 'Lâmpada LED trocada', note: 'Concluído' } });
  check('EM_ATENDIMENTO→RESOLVIDA com solução', resolved.data.status === 'RESOLVIDA' && resolved.data.solution === 'Lâmpada LED trocada' && Boolean(resolved.data.resolvedAt));
  check('estado final não muda (422)',
    (await call('PATCH', `/occurrences/${occ.id}/status`, { token: manager, body: { status: 'CANCELADA', note: 'x' } })).status === 422);
  check('prioridade em ocorrência finalizada 422 OCCURRENCE_CLOSED',
    (await call('PATCH', `/occurrences/${occ.id}/priority`, { token: manager, body: { priority: 'BAIXA' } })).data.error?.code === 'OCCURRENCE_CLOSED');

  console.log('\nHistórico');
  const history = (await call('GET', `/occurrences/${occ.id}/history`, { token: requester })).data;
  check('4 registros (criação + 3 mudanças)', history.length === 4);
  check('cadeia de status correta',
    history.map((h) => `${h.fromStatus}>${h.toStatus}`).join(',') === 'null>ABERTA,ABERTA>EM_ANALISE,EM_ANALISE>EM_ATENDIMENTO,EM_ATENDIMENTO>RESOLVIDA');
  check('cada registro tem usuário, data e observação',
    history.every((h) => h.changedBy?.name && h.changedAt) && history[1].note === 'Verificando');

  console.log('\nComentários e avaliação');
  check('solicitante comenta', (await call('POST', `/occurrences/${occ.id}/comments`, { token: requester, body: { content: 'Obrigado pela agilidade!' } })).status === 201);
  check('gestor comenta', (await call('POST', `/occurrences/${occ.id}/comments`, { token: manager, body: { content: 'Disponha!' } })).status === 201);
  check('lista 2 comentários', (await call('GET', `/occurrences/${occ.id}/comments`, { token: requester })).data.length === 2);
  check('outro solicitante não comenta (404)',
    (await call('POST', `/occurrences/${occ.id}/comments`, { token: otherRequester, body: { content: 'oi' } })).status === 404);
  check('gestor não avalia (403)', (await call('POST', `/occurrences/${occ.id}/rating`, { token: manager, body: { score: 5 } })).status === 403);
  check('nota 6 inválida (400)', (await call('POST', `/occurrences/${occ.id}/rating`, { token: requester, body: { score: 6 } })).status === 400);
  check('avalia 5 estrelas (201)', (await call('POST', `/occurrences/${occ.id}/rating`, { token: requester, body: { score: 5, comment: 'Ótimo' } })).status === 201);
  check('segunda avaliação 409 ALREADY_RATED',
    (await call('POST', `/occurrences/${occ.id}/rating`, { token: requester, body: { score: 4 } })).data.error?.code === 'ALREADY_RATED');
  const detail = (await call('GET', `/occurrences/${occ.id}`, { token: requester })).data;
  check('detalhe traz rating e canRate=false', detail.rating?.score === 5 && detail.permissions.canRate === false);

  console.log('\nCancelamento pelo solicitante');
  const f2 = new FormData();
  f2.append('title', 'Registro em duplicidade');
  f2.append('description', 'Abri esta ocorrência por engano e vou cancelar.');
  f2.append('categoryId', categories[1].id);
  f2.append('locationText', 'Hall');
  const occ2 = (await call('POST', '/occurrences', { token: requester, form: f2 })).data;
  check('cancelar sem observação 400',
    (await call('PATCH', `/occurrences/${occ2.id}/status`, { token: requester, body: { status: 'CANCELADA' } })).status === 400);
  check('solicitante cancela ABERTA com observação',
    (await call('PATCH', `/occurrences/${occ2.id}/status`, { token: requester, body: { status: 'CANCELADA', note: 'Duplicada' } })).data.status === 'CANCELADA');
  check('comentar em cancelada 422',
    (await call('POST', `/occurrences/${occ2.id}/comments`, { token: requester, body: { content: 'oi' } })).status === 422);

  console.log('\nConcorrência');
  const f3 = new FormData();
  f3.append('title', 'Teste de concorrência');
  f3.append('description', 'Dois gestores alterando ao mesmo tempo.');
  f3.append('categoryId', categories[2].id);
  f3.append('locationText', 'Portaria');
  const occ3 = (await call('POST', '/occurrences', { token: requester, form: f3 })).data;
  const manager2 = await login('gestora@resolveai.com');
  const [a, b] = await Promise.all([
    call('PATCH', `/occurrences/${occ3.id}/status`, { token: manager, body: { status: 'EM_ANALISE' } }),
    call('PATCH', `/occurrences/${occ3.id}/status`, { token: manager2, body: { status: 'EM_ANALISE' } }),
  ]);
  const statuses = [a.status, b.status].sort().join(',');
  check('uma vence (200) e a outra recebe 409 ou 422', statuses === '200,409' || statuses === '200,422', statuses);
  const h3 = (await call('GET', `/occurrences/${occ3.id}/history`, { token: manager })).data;
  check('histórico sem duplicidade', h3.length === 2);

  console.log('\nDashboard');
  check('solicitante não vê dashboard (403)', (await call('GET', '/dashboard/summary', { token: requester })).status === 403);
  const dash = (await call('GET', '/dashboard/summary', { token: manager })).data;
  check('total = soma por status', dash.total === Object.values(dash.byStatus).reduce((s, n) => s + n, 0));
  check('8 categorias no gráfico', dash.byCategory.length === 8);
  check('tempo médio e nota média calculados', dash.avgResolutionHours > 0 && dash.avgRating > 0);
  check('série semanal com 8 semanas', dash.weekly.length === 8);
  check('filtro from > to 400', (await call('GET', '/dashboard/summary?from=2026-12-31&to=2026-01-01', { token: manager })).status === 400);

  console.log(`\nResultado: ${passed} ok, ${failed} falha(s)\n`);
  process.exit(failed ? 1 : 0);
}

main().catch((error) => {
  console.error('Erro ao executar smoke test:', error.message);
  process.exit(1);
});
