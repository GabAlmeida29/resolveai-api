import type { Role } from '@prisma/client';
import request from 'supertest';
import { app } from '../../app';
import { prisma } from '../../shared/prisma';
import { hashPassword } from '../../shared/auth/password';
import { signToken } from '../../shared/auth/jwt';

export const api = () => request(app);

export const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

export async function resetDatabase() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE ratings, attachments, comments, occurrence_status_history, occurrences, categories, users RESTART IDENTITY CASCADE',
  );
}

let cachedHash: string | undefined;

async function createUser(name: string, email: string, role: Role) {
  cachedHash ??= await hashPassword('123456');
  const user = await prisma.user.create({ data: { name, email, role, passwordHash: cachedHash } });
  const auth = { id: user.id, name: user.name, email: user.email, role: user.role };
  return { ...auth, token: signToken(auth) };
}

export type Fixtures = Awaited<ReturnType<typeof createFixtures>>;

export async function createFixtures() {
  await resetDatabase();
  const [lighting, leak, inactive] = await Promise.all([
    prisma.category.create({ data: { name: 'Iluminação' } }),
    prisma.category.create({ data: { name: 'Vazamento' } }),
    prisma.category.create({ data: { name: 'Antiga', active: false } }),
  ]);

  return {
    categories: { lighting, leak, inactive },
    manager: await createUser('Carla Gestora', 'carla@test.com', 'GESTOR'),
    manager2: await createUser('Roberto Gestor', 'roberto@test.com', 'GESTOR'),
    requester: await createUser('João Solicitante', 'joao@test.com', 'SOLICITANTE'),
    other: await createUser('Ana Solicitante', 'ana@test.com', 'SOLICITANTE'),
  };
}

interface CreateOptions {
  token: string;
  categoryId: string;
  title?: string;
  description?: string;
  locationText?: string;
  image?: boolean;
}

export async function createOccurrence(options: CreateOptions) {
  const req = api()
    .post('/occurrences')
    .set('Authorization', `Bearer ${options.token}`)
    .field('title', options.title ?? 'Lâmpada queimada no hall')
    .field('description', options.description ?? 'A lâmpada do hall está queimada há dois dias.')
    .field('categoryId', options.categoryId)
    .field('locationText', options.locationText ?? 'Bloco B, hall');
  if (options.image)
    req.attach('image', PNG_1PX, { filename: 'foto.png', contentType: 'image/png' });
  const res = await req;
  if (res.status !== 201)
    throw new Error(`Falha ao criar ocorrência: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body as { id: string; status: string; [key: string]: unknown };
}

export function changeStatus(token: string, id: string, body: Record<string, unknown>) {
  return api()
    .patch(`/occurrences/${id}/status`)
    .set('Authorization', `Bearer ${token}`)
    .send(body);
}

export async function moveTo(token: string, id: string, path: string[]) {
  for (const status of path) {
    const body: Record<string, unknown> = { status };
    if (status === 'RESOLVIDA') body.solution = 'Problema resolvido';
    if (status === 'CANCELADA') body.note = 'Cancelada no teste';
    const res = await changeStatus(token, id, body);
    if (res.status !== 200)
      throw new Error(`Falha em ${status}: ${res.status} ${JSON.stringify(res.body)}`);
  }
}

export { prisma };
