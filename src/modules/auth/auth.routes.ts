import { Router } from 'express';
import { authenticate } from '../../shared/auth/middlewares';
import { authController } from './auth.controller';

const router = Router();

router.post('/register', authController.register);
router.post('/login', authController.login);
router.get('/me', authenticate, authController.me);

export default router;
