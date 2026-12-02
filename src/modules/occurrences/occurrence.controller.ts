import { Request, Response } from 'express';
import { currentUser } from '../../shared/auth/middlewares';
import { parseId } from '../../shared/http/params';
import { occurrenceService } from './occurrence.service';
import {
  assignSchema,
  changePrioritySchema,
  changeStatusSchema,
  createOccurrenceSchema,
  listOccurrencesSchema,
} from './occurrence.schema';

const NOT_FOUND = 'Ocorrência não encontrada';

export const occurrenceController = {
  create: async (req: Request, res: Response) => {
    const data = createOccurrenceSchema.parse(req.body);
    res.status(201).json(await occurrenceService.create(currentUser(req), data, req.file));
  },

  list: async (req: Request, res: Response) => {
    const query = listOccurrencesSchema.parse(req.query);
    res.json(await occurrenceService.list(currentUser(req), query));
  },

  getById: async (req: Request, res: Response) => {
    const id = parseId(req.params.id, NOT_FOUND);
    res.json(await occurrenceService.getDetail(currentUser(req), id));
  },

  getImage: async (req: Request, res: Response) => {
    const id = parseId(req.params.id, NOT_FOUND);
    const image = await occurrenceService.getImage(currentUser(req), id);
    res
      .set({
        'Content-Type': image.mimeType,
        'Content-Length': String(image.sizeBytes),
        'Cache-Control': 'private, max-age=300',
      })
      .send(image.data);
  },

  changeStatus: async (req: Request, res: Response) => {
    const id = parseId(req.params.id, NOT_FOUND);
    const data = changeStatusSchema.parse(req.body);
    res.json(await occurrenceService.changeStatus(currentUser(req), id, data));
  },

  changePriority: async (req: Request, res: Response) => {
    const id = parseId(req.params.id, NOT_FOUND);
    const data = changePrioritySchema.parse(req.body);
    res.json(await occurrenceService.changePriority(currentUser(req), id, data));
  },

  assign: async (req: Request, res: Response) => {
    const id = parseId(req.params.id, NOT_FOUND);
    const data = assignSchema.parse(req.body);
    res.json(await occurrenceService.assign(currentUser(req), id, data));
  },

  history: async (req: Request, res: Response) => {
    const id = parseId(req.params.id, NOT_FOUND);
    res.json(await occurrenceService.history(currentUser(req), id));
  },
};
