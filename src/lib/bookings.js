import { z } from 'zod';
import { ApiError } from '@/services/api-client';

const conflictSchema = z.object({
  kind: z.string().nullish(),
  reference: z.string().nullish(),
  title: z.string().nullish(),
  startsAt: z.string().nullish(),
  endsAt: z.string().nullish(),
});

const KIND_LABEL = { BOOKING: 'Booked', TIMETABLE: 'Class', MAINTENANCE: 'Maintenance' };

function formatTime(value) {
  const date = new Date(value ?? '');
  return Number.isNaN(date.getTime()) ? null : date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

/**
 * The server's verdict on a clash (C-BE2), or null when the error is not a conflict.
 * Reads the proposed `BOOKING_CONFLICT` problem shape; a plain 409 still counts, with no details.
 */
export function bookingConflict(error) {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  if (error.code && !['BOOKING_CONFLICT', 'CONFLICT'].includes(error.code)) return null;
  const raw = Array.isArray(error.body?.conflicts) ? error.body.conflicts : [];
  const conflicts = raw.map((item) => conflictSchema.safeParse(item)).filter((result) => result.success).map((result) => result.data);
  return { detail: error.message, conflicts };
}

/** One readable line per clash, e.g. `Booked: BKG-2026-000101 "Ep.13" (10:30–11:30)`. */
export function conflictLine(conflict) {
  const start = formatTime(conflict.startsAt);
  const end = formatTime(conflict.endsAt);
  const when = start && end ? ` (${start}–${end})` : '';
  const label = KIND_LABEL[conflict.kind] ?? 'Clash';
  const what = [conflict.reference, conflict.title ? `"${conflict.title}"` : null].filter(Boolean).join(' ');
  return `${label}: ${what || 'another session'}${when}`;
}

export function conflictSummary(conflict) {
  return [conflict.detail, ...conflict.conflicts.map(conflictLine)].filter(Boolean).join(' ');
}

/**
 * Whether payment applies to a booking (C-FE3), or null when the server has not said.
 * `blocksApproval` mirrors the media payment gate; the backend still enforces it.
 */
export function bookingPayment(booking) {
  if (booking?.paymentRequired == null) return null;
  if (!booking.paymentRequired || booking.paymentStatus === 'FREE') {
    return { label: 'Free', tone: 'green', blocksApproval: false };
  }
  if (booking.paymentStatus === 'CONFIRMED') return { label: 'Paid', tone: 'green', blocksApproval: false };
  if (booking.paymentStatus === 'PROOF_SUBMITTED') return { label: 'Payment being checked', tone: 'blue', blocksApproval: true };
  if (booking.paymentStatus === 'REJECTED') return { label: 'Payment rejected', tone: 'rose', blocksApproval: true };
  return { label: 'Requires payment', tone: 'amber', blocksApproval: true };
}
