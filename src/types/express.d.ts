import type { AuthUser } from '../shared/auth/jwt';

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}
