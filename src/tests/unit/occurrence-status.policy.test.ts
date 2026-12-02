import type { OccurrenceStatus } from '@prisma/client';
import { AppError } from '../../shared/errors/AppError';
import {
  TRANSITIONS,
  allowedTransitions,
  assertTransition,
  canPerformTransition,
  isFinalStatus,
  isValidTransition,
} from '../../modules/occurrences/occurrence-status.policy';
import { ALL_STATUSES } from '../helpers/factories';

const gestor = { role: 'GESTOR' as const, isOwner: false };
const owner = { role: 'SOLICITANTE' as const, isOwner: true };
const stranger = { role: 'SOLICITANTE' as const, isOwner: false };

const VALID: [OccurrenceStatus, OccurrenceStatus][] = [
  ['ABERTA', 'EM_ANALISE'],
  ['ABERTA', 'CANCELADA'],
  ['EM_ANALISE', 'EM_ATENDIMENTO'],
  ['EM_ANALISE', 'CANCELADA'],
  ['EM_ATENDIMENTO', 'RESOLVIDA'],
  ['EM_ATENDIMENTO', 'CANCELADA'],
];

const INVALID = ALL_STATUSES.flatMap((from) =>
  ALL_STATUSES.map((to) => [from, to] as const),
).filter(([from, to]) => !VALID.some(([f, t]) => f === from && t === to));

function catchError(fn: () => void) {
  try {
    fn();
  } catch (error) {
    return error as AppError;
  }
  throw new Error('Era esperado um erro');
}

describe('OccurrenceStatusPolicy', () => {
  it('declara exatamente as 6 transições do fluxo', () => {
    const declared = Object.entries(TRANSITIONS).flatMap(([from, tos]) =>
      tos.map((to) => `${from}>${to}`),
    );
    expect(declared.sort()).toEqual(VALID.map(([f, t]) => `${f}>${t}`).sort());
  });

  it.each(['RESOLVIDA', 'CANCELADA'] as const)('%s é estado final', (status) => {
    expect(isFinalStatus(status)).toBe(true);
    expect(TRANSITIONS[status]).toHaveLength(0);
  });

  it.each(['ABERTA', 'EM_ANALISE', 'EM_ATENDIMENTO'] as const)(
    '%s não é estado final',
    (status) => {
      expect(isFinalStatus(status)).toBe(false);
    },
  );

  describe.each(VALID)('transição válida %s → %s', (from, to) => {
    it('é reconhecida como válida', () => {
      expect(isValidTransition(from, to)).toBe(true);
    });

    it('gestor pode executar', () => {
      expect(canPerformTransition(from, to, gestor)).toBe(true);
    });

    it('solicitante que não é dono nunca pode executar', () => {
      expect(canPerformTransition(from, to, stranger)).toBe(false);
    });
  });

  it.each(INVALID)('rejeita %s → %s com 422 INVALID_TRANSITION', (from, to) => {
    expect(isValidTransition(from, to)).toBe(false);
    const error = catchError(() =>
      assertTransition(from, to, gestor, { note: 'x', solution: 'x' }),
    );
    expect(error.status).toBe(422);
    expect(error.code).toBe('INVALID_TRANSITION');
    expect(error.details).toMatchObject({ from, to });
  });

  describe('solicitante dono', () => {
    it('pode cancelar enquanto ABERTA', () => {
      expect(canPerformTransition('ABERTA', 'CANCELADA', owner)).toBe(true);
      expect(() =>
        assertTransition('ABERTA', 'CANCELADA', owner, { note: 'Duplicada' }),
      ).not.toThrow();
    });

    it.each([
      ['ABERTA', 'EM_ANALISE'],
      ['EM_ANALISE', 'CANCELADA'],
      ['EM_ANALISE', 'EM_ATENDIMENTO'],
      ['EM_ATENDIMENTO', 'CANCELADA'],
      ['EM_ATENDIMENTO', 'RESOLVIDA'],
    ] as const)('não pode %s → %s (403)', (from, to) => {
      const error = catchError(() =>
        assertTransition(from, to, owner, { note: 'x', solution: 'x' }),
      );
      expect(error.status).toBe(403);
      expect(error.code).toBe('FORBIDDEN');
    });
  });

  describe('campos obrigatórios', () => {
    it.each([undefined, null, '', '   '])('cancelar exige observação (note=%j)', (note) => {
      const error = catchError(() => assertTransition('EM_ANALISE', 'CANCELADA', gestor, { note }));
      expect(error.status).toBe(400);
      expect(error.details).toEqual([{ path: 'note', message: 'Obrigatório ao cancelar' }]);
    });

    it.each([undefined, null, '', '   '])('resolver exige solução (solution=%j)', (solution) => {
      const error = catchError(() =>
        assertTransition('EM_ATENDIMENTO', 'RESOLVIDA', gestor, { solution }),
      );
      expect(error.status).toBe(400);
      expect(error.details).toEqual([{ path: 'solution', message: 'Obrigatório ao resolver' }]);
    });

    it('outras transições não exigem observação', () => {
      expect(() => assertTransition('ABERTA', 'EM_ANALISE', gestor)).not.toThrow();
      expect(() => assertTransition('EM_ANALISE', 'EM_ATENDIMENTO', gestor)).not.toThrow();
    });
  });

  describe('allowedTransitions', () => {
    it.each([
      ['ABERTA', gestor, ['EM_ANALISE', 'CANCELADA']],
      ['ABERTA', owner, ['CANCELADA']],
      ['ABERTA', stranger, []],
      ['EM_ANALISE', gestor, ['EM_ATENDIMENTO', 'CANCELADA']],
      ['EM_ANALISE', owner, []],
      ['EM_ATENDIMENTO', gestor, ['RESOLVIDA', 'CANCELADA']],
      ['RESOLVIDA', gestor, []],
      ['CANCELADA', gestor, []],
    ] as const)('%s para %o → %j', (from, actor, expected) => {
      expect(allowedTransitions(from, actor)).toEqual(expected);
    });
  });
});
