import { Prisma } from '@prisma/client';
import { AppError } from '../../shared/errors/AppError';
import { authService } from '../../modules/auth/auth.service';
import { userService } from '../../modules/users/user.service';
import { commentService } from '../../modules/comments/comment.service';
import { ratingService } from '../../modules/ratings/rating.service';
import { userRepository } from '../../modules/users/user.repository';
import { commentRepository } from '../../modules/comments/comment.repository';
import { ratingRepository } from '../../modules/ratings/rating.repository';
import { occurrenceService } from '../../modules/occurrences/occurrence.service';
import { hashPassword } from '../../shared/auth/password';
import { verifyToken } from '../../shared/auth/jwt';
import {
  MANAGER_2_ID,
  OCCURRENCE_ID,
  REQUESTER_ID,
  buildOccurrence,
  manager,
  requester,
} from '../helpers/factories';

vi.mock('../../modules/users/user.repository', () => ({
  userRepository: {
    findById: vi.fn(),
    findByEmailWithPassword: vi.fn(),
    existsByEmail: vi.fn(),
    create: vi.fn(),
    findByRole: vi.fn(),
    updateRole: vi.fn(),
  },
}));
vi.mock('../../modules/comments/comment.repository', () => ({
  commentRepository: { findByOccurrence: vi.fn(), create: vi.fn() },
}));
vi.mock('../../modules/ratings/rating.repository', () => ({
  ratingRepository: { findByOccurrence: vi.fn(), create: vi.fn() },
}));
vi.mock('../../modules/occurrences/occurrence.service', () => ({
  occurrenceService: { findAccessible: vi.fn() },
}));

const users = vi.mocked(userRepository);
const findAccessible = vi.mocked(occurrenceService.findAccessible);

async function expectAppError(promise: Promise<unknown>, status: number, code: string) {
  await expect(promise).rejects.toBeInstanceOf(AppError);
  await expect(promise).rejects.toMatchObject({ status, code });
}

beforeEach(() => vi.clearAllMocks());

describe('authService', () => {
  const publicUser = {
    id: REQUESTER_ID,
    name: 'João',
    email: 'joao@test.com',
    role: 'SOLICITANTE' as const,
    createdAt: new Date(),
  };

  it('register cria SOLICITANTE com senha criptografada e devolve token', async () => {
    users.existsByEmail.mockResolvedValue(false);
    users.create.mockResolvedValue(publicUser);
    const session = await authService.register({
      name: 'João',
      email: 'joao@test.com',
      password: '123456',
    });

    const data = users.create.mock.calls[0][0];
    expect(data.role).toBe('SOLICITANTE');
    expect(data.passwordHash).not.toBe('123456');
    expect(verifyToken(session.token)).toMatchObject({ id: REQUESTER_ID, role: 'SOLICITANTE' });
    expect(session.user).not.toHaveProperty('passwordHash');
  });

  it('register com e-mail existente 409 EMAIL_IN_USE', async () => {
    users.existsByEmail.mockResolvedValue(true);
    await expectAppError(
      authService.register({ name: 'João', email: 'joao@test.com', password: '123456' }),
      409,
      'EMAIL_IN_USE',
    );
    expect(users.create).not.toHaveBeenCalled();
  });

  it('login válido devolve token', async () => {
    users.findByEmailWithPassword.mockResolvedValue({
      ...publicUser,
      passwordHash: await hashPassword('123456'),
      updatedAt: new Date(),
    });
    const session = await authService.login({ email: 'joao@test.com', password: '123456' });
    expect(session.user).toEqual({
      id: REQUESTER_ID,
      name: 'João',
      email: 'joao@test.com',
      role: 'SOLICITANTE',
    });
  });

  it('login com senha errada 401', async () => {
    users.findByEmailWithPassword.mockResolvedValue({
      ...publicUser,
      passwordHash: await hashPassword('123456'),
      updatedAt: new Date(),
    });
    await expectAppError(
      authService.login({ email: 'joao@test.com', password: 'errada' }),
      401,
      'UNAUTHORIZED',
    );
  });

  it('login com e-mail inexistente 401 (mesma mensagem)', async () => {
    users.findByEmailWithPassword.mockResolvedValue(null);
    await expect(authService.login({ email: 'x@test.com', password: '123456' })).rejects.toThrow(
      'E-mail ou senha inválidos',
    );
  });

  it('me retorna o usuário', async () => {
    users.findById.mockResolvedValue(publicUser);
    await expect(authService.me(REQUESTER_ID)).resolves.toBe(publicUser);
  });

  it('me com usuário removido 401', async () => {
    users.findById.mockResolvedValue(null);
    await expectAppError(authService.me(REQUESTER_ID), 401, 'UNAUTHORIZED');
  });
});

