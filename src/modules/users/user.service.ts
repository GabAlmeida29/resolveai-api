import { AppError } from '../../shared/errors/AppError';
import type { AuthUser } from '../../shared/auth/jwt';
import { userRepository } from './user.repository';
import type { UpdateRoleDTO } from './user.schema';

export const userService = {
  listManagers: () => userRepository.findByRole('GESTOR'),

  async updateRole(actor: AuthUser, userId: string, { role }: UpdateRoleDTO) {
    if (actor.id === userId) throw AppError.badRequest('Não é permitido alterar o próprio papel');
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound('Usuário não encontrado');
    return userRepository.updateRole(userId, role);
  },
};
