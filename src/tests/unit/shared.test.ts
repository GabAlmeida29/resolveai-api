import type { NextFunction, Request, Response } from 'express';
import { MulterError } from 'multer';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import { AppError } from '../../shared/errors/AppError';
import { errorHandler } from '../../shared/errors/errorHandler';
import { authenticate, authorize, currentUser } from '../../shared/auth/middlewares';
import { signToken, verifyToken } from '../../shared/auth/jwt';
import { comparePassword, hashPassword } from '../../shared/auth/password';
import { paginationSchema, toPage } from '../../shared/http/pagination';
import { parseId } from '../../shared/http/params';
import { imageUpload } from '../../shared/http/upload';
import { logger } from '../../shared/logger';
import { OCCURRENCE_ID, manager, requester } from '../helpers/factories';

function mockResponse() {
  const res = { status: vi.fn(), json: vi.fn() } as unknown as Response & {
    status: ReturnType<typeof vi.fn>;
    json: ReturnType<typeof vi.fn>;
  };
  res.status.mockReturnValue(res);
  return res;
}

const req = (headers: Record<string, string> = {}, user?: unknown) =>
  ({ headers, user, id: 'req-1' }) as unknown as Request;

describe('errorHandler', () => {
  const next = vi.fn() as NextFunction;

  it('ZodError → 400 VALIDATION_ERROR com detalhes', () => {
    const res = mockResponse();
    const result = z.object({ title: z.string().min(5) }).safeParse({ title: 'x' });
    errorHandler(result.error, req(), res, next);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json.mock.calls[0][0].error).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: [{ path: 'title' }],
    });
  });

  it('AppError mantém status, code e details', () => {
    const res = mockResponse();
    errorHandler(new AppError(422, 'INVALID_TRANSITION', 'msg', { a: 1 }), req(), res, next);
    expect(res.status).toHaveBeenCalledWith(422);
    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'INVALID_TRANSITION', message: 'msg', details: { a: 1 } },
    });
  });

  it('Multer LIMIT_FILE_SIZE → 413', () => {
    const res = mockResponse();
    errorHandler(new MulterError('LIMIT_FILE_SIZE'), req(), res, next);
    expect(res.status).toHaveBeenCalledWith(413);
    expect(res.json.mock.calls[0][0].error.code).toBe('FILE_TOO_LARGE');
  });

  it('outros erros do Multer → 400', () => {
    const res = mockResponse();
    errorHandler(new MulterError('LIMIT_UNEXPECTED_FILE'), req(), res, next);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('JSON malformado → 400 INVALID_JSON', () => {
    const res = mockResponse();
    const error = Object.assign(new SyntaxError('Unexpected token'), { body: '{' });
    errorHandler(error, req(), res, next);
    expect(res.json.mock.calls[0][0].error.code).toBe('INVALID_JSON');
  });

  it('Prisma P2002 → 409 CONFLICT', () => {
    const res = mockResponse();
    const error = new Prisma.PrismaClientKnownRequestError('dup', {
      code: 'P2002',
      clientVersion: 'test',
    });
    errorHandler(error, req(), res, next);
    expect(res.status).toHaveBeenCalledWith(409);
  });

  it('erro inesperado → 500 sem vazar detalhes', () => {
    const res = mockResponse();
    const spy = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    errorHandler(new Error('senha do banco: 123'), req(), res, next);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(JSON.stringify(res.json.mock.calls[0][0])).not.toContain('123');
    expect(spy).toHaveBeenCalled();
  });
});

describe('AppError helpers', () => {
  it.each([
    [AppError.badRequest('x'), 400, 'VALIDATION_ERROR'],
    [AppError.unauthorized(), 401, 'UNAUTHORIZED'],
    [AppError.forbidden(), 403, 'FORBIDDEN'],
    [AppError.notFound(), 404, 'NOT_FOUND'],
  ])('%o', (error, status, code) => {
    expect(error).toMatchObject({ status, code });
  });
});

