import type { Prisma, Role } from '@prisma/client';
import { prisma } from '../../shared/prisma';

export const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export const userRepository = {
  findById: (id: string) => prisma.user.findUnique({ where: { id }, select: publicUserSelect }),

  findByEmailWithPassword: (email: string) => prisma.user.findUnique({ where: { email } }),

  existsByEmail: async (email: string) => (await prisma.user.count({ where: { email } })) > 0,

  create: (data: { name: string; email: string; passwordHash: string; role?: Role }) =>
    prisma.user.create({ data, select: publicUserSelect }),

  findByRole: (role: Role) =>
    prisma.user.findMany({ where: { role }, select: publicUserSelect, orderBy: { name: 'asc' } }),

  updateRole: (id: string, role: Role) =>
    prisma.user.update({ where: { id }, data: { role }, select: publicUserSelect }),
};
