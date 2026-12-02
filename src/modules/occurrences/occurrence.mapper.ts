import type { AuthUser } from '../../shared/auth/jwt';
import { allowedTransitions } from './occurrence-status.policy';
import type { OccurrenceDetailRow, OccurrenceListRow } from './occurrence.repository';

const toNumber = (value: { toString(): string } | null) => (value === null ? null : Number(value));

export function toListItem(row: OccurrenceListRow) {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    priority: row.priority,
    category: row.category,
    locationText: row.locationText,
    requester: row.requester,
    assignee: row.assignee,
    hasImage: row.attachment !== null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toDetail(row: OccurrenceDetailRow, viewer: AuthUser) {
  const isOwner = row.requesterId === viewer.id;
  return {
    ...toListItem(row),
    description: row.description,
    latitude: toNumber(row.latitude),
    longitude: toNumber(row.longitude),
    solution: row.solution,
    resolvedAt: row.resolvedAt,
    imageUrl: row.attachment ? `/occurrences/${row.id}/image` : null,
    rating: row.rating,
    permissions: {
      allowedTransitions: allowedTransitions(row.status, { role: viewer.role, isOwner }),
      canRate: isOwner && row.status === 'RESOLVIDA' && row.rating === null,
      canComment: row.status !== 'CANCELADA',
      canManage: viewer.role === 'GESTOR',
    },
  };
}
