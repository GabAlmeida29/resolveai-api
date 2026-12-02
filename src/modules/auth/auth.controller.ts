import { Request, Response } from 'express';
import { currentUser } from '../../shared/auth/middlewares';
import { authService } from './auth.service';
import { loginSchema, registerSchema } from './auth.schema';

export const authController = {
  register: async (req: Request, res: Response) => {
    const data = registerSchema.parse(req.body);
    res.status(201).json(await authService.register(data));
  },

  login: async (req: Request, res: Response) => {
    const data = loginSchema.parse(req.body);
    res.json(await authService.login(data));
  },

  me: async (req: Request, res: Response) => {
    res.json(await authService.me(currentUser(req).id));
  },
};
