import { Router } from 'express';
import { currentUser } from '../../shared/auth/middlewares';
import { parseId } from '../../shared/http/params';
import { createRatingSchema } from './rating.schema';
import { ratingService } from './rating.service';

const router = Router({ mergeParams: true });

router.post('/', async (req, res) => {
  const id = parseId((req.params as Record<string, string>).id, 'Ocorrência não encontrada');
  const data = createRatingSchema.parse(req.body);
  res.status(201).json(await ratingService.rate(currentUser(req), id, data));
});

export default router;
