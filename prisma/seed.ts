import { prisma } from '../src/shared/prisma';
import { runSeed } from '../src/shared/seed';

runSeed()
  .then(() => console.log('Seed concluído'))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
