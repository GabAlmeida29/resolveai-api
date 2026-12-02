import { z } from 'zod';
import { paginationSchema } from '../../shared/http/pagination';

const statusEnum = z.enum(['ABERTA', 'EM_ANALISE', 'EM_ATENDIMENTO', 'RESOLVIDA', 'CANCELADA']);
const priorityEnum = z.enum(['BAIXA', 'MEDIA', 'ALTA', 'URGENTE']);

const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const optionalCoordinate = (min: number, max: number) =>
  z.preprocess(emptyToUndefined, z.coerce.number().min(min).max(max).optional());

export const createOccurrenceSchema = z
  .object({
    title: z.string().trim().min(5).max(120),
    description: z.string().trim().min(10).max(2000),
    categoryId: z.string().uuid(),
    locationText: z.string().trim().min(3).max(200),
    latitude: optionalCoordinate(-90, 90),
    longitude: optionalCoordinate(-180, 180),
  })
  .refine((value) => (value.latitude === undefined) === (value.longitude === undefined), {
    message: 'Informe latitude e longitude juntas',
    path: ['latitude'],
  });

export const SORT_FIELDS = ['createdAt', 'updatedAt', 'priority', 'status'] as const;

export const listOccurrencesSchema = paginationSchema.extend({
  status: z.preprocess(emptyToUndefined, statusEnum.optional()),
  priority: z.preprocess(emptyToUndefined, priorityEnum.optional()),
  categoryId: z.preprocess(emptyToUndefined, z.string().uuid().optional()),
  assigneeId: z.preprocess(emptyToUndefined, z.string().uuid().optional()),
  q: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  sort: z
    .string()
    .regex(new RegExp(`^(${SORT_FIELDS.join('|')}):(asc|desc)$`))
    .default('createdAt:desc'),
});

export const changeStatusSchema = z.object({
  status: statusEnum,
  note: z.string().trim().max(1000).optional().nullable(),
  solution: z.string().trim().max(2000).optional().nullable(),
});

export const changePrioritySchema = z.object({
  priority: priorityEnum,
});

export const assignSchema = z.object({
  assigneeId: z.string().uuid().nullable(),
});

export type CreateOccurrenceDTO = z.infer<typeof createOccurrenceSchema>;
export type ListOccurrencesQuery = z.infer<typeof listOccurrencesSchema>;
export type ChangeStatusDTO = z.infer<typeof changeStatusSchema>;
export type ChangePriorityDTO = z.infer<typeof changePrioritySchema>;
export type AssignDTO = z.infer<typeof assignSchema>;
