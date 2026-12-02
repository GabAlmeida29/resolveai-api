import { z } from 'zod';
import { AppError } from '../errors/AppError';

const uuid = z.string().uuid();

export function parseId(value: unknown, message = 'Recurso não encontrado') {
  const result = uuid.safeParse(value);
  if (!result.success) throw AppError.notFound(message);
  return result.data;
}
