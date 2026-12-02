import { z } from 'zod';

export const createRatingSchema = z.object({
  score: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional().nullable(),
});

export type CreateRatingDTO = z.infer<typeof createRatingSchema>;
