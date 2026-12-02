import { Request, Response } from 'express';
import { currentUser } from '../../shared/auth/middlewares';
import { parseId } from '../../shared/http/params';
import { updateRoleSchema } from './user.schema';
import { userService } from './user.service';

export const userController = {
  listManagers: async (_req: Request, res: Response) => {
    res.json(await userService.listManagers());
  },

  updateRole: async (req: Request, res: Response) => {
    const id = parseId(req.params.id, 'Usuário não encontrado');
    const data = updateRoleSchema.parse(req.body);
    res.json(await userService.updateRole(currentUser(req), id, data));
  },
};