describe('userService', () => {
  it('lista gestores', async () => {
    users.findByRole.mockResolvedValue([]);
    await userService.listManagers();
    expect(users.findByRole).toHaveBeenCalledWith('GESTOR');
  });

  it('promove usuário', async () => {
    users.findById.mockResolvedValue({ id: REQUESTER_ID } as never);
    await userService.updateRole(manager, REQUESTER_ID, { role: 'GESTOR' });
    expect(users.updateRole).toHaveBeenCalledWith(REQUESTER_ID, 'GESTOR');
  });

  it('não altera o próprio papel', async () => {
    await expectAppError(
      userService.updateRole(manager, manager.id, { role: 'SOLICITANTE' }),
      400,
      'VALIDATION_ERROR',
    );
  });

  it('404 para usuário inexistente', async () => {
    users.findById.mockResolvedValue(null);
    await expectAppError(
      userService.updateRole(manager, MANAGER_2_ID, { role: 'GESTOR' }),
      404,
      'NOT_FOUND',
    );
  });
});

describe('commentService', () => {
  it('lista após validar acesso', async () => {
    findAccessible.mockResolvedValue(buildOccurrence());
    await commentService.list(requester, OCCURRENCE_ID);
    expect(findAccessible).toHaveBeenCalledWith(requester, OCCURRENCE_ID);
    expect(commentRepository.findByOccurrence).toHaveBeenCalledWith(OCCURRENCE_ID);
  });

  it('cria comentário com o autor logado', async () => {
    findAccessible.mockResolvedValue(buildOccurrence({ status: 'RESOLVIDA' }));
    await commentService.create(manager, OCCURRENCE_ID, { content: 'Resolvido' });
    expect(commentRepository.create).toHaveBeenCalledWith({
      occurrenceId: OCCURRENCE_ID,
      authorId: manager.id,
      content: 'Resolvido',
    });
  });

  it('bloqueia comentário em ocorrência cancelada', async () => {
    findAccessible.mockResolvedValue(buildOccurrence({ status: 'CANCELADA' }));
    await expectAppError(
      commentService.create(requester, OCCURRENCE_ID, { content: 'oi' }),
      422,
      'OCCURRENCE_CLOSED',
    );
  });

  it('propaga 404 de acesso', async () => {
    findAccessible.mockRejectedValue(AppError.notFound());
    await expectAppError(
      commentService.create(requester, OCCURRENCE_ID, { content: 'oi' }),
      404,
      'NOT_FOUND',
    );
    expect(commentRepository.create).not.toHaveBeenCalled();
  });
});

describe('ratingService', () => {
  const resolved = buildOccurrence({ status: 'RESOLVIDA' });

  it('dono avalia ocorrência resolvida', async () => {
    findAccessible.mockResolvedValue(resolved);
    vi.mocked(ratingRepository.findByOccurrence).mockResolvedValue(null);
    await ratingService.rate(requester, OCCURRENCE_ID, { score: 4, comment: '  Bom  ' });
    expect(ratingRepository.create).toHaveBeenCalledWith({
      occurrenceId: OCCURRENCE_ID,
      score: 4,
      comment: 'Bom',
    });
  });

  it('comentário vazio vira null', async () => {
    findAccessible.mockResolvedValue(resolved);
    vi.mocked(ratingRepository.findByOccurrence).mockResolvedValue(null);
    await ratingService.rate(requester, OCCURRENCE_ID, { score: 5, comment: '   ' });
    expect(vi.mocked(ratingRepository.create).mock.calls[0][0].comment).toBeNull();
  });

  it('gestor não avalia (403)', async () => {
    findAccessible.mockResolvedValue(resolved);
    await expectAppError(
      ratingService.rate(manager, OCCURRENCE_ID, { score: 5 }),
      403,
      'FORBIDDEN',
    );
  });

  it.each(['ABERTA', 'EM_ANALISE', 'EM_ATENDIMENTO', 'CANCELADA'] as const)(
    'ocorrência %s não pode ser avaliada',
    async (status) => {
      findAccessible.mockResolvedValue(buildOccurrence({ status }));
      await expectAppError(
        ratingService.rate(requester, OCCURRENCE_ID, { score: 5 }),
        422,
        'NOT_RESOLVED',
      );
    },
  );

  it('segunda avaliação 409', async () => {
    findAccessible.mockResolvedValue(resolved);
    vi.mocked(ratingRepository.findByOccurrence).mockResolvedValue({ id: 'r1' } as never);
    await expectAppError(
      ratingService.rate(requester, OCCURRENCE_ID, { score: 5 }),
      409,
      'ALREADY_RATED',
    );
  });

  it('corrida concorrente (P2002) vira 409', async () => {
    findAccessible.mockResolvedValue(resolved);
    vi.mocked(ratingRepository.findByOccurrence).mockResolvedValue(null);
    vi.mocked(ratingRepository.create).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'test' }),
    );
    await expectAppError(
      ratingService.rate(requester, OCCURRENCE_ID, { score: 5 }),
      409,
      'ALREADY_RATED',
    );
  });

  it('outros erros do banco são propagados', async () => {
    findAccessible.mockResolvedValue(resolved);
    vi.mocked(ratingRepository.findByOccurrence).mockResolvedValue(null);
    vi.mocked(ratingRepository.create).mockRejectedValue(new Error('db down'));
    await expect(ratingService.rate(requester, OCCURRENCE_ID, { score: 5 })).rejects.toThrow(
      'db down',
    );
  });
});
