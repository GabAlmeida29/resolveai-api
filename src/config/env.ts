import { existsSync } from 'node:fs';
import { z } from 'zod';

const envFile = process.env.NODE_ENV === 'test' ? '.env.test' : '.env';
if (existsSync(envFile)) process.loadEnvFile(envFile);

const DEV_JWT_SECRET = 'resolveai-dev-secret-troque-em-producao';

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().default(3333),
    DATABASE_URL: z.string().url(),
    AUTO_SEED: z.enum(['true', 'false']).default('false'),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    JWT_SECRET: z.string().min(16).default(DEV_JWT_SECRET),
    JWT_EXPIRES_IN: z.string().default('8h'),
    MAX_IMAGE_SIZE_MB: z.coerce.number().positive().default(5),
    SEED_PASSWORD: z.string().min(6).default('123456'),
  })
  .superRefine((value, ctx) => {
    if (value.NODE_ENV === 'production' && value.JWT_SECRET === DEV_JWT_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_SECRET'],
        message: 'JWT_SECRET deve ser definido explicitamente em produção',
      });
    }
  });

export const env = schema.parse(process.env);
