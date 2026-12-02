import type { Prisma } from '@prisma/client';
import { AppError } from '../../shared/errors/AppError';
import { occurrenceService } from '../../modules/occurrences/occurrence.service';
import { occurrenceRepository } from '../../modules/occurrences/occurrence.repository';
import { categoryRepository } from '../../modules/categories/category.repository';
import { userRepository } from '../../modules/users/user.repository';
import { storage } from '../../shared/storage/database.storage';
import { prisma } from '../../shared/prisma';
import {
  CATEGORY_ID,
  MANAGER_2_ID,
  OCCURRENCE_ID,
  REQUESTER_ID,
  buildDetailRow,
  buildOccurrence,
  manager,
  otherRequester,
  requester,
} from '../helpers/factories';

const tx = { tx: true } as unknown as Prisma.TransactionClient;

vi.mock('../../shared/prisma', () => ({
  prisma: { $transaction: vi.fn((callback: (client: unknown) => unknown) => callback(tx)) },
}));
vi.mock('../../shared/storage/database.storage', () => ({
  storage: { save: vi.fn(), get: vi.fn() },
}));
vi.mock('../../modules/categories/category.repository', () => ({
  categoryRepository: { findActiveById: vi.fn() },
}));
vi.mock('../../modules/users/user.repository', () => ({
  userRepository: { findById: vi.fn() },
}));
vi.mock('../../modules/occurrences/occurrence.repository', () => ({
  occurrenceRepository: {
    findById: vi.fn(),
    findDetail: vi.fn(),
    list: vi.fn(),
    create: vi.fn(),
    createHistory: vi.fn(),
    changeStatus: vi.fn(),
    update: vi.fn(),
    findHistory: vi.fn(),
  },
}));

const repo = vi.mocked(occurrenceRepository);

async function expectAppError(promise: Promise<unknown>, status: number, code: string) {
  const error = await promise.then(
    () => {
      throw new Error('Era esperado AppError');
    },
    (err: unknown) => err,
  );
  expect(error).toBeInstanceOf(AppError);
  expect(error).toMatchObject({ status, code });
}

beforeEach(() => {
  vi.clearAllMocks();
  repo.findDetail.mockResolvedValue(buildDetailRow() as never);
});

describe('occurrenceService.findAccessible', () => {
  it('retorna para o gestor qualquer ocorrência', async () => {
    repo.findById.mockResolvedValue(buildOccurrence());
    await expect(occurrenceService.findAccessible(manager, OCCURRENCE_ID)).resolves.toMatchObject({
      id: OCCURRENCE_ID,
    });
  });

  it('retorna para o dono', async () => {
    repo.findById.mockResolvedValue(buildOccurrence());
    await expect(occurrenceService.findAccessible(requester, OCCURRENCE_ID)).resolves.toBeTruthy();
  });

  it('esconde de outro solicitante com 404', async () => {
    repo.findById.mockResolvedValue(buildOccurrence());
    await expectAppError(
      occurrenceService.findAccessible(otherRequester, OCCURRENCE_ID),
      404,
      'NOT_FOUND',
    );
  });

  it('404 quando não existe', async () => {
    repo.findById.mockResolvedValue(null);
    await expectAppError(
      occurrenceService.findAccessible(manager, OCCURRENCE_ID),
      404,
      'NOT_FOUND',
    );
  });
});

describe('occurrenceService.getDetail', () => {
  it('404 para outro solicitante', async () => {
    await expectAppError(
      occurrenceService.getDetail(otherRequester, OCCURRENCE_ID),
      404,
      'NOT_FOUND',
    );
  });

  it('404 quando não existe', async () => {
    repo.findDetail.mockResolvedValue(null);
    await expectAppError(occurrenceService.getDetail(manager, OCCURRENCE_ID), 404, 'NOT_FOUND');
  });

  it('inclui permissões do usuário logado', async () => {
    const detail = await occurrenceService.getDetail(requester, OCCURRENCE_ID);
    expect(detail.permissions.allowedTransitions).toEqual(['CANCELADA']);
    expect(detail.permissions.canManage).toBe(false);
  });
});

