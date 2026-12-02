import { AppError } from '../../shared/errors/AppError';
import type { AuthUser } from '../../shared/auth/jwt';
import { occurrenceService } from '../occurrences/occurrence.service';
import { commentRepository } from './comment.repository';
import type { CreateCommentDTO } from './comment.schema';

export const commentService = {
  async list(actor: AuthUser, occurrenceId: string) {
    await occurrenceService.findAccessible(actor, occurrenceId);
    return commentRepository.findByOccurrence(occurrenceId);
  },

  async create(actor: AuthUser, occurrenceId: string, { content }: CreateCommentDTO) {
    const occurrence = await occurrenceService.findAccessible(actor, occurrenceId);
    if (occurrence.status === 'CANCELADA') {
      throw new AppError(
        422,
        'OCCURRENCE_CLOSED',
        'Não é possível comentar em ocorrência cancelada',
      );
    }
    return commentRepository.create({ occurrenceId, authorId: actor.id, content });
  },
};