describe('JWT e senha', () => {
  it('assina e valida token com papel', () => {
    expect(verifyToken(signToken(manager))).toEqual(manager);
  });

  it('rejeita token assinado com outro segredo', () => {
    const forged = jwt.sign({ sub: manager.id, role: 'GESTOR' }, 'outro-segredo-qualquer');
    expect(() => verifyToken(forged)).toThrow();
  });

  it('hash bcrypt confere só com a senha correta', async () => {
    const hash = await hashPassword('123456');
    expect(hash).not.toContain('123456');
    expect(await comparePassword('123456', hash)).toBe(true);
    expect(await comparePassword('654321', hash)).toBe(false);
  });
});

describe('authenticate', () => {
  it('popula req.user com token válido', () => {
    const request = req({ authorization: `Bearer ${signToken(requester)}` });
    const next = vi.fn();
    authenticate(request, mockResponse(), next);
    expect(request.user).toEqual(requester);
    expect(next).toHaveBeenCalled();
  });

  it.each<Record<string, string>>([{}, { authorization: 'Basic abc' }])(
    'sem Bearer → 401 (%o)',
    (headers) => {
      expect(() => authenticate(req(headers), mockResponse(), vi.fn())).toThrow(
        'Token de autenticação ausente',
      );
    },
  );

  it('token inválido → 401', () => {
    expect(() =>
      authenticate(req({ authorization: 'Bearer abc.def.ghi' }), mockResponse(), vi.fn()),
    ).toThrow('Token inválido ou expirado');
  });

  it('token expirado → 401', () => {
    const expired = jwt.sign(
      { sub: requester.id, role: 'SOLICITANTE', exp: Math.floor(Date.now() / 1000) - 10 },
      process.env.JWT_SECRET!,
    );
    expect(() =>
      authenticate(req({ authorization: `Bearer ${expired}` }), mockResponse(), vi.fn()),
    ).toThrow('Token inválido ou expirado');
  });
});

describe('authorize e currentUser', () => {
  it('libera papel permitido', () => {
    const next = vi.fn();
    authorize('GESTOR')(req({}, manager), mockResponse(), next);
    expect(next).toHaveBeenCalled();
  });

  it('bloqueia papel não permitido com 403', () => {
    expect(() => authorize('GESTOR')(req({}, requester), mockResponse(), vi.fn())).toThrow(
      AppError,
    );
  });

  it('sem usuário → 401', () => {
    expect(() => authorize('GESTOR')(req(), mockResponse(), vi.fn())).toThrow('Não autenticado');
    expect(() => currentUser(req())).toThrow('Não autenticado');
  });

  it('currentUser devolve o usuário', () => {
    expect(currentUser(req({}, manager))).toBe(manager);
  });
});

describe('paginação e parâmetros', () => {
  it('aplica defaults', () => {
    expect(paginationSchema.parse({})).toEqual({ page: 1, size: 10 });
  });

  it('limita size a 50', () => {
    expect(paginationSchema.safeParse({ size: '51' }).success).toBe(false);
  });

  it('toPage calcula totalPages', () => {
    expect(toPage([1, 2], 21, { page: 1, size: 10 }).meta).toEqual({
      page: 1,
      size: 10,
      total: 21,
      totalPages: 3,
    });
  });

  it('parseId aceita UUID', () => {
    expect(parseId(OCCURRENCE_ID)).toBe(OCCURRENCE_ID);
  });

  it.each(['abc', '', undefined, '1'])('parseId(%j) → 404', (value) => {
    expect(() => parseId(value, 'Ocorrência não encontrada')).toThrow('Ocorrência não encontrada');
  });
});

describe('upload de imagem', () => {
  const filter = (mimetype: string) =>
    new Promise<unknown>((resolve) => {
      type Filter = (
        req: unknown,
        file: unknown,
        cb: (err: unknown, accept?: boolean) => void,
      ) => void;
      const fileFilter = (imageUpload as unknown as { fileFilter: Filter }).fileFilter;
      fileFilter({}, { mimetype }, (err: unknown, accept?: boolean) => resolve(err ?? accept));
    });

  it.each(['image/jpeg', 'image/png', 'image/webp'])('aceita %s', async (type) => {
    expect(await filter(type)).toBe(true);
  });

  it.each(['application/pdf', 'image/gif', 'text/plain'])('rejeita %s com 415', async (type) => {
    expect(await filter(type)).toMatchObject({ status: 415, code: 'UNSUPPORTED_MEDIA_TYPE' });
  });
});
