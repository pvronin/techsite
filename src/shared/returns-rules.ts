import type { ReturnRequestStatus } from './types';

export const RETURN_TERMINAL_STATUSES: ReadonlyArray<ReturnRequestStatus> = [
  'refunded',
  'resolved',
  'rejected',
  'cancelled',
];

export const ALLOWED_RETURN_TRANSITIONS: Record<
  ReturnRequestStatus,
  ReadonlyArray<ReturnRequestStatus>
> = {
  submitted: ['submitted', 'under_review', 'approved_pickup', 'received_inspecting', 'rejected'],
  under_review: [
    'under_review',
    'approved_pickup',
    'received_inspecting',
    'warranty_repairing',
    'refunded',
    'resolved',
    'rejected',
  ],
  approved_pickup: [
    'approved_pickup',
    'received_inspecting',
    'warranty_repairing',
    'refunded',
    'resolved',
    'rejected',
  ],
  received_inspecting: [
    'received_inspecting',
    'warranty_repairing',
    'refunded',
    'resolved',
    'rejected',
  ],
  warranty_repairing: ['warranty_repairing', 'refunded', 'resolved', 'rejected'],
  refunded: ['refunded'],
  resolved: ['resolved'],
  rejected: ['rejected'],
  cancelled: ['cancelled'],
};

export function isTerminalReturnStatus(status: ReturnRequestStatus): boolean {
  return RETURN_TERMINAL_STATUSES.includes(status);
}

export function canTransitionReturnStatus(
  fromStatus: ReturnRequestStatus,
  toStatus: ReturnRequestStatus
): boolean {
  const allowed = ALLOWED_RETURN_TRANSITIONS[fromStatus];
  return Array.isArray(allowed) ? allowed.includes(toStatus) : false;
}

export function getAllowedNextReturnStatuses(
  currentStatus: ReturnRequestStatus
): ReturnRequestStatus[] {
  return [...(ALLOWED_RETURN_TRANSITIONS[currentStatus] || [currentStatus])];
}
