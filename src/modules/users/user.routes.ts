import { Router } from 'express';
import { authenticate, authorize } from '../../shared/auth/middlewares';
import { userController } from './user.controller';

const router = Router();

router.use(authenticate, authorize('GESTOR'));
router.get('/managers', userController.listManagers);
router.patch('/:id/role', userController.updateRole);

export default router;
