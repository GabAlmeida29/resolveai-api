import { NextFunction, Request, Response } from 'express';
import type { Role } from '@prisma/client';
import { AppError } from '../errors/AppError';
import { verifyToken } from './jwt';

export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    throw AppError.unauthorized('Token de autenticação ausente');
  }

  try {
    req.user = verifyToken(header.slice('Bearer '.length).trim());
  } catch {
    throw AppError.unauthorized('Token inválido ou expirado');
  }

  next();
}

export function authorize(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw AppError.unauthorized();
    if (!roles.includes(req.user.role)) {
      throw AppError.forbidden(`Acesso permitido apenas para: ${roles.join(', ')}`);
    }
    next();
  };
}

export function currentUser(req: Request) {
  if (!req.user) throw AppError.unauthorized();
  return req.user;
}
