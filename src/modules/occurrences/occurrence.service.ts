import type { Occurrence, Prisma } from '@prisma/client';
import { prisma } from '../../shared/prisma';
import { AppError } from '../../shared/errors/AppError';
import type { AuthUser } from '../../shared/auth/jwt';
import { toPage } from '../../shared/http/pagination';
import { storage } from '../../shared/storage/database.storage';
import type { UploadedImage } from '../../shared/storage/storage.provider';
import { categoryRepository } from '../categories/category.repository';
import { userRepository } from '../users/user.repository';
import { assertTransition, isFinalStatus } from './occurrence-status.policy';
import { occurrenceRepository } from './occurrence.repository';
import { toDetail, toListItem } from './occurrence.mapper';
import type {
  AssignDTO,
  ChangePriorityDTO,
  ChangeStatusDTO,
  CreateOccurrenceDTO,
  ListOccurrencesQuery,
} from './occurrence.schema';

const NOT_FOUND = 'Ocorrência não encontrada';

function canAccess(actor: AuthUser, occurrence: Occurrence) {
  return actor.role === 'GESTOR' || occurrence.requesterId === actor.id;
}

function assertNotClosed(occurrence: Occurrence) {
  if (isFinalStatus(occurrence.status)) {
    throw new AppError(422, 'OCCURRENCE_CLOSED', 'Ocorrência finalizada não pode ser alterada');
  }
}

function buildWhere(actor: AuthUser, query: ListOccurrencesQuery): Prisma.OccurrenceWhereInput {
  return {
    ...(actor.role === 'SOLICITANTE' ? { requesterId: actor.id } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.priority ? { priority: query.priority } : {}),
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(query.assigneeId ? { assigneeId: query.assigneeId } : {}),
    ...(query.q
      ? {
          OR: [
            { title: { contains: query.q, mode: 'insensitive' } },
            { description: { contains: query.q, mode: 'insensitive' } },
            { locationText: { contains: query.q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
}

function buildOrderBy(sort: string): Prisma.OccurrenceOrderByWithRelationInput[] {
  const [field, direction] = sort.split(':') as [string, Prisma.SortOrder];
  const primary = { [field]: direction } as Prisma.OccurrenceOrderByWithRelationInput;
  return field === 'createdAt' ? [primary] : [primary, { createdAt: 'desc' }];
}

export const occurrenceService = {
  async findAccessible(actor: AuthUser, id: string) {
    const occurrence = await occurrenceRepository.findById(id);
    if (!occurrence || !canAccess(actor, occurrence)) throw AppError.notFound(NOT_FOUND);
    return occurrence;
  },

  async getDetail(actor: AuthUser, id: string) {
    const row = await occurrenceRepository.findDetail(id);
    if (!row || !canAccess(actor, row)) throw AppError.notFound(NOT_FOUND);
    return toDetail(row, actor);
  },

  async list(actor: AuthUser, query: ListOccurrencesQuery) {
    const { rows, total } = await occurrenceRepository.list(
      buildWhere(actor, query),
      buildOrderBy(query.sort),
      (query.page - 1) * query.size,
      query.size,
    );
    return toPage(rows.map(toListItem), total, query);
  },

  async create(actor: AuthUser, data: CreateOccurrenceDTO, image?: UploadedImage) {
    const category = await categoryRepository.findActiveById(data.categoryId);
    if (!category) throw new AppError(422, 'INVALID_CATEGORY', 'Categoria inválida ou inativa');

    const occurrence = await prisma.$transaction(async (tx) => {
      const created = await occurrenceRepository.create({ ...data, requesterId: actor.id }, tx);
      await occurrenceRepository.createHistory(
        { occurrenceId: created.id, fromStatus: null, toStatus: 'ABERTA', changedById: actor.id },
        tx,
      );
      if (image) await storage.save(created.id, image, tx);
      return created;
    });

    return this.getDetail(actor, occurrence.id);
  },

  async getImage(actor: AuthUser, id: string) {
    await this.findAccessible(actor, id);
    const image = await storage.get(id);
    if (!image) throw AppError.notFound('Ocorrência sem imagem');
    return image;
  },

  async changeStatus(actor: AuthUser, id: string, dto: ChangeStatusDTO) {
    const occurrence = await this.findAccessible(actor, id);
    const from = occurrence.status;
    const to = dto.status;

    assertTransition(
      from,
      to,
      { role: actor.role, isOwner: occurrence.requesterId === actor.id },
      dto,
    );

    const data: Prisma.OccurrenceUncheckedUpdateManyInput = {};
    if (from === 'ABERTA' && to === 'EM_ANALISE' && !occurrence.assigneeId) {
      data.assigneeId = actor.id;
    }
    if (to === 'RESOLVIDA') {
      data.solution = dto.solution!.trim();
      data.resolvedAt = new Date();
    }

    const changed = await prisma.$transaction((tx) =>
      occurrenceRepository.changeStatus(
        { id, from, to, changedById: actor.id, note: dto.note?.trim() || null, data },
        tx,
      ),
    );
    if (!changed) {
      throw new AppError(
        409,
        'CONFLICT',
        'A ocorrência foi alterada por outro usuário. Atualize a tela e tente novamente',
      );
    }

    return this.getDetail(actor, id);
  },

  async changePriority(actor: AuthUser, id: string, { priority }: ChangePriorityDTO) {
    const occurrence = await this.findAccessible(actor, id);
    assertNotClosed(occurrence);
    await occurrenceRepository.update(id, { priority });
    return this.getDetail(actor, id);
  },

  async assign(actor: AuthUser, id: string, { assigneeId }: AssignDTO) {
    const occurrence = await this.findAccessible(actor, id);
    assertNotClosed(occurrence);
    if (assigneeId) {
      const assignee = await userRepository.findById(assigneeId);
      if (!assignee || assignee.role !== 'GESTOR') {
        throw new AppError(422, 'INVALID_ASSIGNEE', 'O responsável deve ser um gestor');
      }
    }
    await occurrenceRepository.update(id, { assigneeId });
    return this.getDetail(actor, id);
  },

  async history(actor: AuthUser, id: string) {
    await this.findAccessible(actor, id);
    return occurrenceRepository.findHistory(id);
  },
};
