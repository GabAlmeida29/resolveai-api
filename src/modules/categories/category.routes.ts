import { Router } from 'express';
import { authenticate } from '../../shared/auth/middlewares';
import { categoryRepository } from './category.repository';

const router = Router();

router.get('/', authenticate, async (_req, res) => {
  res.json(await categoryRepository.findActive());
});

export default router;
