import { NextFunction, Request, Response } from 'express';
import { MulterError } from 'multer';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { AppError } from './AppError';
import { logger } from '../logger';

function send(
  res: Response,
  status: number,
  code: string,
  message: string,
  details: unknown = null,
) {
  return res.status(status).json({ error: { code, message, details } });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    return send(res, 400, 'VALIDATION_ERROR', 'Dados inválidos', details);
  }

  if (err instanceof AppError) {
    return send(res, err.status, err.code, err.message, err.details);
  }

  if (err instanceof MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return send(res, 413, 'FILE_TOO_LARGE', 'Imagem excede o tamanho máximo permitido');
    }
    return send(res, 400, 'VALIDATION_ERROR', `Upload inválido: ${err.message}`);
  }

  if (err instanceof SyntaxError && 'body' in err) {
    return send(res, 400, 'INVALID_JSON', 'JSON malformado');
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    return send(res, 409, 'CONFLICT', 'Registro duplicado');
  }

  logger.error({ err, reqId: req.id }, 'Erro não tratado');
  return send(res, 500, 'INTERNAL_ERROR', 'Erro interno do servidor');
}
