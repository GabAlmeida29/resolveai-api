import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';

export default function setup() {
  if (!process.env.DATABASE_URL && existsSync('.env.test')) process.loadEnvFile('.env.test');

  const url = process.env.DATABASE_URL;
  const database = url ? new URL(url).pathname.slice(1) : '';
  if (!database.endsWith('_test')) {
    throw new Error(
      `Testes de integração exigem um banco *_test (DATABASE_URL atual aponta para "${database}")`,
    );
  }

  execSync('npx prisma migrate reset --force --skip-seed --skip-generate', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url },
  });
}