describe('occurrenceService.list', () => {
  const baseQuery = { page: 2, size: 5, sort: 'createdAt:desc' };

  beforeEach(() => {
    repo.list.mockResolvedValue({ rows: [buildDetailRow()] as never, total: 11 });
  });

  it('força o filtro pelo solicitante logado', async () => {
    await occurrenceService.list(requester, baseQuery);
    const [where, , skip, take] = repo.list.mock.calls[0];
    expect(where).toEqual({ requesterId: REQUESTER_ID });
    expect(skip).toBe(5);
    expect(take).toBe(5);
  });

  it('gestor sem filtros vê tudo', async () => {
    await occurrenceService.list(manager, baseQuery);
    expect(repo.list.mock.calls[0][0]).toEqual({});
  });

  it('monta todos os filtros e a busca textual', async () => {
    await occurrenceService.list(manager, {
      ...baseQuery,
      status: 'EM_ANALISE',
      priority: 'ALTA',
      categoryId: CATEGORY_ID,
      assigneeId: MANAGER_2_ID,
      q: 'lâmpada',
    });
    const where = repo.list.mock.calls[0][0];
    expect(where).toMatchObject({
      status: 'EM_ANALISE',
      priority: 'ALTA',
      categoryId: CATEGORY_ID,
      assigneeId: MANAGER_2_ID,
    });
    expect(where.OR).toHaveLength(3);
  });

  it('ordena por createdAt sem desempate', async () => {
    await occurrenceService.list(manager, baseQuery);
    expect(repo.list.mock.calls[0][1]).toEqual([{ createdAt: 'desc' }]);
  });

  it('usa createdAt como desempate de outros campos', async () => {
    await occurrenceService.list(manager, { ...baseQuery, sort: 'priority:asc' });
    expect(repo.list.mock.calls[0][1]).toEqual([{ priority: 'asc' }, { createdAt: 'desc' }]);
  });

  it('retorna página com meta', async () => {
    const page = await occurrenceService.list(manager, baseQuery);
    expect(page.meta).toEqual({ page: 2, size: 5, total: 11, totalPages: 3 });
    expect(page.data[0]).toMatchObject({ id: OCCURRENCE_ID, hasImage: false });
  });
});

