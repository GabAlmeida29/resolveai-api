import { z } from 'zod';

export const dashboardQuerySchema = z
  .object({
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: '"from" deve ser anterior a "to"',
    path: ['from'],
  });

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;
