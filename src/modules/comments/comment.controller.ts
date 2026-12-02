import { Request, Response } from 'express';
import { currentUser } from '../../shared/auth/middlewares';
import { parseId } from '../../shared/http/params';
import { createCommentSchema } from './comment.schema';
import { commentService } from './comment.service';

const NOT_FOUND = 'Ocorrência não encontrada';

export const commentController = {
  list: async (req: Request, res: Response) => {
    const id = parseId(req.params.id, NOT_FOUND);
    res.json(await commentService.list(currentUser(req), id));
  },

  create: async (req: Request, res: Response) => {
    const id = parseId(req.params.id, NOT_FOUND);
    const data = createCommentSchema.parse(req.body);
    res.status(201).json(await commentService.create(currentUser(req), id, data));
  },
};
