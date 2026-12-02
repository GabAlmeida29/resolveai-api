import { AppError } from '../../shared/errors/AppError';
import { comparePassword, hashPassword } from '../../shared/auth/password';
import { signToken, type AuthUser } from '../../shared/auth/jwt';
import { userRepository } from '../users/user.repository';
import type { LoginDTO, RegisterDTO } from './auth.schema';

function toSession(user: AuthUser) {
  const authUser = { id: user.id, name: user.name, email: user.email, role: user.role };
  return { token: signToken(authUser), user: authUser };
}

export const authService = {
  async register({ name, email, password }: RegisterDTO) {
    if (await userRepository.existsByEmail(email)) {
      throw new AppError(409, 'EMAIL_IN_USE', 'E-mail já cadastrado');
    }
    const user = await userRepository.create({
      name,
      email,
      passwordHash: await hashPassword(password),
      role: 'SOLICITANTE',
    });
    return toSession(user);
  },

  async login({ email, password }: LoginDTO) {
    const user = await userRepository.findByEmailWithPassword(email);
    if (!user || !(await comparePassword(password, user.passwordHash))) {
      throw AppError.unauthorized('E-mail ou senha inválidos');
    }
    return toSession(user);
  },

  async me(userId: string) {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.unauthorized('Usuário não existe mais');
    return user;
  },
};
