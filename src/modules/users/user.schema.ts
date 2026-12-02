import { z } from 'zod';

export const updateRoleSchema = z.object({
  role: z.enum(['SOLICITANTE', 'GESTOR']),
});

export type UpdateRoleDTO = z.infer<typeof updateRoleSchema>;