describe('occurrenceService.create', () => {
  const dto = {
    title: 'Lâmpada queimada',
    description: 'Lâmpada do hall queimada',
    categoryId: CATEGORY_ID,
    locationText: 'Hall',
  };
  const image = {
    originalname: 'a.png',
    mimetype: 'image/png',
    size: 3,
    buffer: Buffer.from('abc'),
  };

  beforeEach(() => {
    vi.mocked(categoryRepository.findActiveById).mockResolvedValue({ id: CATEGORY_ID } as never);
    repo.create.mockResolvedValue(buildOccurrence());
  });

  it('rejeita categoria inexistente ou inativa', async () => {
    vi.mocked(categoryRepository.findActiveById).mockResolvedValue(null);
    await expectAppError(occurrenceService.create(requester, dto), 422, 'INVALID_CATEGORY');
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('cria ocorrência e histórico inicial na mesma transação', async () => {
    await occurrenceService.create(requester, dto);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(repo.create).toHaveBeenCalledWith({ ...dto, requesterId: REQUESTER_ID }, tx);
    expect(repo.createHistory).toHaveBeenCalledWith(
      {
        occurrenceId: OCCURRENCE_ID,
        fromStatus: null,
        toStatus: 'ABERTA',
        changedById: REQUESTER_ID,
      },
      tx,
    );
    expect(storage.save).not.toHaveBeenCalled();
  });

  it('salva a imagem dentro da transação', async () => {
    await occurrenceService.create(requester, dto, image);
    expect(storage.save).toHaveBeenCalledWith(OCCURRENCE_ID, image, tx);
  });
});

describe('occurrenceService.getImage', () => {
  it('retorna a imagem armazenada', async () => {
    repo.findById.mockResolvedValue(buildOccurrence());
    const stored = {
      fileName: 'a.png',
      mimeType: 'image/png',
      sizeBytes: 3,
      data: Buffer.from('abc'),
    };
    vi.mocked(storage.get).mockResolvedValue(stored);
    await expect(occurrenceService.getImage(requester, OCCURRENCE_ID)).resolves.toBe(stored);
  });

  it('404 quando não há imagem', async () => {
    repo.findById.mockResolvedValue(buildOccurrence());
    vi.mocked(storage.get).mockResolvedValue(null);
    await expectAppError(occurrenceService.getImage(requester, OCCURRENCE_ID), 404, 'NOT_FOUND');
  });
});

describe('occurrenceService.changeStatus', () => {
  beforeEach(() => repo.changeStatus.mockResolvedValue(true));

  it('ABERTA → EM_ANALISE atribui o gestor quando não há responsável', async () => {
    repo.findById.mockResolvedValue(buildOccurrence());
    await occurrenceService.changeStatus(manager, OCCURRENCE_ID, {
      status: 'EM_ANALISE',
      note: ' Verificando ',
    });
    expect(repo.changeStatus).toHaveBeenCalledWith(
      {
        id: OCCURRENCE_ID,
        from: 'ABERTA',
        to: 'EM_ANALISE',
        changedById: manager.id,
        note: 'Verificando',
        data: { assigneeId: manager.id },
      },
      tx,
    );
  });

  it('mantém o responsável existente', async () => {
    repo.findById.mockResolvedValue(buildOccurrence({ assigneeId: MANAGER_2_ID }));
    await occurrenceService.changeStatus(manager, OCCURRENCE_ID, { status: 'EM_ANALISE' });
    expect(repo.changeStatus.mock.calls[0][0].data).toEqual({});
    expect(repo.changeStatus.mock.calls[0][0].note).toBeNull();
  });

  it('RESOLVIDA grava solução e resolvedAt', async () => {
    repo.findById.mockResolvedValue(buildOccurrence({ status: 'EM_ATENDIMENTO' }));
    await occurrenceService.changeStatus(manager, OCCURRENCE_ID, {
      status: 'RESOLVIDA',
      solution: '  Troca da lâmpada ',
    });
    const { data } = repo.changeStatus.mock.calls[0][0];
    expect(data.solution).toBe('Troca da lâmpada');
    expect(data.resolvedAt).toBeInstanceOf(Date);
  });

  it('409 quando outro usuário alterou antes', async () => {
    repo.findById.mockResolvedValue(buildOccurrence());
    repo.changeStatus.mockResolvedValue(false);
    await expectAppError(
      occurrenceService.changeStatus(manager, OCCURRENCE_ID, { status: 'EM_ANALISE' }),
      409,
      'CONFLICT',
    );
  });

  it('não grava nada em transição inválida', async () => {
    repo.findById.mockResolvedValue(buildOccurrence());
    await expectAppError(
      occurrenceService.changeStatus(manager, OCCURRENCE_ID, {
        status: 'RESOLVIDA',
        solution: 'x',
      }),
      422,
      'INVALID_TRANSITION',
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('solicitante dono cancela com observação', async () => {
    repo.findById.mockResolvedValue(buildOccurrence());
    await occurrenceService.changeStatus(requester, OCCURRENCE_ID, {
      status: 'CANCELADA',
      note: 'Duplicada',
    });
    expect(repo.changeStatus.mock.calls[0][0]).toMatchObject({
      to: 'CANCELADA',
      changedById: REQUESTER_ID,
    });
  });

  it('outro solicitante recebe 404', async () => {
    repo.findById.mockResolvedValue(buildOccurrence());
    await expectAppError(
      occurrenceService.changeStatus(otherRequester, OCCURRENCE_ID, {
        status: 'CANCELADA',
        note: 'x',
      }),
      404,
      'NOT_FOUND',
    );
  });
});

describe('occurrenceService.changePriority', () => {
  it('atualiza a prioridade', async () => {
    repo.findById.mockResolvedValue(buildOccurrence());
    await occurrenceService.changePriority(manager, OCCURRENCE_ID, { priority: 'URGENTE' });
    expect(repo.update).toHaveBeenCalledWith(OCCURRENCE_ID, { priority: 'URGENTE' });
  });

  it.each(['RESOLVIDA', 'CANCELADA'] as const)('bloqueia ocorrência %s', async (status) => {
    repo.findById.mockResolvedValue(buildOccurrence({ status }));
    await expectAppError(
      occurrenceService.changePriority(manager, OCCURRENCE_ID, { priority: 'ALTA' }),
      422,
      'OCCURRENCE_CLOSED',
    );
    expect(repo.update).not.toHaveBeenCalled();
  });
});

describe('occurrenceService.assign', () => {
  beforeEach(() => repo.findById.mockResolvedValue(buildOccurrence()));

  it('atribui um gestor', async () => {
    vi.mocked(userRepository.findById).mockResolvedValue({
      id: MANAGER_2_ID,
      role: 'GESTOR',
    } as never);
    await occurrenceService.assign(manager, OCCURRENCE_ID, { assigneeId: MANAGER_2_ID });
    expect(repo.update).toHaveBeenCalledWith(OCCURRENCE_ID, { assigneeId: MANAGER_2_ID });
  });

  it('remove o responsável com null', async () => {
    await occurrenceService.assign(manager, OCCURRENCE_ID, { assigneeId: null });
    expect(userRepository.findById).not.toHaveBeenCalled();
    expect(repo.update).toHaveBeenCalledWith(OCCURRENCE_ID, { assigneeId: null });
  });

  it('rejeita solicitante como responsável', async () => {
    vi.mocked(userRepository.findById).mockResolvedValue({
      id: REQUESTER_ID,
      role: 'SOLICITANTE',
    } as never);
    await expectAppError(
      occurrenceService.assign(manager, OCCURRENCE_ID, { assigneeId: REQUESTER_ID }),
      422,
      'INVALID_ASSIGNEE',
    );
  });

  it('rejeita usuário inexistente', async () => {
    vi.mocked(userRepository.findById).mockResolvedValue(null);
    await expectAppError(
      occurrenceService.assign(manager, OCCURRENCE_ID, { assigneeId: MANAGER_2_ID }),
      422,
      'INVALID_ASSIGNEE',
    );
  });

  it('bloqueia ocorrência finalizada', async () => {
    repo.findById.mockResolvedValue(buildOccurrence({ status: 'RESOLVIDA' }));
    await expectAppError(
      occurrenceService.assign(manager, OCCURRENCE_ID, { assigneeId: null }),
      422,
      'OCCURRENCE_CLOSED',
    );
  });
});

describe('occurrenceService.history', () => {
  it('valida acesso antes de listar', async () => {
    repo.findById.mockResolvedValue(buildOccurrence());
    repo.findHistory.mockResolvedValue([]);
    await occurrenceService.history(requester, OCCURRENCE_ID);
    expect(repo.findHistory).toHaveBeenCalledWith(OCCURRENCE_ID);
  });

  it('404 para outro solicitante', async () => {
    repo.findById.mockResolvedValue(buildOccurrence());
    await expectAppError(
      occurrenceService.history(otherRequester, OCCURRENCE_ID),
      404,
      'NOT_FOUND',
    );
    expect(repo.findHistory).not.toHaveBeenCalled();
  });
});
