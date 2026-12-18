/**
 * Multimedia services – pure domain rules for the services, quoting and
 * scheduling screens (Assignment 7), mirroring the same payment-gate pattern
 * Textile and Telecoms use (src/lib/textile.js, src/lib/telecoms.js):
 * a request can only be scheduled once Finance confirms payment (Rule 7 /
 * FN1–FN4). Requests without a verified payment summary remain blocked.
 */

export const PAYMENT_STATUS = {
  NOT_REQUESTED: 'NOT_REQUESTED',
  AWAITING_PROOF: 'AWAITING_PROOF',
  PROOF_SUBMITTED: 'PROOF_SUBMITTED',
  CONFIRMED: 'CONFIRMED',
  REJECTED: 'REJECTED',
  FREE: 'FREE',
};

export const SCHEDULE_BLOCKED_REASON = 'A request can only be scheduled once Finance confirms payment.';

export function canScheduleRequest(request) {
  return request.payment?.status === PAYMENT_STATUS.CONFIRMED
    || request.payment?.status === PAYMENT_STATUS.FREE;
}

/**
 * The single next board step available from a request's current status, or
 * null once it is Delivered. Scheduling is listed but may be blocked –
 * callers must check `blockedReason`.
 */
export function nextMediaStep(request) {
  switch (request.status) {
    case 'REQUESTED':
      return {
        toStatus: 'SCHEDULED',
        label: 'Move to Scheduled',
        blockedReason: canScheduleRequest(request) ? null : SCHEDULE_BLOCKED_REASON,
      };
    case 'SCHEDULED':
      return { toStatus: 'IN_PRODUCTION', label: 'Start production', blockedReason: null };
    case 'IN_PRODUCTION':
      return { toStatus: 'DELIVERED', label: 'Mark delivered', blockedReason: null };
    default:
      return null;
  }
}

/** Throws-free guard used by the mock backend for every status transition. */
export function transitionError(request, toStatus) {
  const step = nextMediaStep(request);
  if (!step || step.toStatus !== toStatus) {
    return `A request that is ${request.status} cannot move to ${toStatus}.`;
  }
  return step.blockedReason;
}

const OPEN_MEDIA_STATUSES = ['REQUESTED', 'SCHEDULED', 'IN_PRODUCTION'];
const DUE_SOON_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Derived SLA state for a board card. Null when the backend sent no deadline
 * (older or payment-exempt requests), the value is invalid, or the request has
 * closed — so only deadlines that still matter are flagged to staff.
 */
export function mediaSlaState(request, now = new Date()) {
  if (!request?.slaDueAt || !OPEN_MEDIA_STATUSES.includes(request.status)) return null;
  const due = new Date(request.slaDueAt);
  if (Number.isNaN(due.getTime())) return null;
  const remaining = due.getTime() - now.getTime();
  return {
    dueAt: request.slaDueAt,
    overdue: remaining < 0,
    dueSoon: remaining >= 0 && remaining <= DUE_SOON_WINDOW_MS,
  };
}
