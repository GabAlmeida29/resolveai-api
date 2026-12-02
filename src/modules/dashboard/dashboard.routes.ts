import { Router } from 'express';
import { authenticate, authorize } from '../../shared/auth/middlewares';
import { dashboardQuerySchema } from './dashboard.schema';
import { dashboardService } from './dashboard.service';

const router = Router();

router.get('/summary', authenticate, authorize('GESTOR'), async (req, res) => {
  const query = dashboardQuerySchema.parse(req.query);
  res.json(await dashboardService.summary(query));
});

export default router;
