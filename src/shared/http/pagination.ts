import { z } from 'zod';

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(50).default(10),
});

export type Pagination = z.infer<typeof paginationSchema>;

export function toPage<T>(data: T[], total: number, { page, size }: Pagination) {
  return { data, meta: { page, size, total, totalPages: Math.ceil(total / size) } };
}
