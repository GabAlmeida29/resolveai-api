import type { OccurrenceStatus, Role } from '@prisma/client';
import { AppError } from '../../shared/errors/AppError';

export interface TransitionActor {
  role: Role;
  isOwner: boolean;
}

export interface TransitionPayload {
  note?: string | null;
  solution?: string | null;
}

export const TRANSITIONS: Record<OccurrenceStatus, readonly OccurrenceStatus[]> = {
  ABERTA: ['EM_ANALISE', 'CANCELADA'],
  EM_ANALISE: ['EM_ATENDIMENTO', 'CANCELADA'],
  EM_ATENDIMENTO: ['RESOLVIDA', 'CANCELADA'],
  RESOLVIDA: [],
  CANCELADA: [],
};

export const FINAL_STATUSES: readonly OccurrenceStatus[] = ['RESOLVIDA', 'CANCELADA'];

export const OPEN_STATUSES: readonly OccurrenceStatus[] = [
  'ABERTA',
  'EM_ANALISE',
  'EM_ATENDIMENTO',
];

export function isFinalStatus(status: OccurrenceStatus) {
  return FINAL_STATUSES.includes(status);
}

export function isValidTransition(from: OccurrenceStatus, to: OccurrenceStatus) {
  return TRANSITIONS[from].includes(to);
}

export function canPerformTransition(
  from: OccurrenceStatus,
  to: OccurrenceStatus,
  actor: TransitionActor,
) {
  if (!isValidTransition(from, to)) return false;
  if (actor.role === 'GESTOR') return true;
  return actor.isOwner && from === 'ABERTA' && to === 'CANCELADA';
}

export function allowedTransitions(from: OccurrenceStatus, actor: TransitionActor) {
  return TRANSITIONS[from].filter((to) => canPerformTransition(from, to, actor));
}

export function assertTransition(
  from: OccurrenceStatus,
  to: OccurrenceStatus,
  actor: TransitionActor,
  payload: TransitionPayload = {},
) {
  if (!isValidTransition(from, to)) {
    throw new AppError(422, 'INVALID_TRANSITION', `Transição de ${from} para ${to} não permitida`, {
      from,
      to,
      allowed: TRANSITIONS[from],
    });
  }

  if (!canPerformTransition(from, to, actor)) {
    throw AppError.forbidden('Seu perfil não pode realizar esta mudança de status');
  }

  if (to === 'CANCELADA' && !payload.note?.trim()) {
    throw AppError.badRequest('Informe a observação do cancelamento', [
      { path: 'note', message: 'Obrigatório ao cancelar' },
    ]);
  }

  if (to === 'RESOLVIDA' && !payload.solution?.trim()) {
    throw AppError.badRequest('Informe a solução aplicada', [
      { path: 'solution', message: 'Obrigatório ao resolver' },
    ]);
  }
}
