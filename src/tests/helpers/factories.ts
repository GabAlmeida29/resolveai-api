import type { Occurrence, OccurrenceStatus } from '@prisma/client';
import type { AuthUser } from '../../shared/auth/jwt';

export const MANAGER_ID = '11111111-1111-4111-8111-111111111111';
export const MANAGER_2_ID = '22222222-2222-4222-8222-222222222222';
export const REQUESTER_ID = '33333333-3333-4333-8333-333333333333';
export const OTHER_REQUESTER_ID = '44444444-4444-4444-8444-444444444444';
export const OCCURRENCE_ID = '55555555-5555-4555-8555-555555555555';
export const CATEGORY_ID = '66666666-6666-4666-8666-666666666666';

export const manager: AuthUser = {
  id: MANAGER_ID,
  name: 'Carla Gestora',
  email: 'carla@test.com',
  role: 'GESTOR',
};

export const requester: AuthUser = {
  id: REQUESTER_ID,
  name: 'João Solicitante',
  email: 'joao@test.com',
  role: 'SOLICITANTE',
};

export const otherRequester: AuthUser = {
  id: OTHER_REQUESTER_ID,
  name: 'Ana Solicitante',
  email: 'ana@test.com',
  role: 'SOLICITANTE',
};

export function buildOccurrence(overrides: Partial<Occurrence> = {}): Occurrence {
  const now = new Date('2026-12-01T12:00:00.000Z');
  return {
    id: OCCURRENCE_ID,
    title: 'Lâmpada queimada',
    description: 'Lâmpada do hall queimada há dois dias',
    categoryId: CATEGORY_ID,
    locationText: 'Bloco B, hall',
    latitude: null,
    longitude: null,
    priority: 'MEDIA',
    status: 'ABERTA',
    requesterId: REQUESTER_ID,
    assigneeId: null,
    solution: null,
    resolvedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export function buildDetailRow(
  overrides: Partial<Occurrence> = {},
  extra: Record<string, unknown> = {},
) {
  return {
    ...buildOccurrence(overrides),
    category: { id: CATEGORY_ID, name: 'Iluminação' },
    requester: { id: REQUESTER_ID, name: requester.name },
    assignee: null,
    attachment: null,
    rating: null,
    ...extra,
  };
}

export const ALL_STATUSES: OccurrenceStatus[] = [
  'ABERTA',
  'EM_ANALISE',
  'EM_ATENDIMENTO',
  'RESOLVIDA',
  'CANCELADA',
];
