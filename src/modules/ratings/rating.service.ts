import { Prisma } from '@prisma/client';
import { AppError } from '../../shared/errors/AppError';
import type { AuthUser } from '../../shared/auth/jwt';
import { occurrenceService } from '../occurrences/occurrence.service';
import { ratingRepository } from './rating.repository';
import type { CreateRatingDTO } from './rating.schema';

const alreadyRated = () => new AppError(409, 'ALREADY_RATED', 'Ocorrência já avaliada');

export const ratingService = {
  async rate(actor: AuthUser, occurrenceId: string, { score, comment }: CreateRatingDTO) {
    const occurrence = await occurrenceService.findAccessible(actor, occurrenceId);
    if (occurrence.requesterId !== actor.id) {
      throw AppError.forbidden('Apenas o solicitante pode avaliar a resolução');
    }
    if (occurrence.status !== 'RESOLVIDA') {
      throw new AppError(422, 'NOT_RESOLVED', 'Só é possível avaliar ocorrências resolvidas');
    }
    if (await ratingRepository.findByOccurrence(occurrenceId)) throw alreadyRated();

    try {
      return await ratingRepository.create({
        occurrenceId,
        score,
        comment: comment?.trim() || null,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw alreadyRated();
      }
      throw error;
    }
  },
};
