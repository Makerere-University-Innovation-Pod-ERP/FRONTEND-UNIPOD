import { describe, expect, it } from 'vitest';
import { ApiError } from '@/services/api-client';
import { bookingConflict, conflictLine, conflictSummary } from './bookings';

describe('bookingConflict', () => {
  it('reads the server conflict details and skips malformed entries', () => {
    const error = new ApiError('The studio is already booked at that time.', 409, {
      code: 'BOOKING_CONFLICT',
      conflicts: [{ kind: 'BOOKING', reference: 'BKG-1', title: 'Ep.1' }, 'bad', { kind: 7 }],
    });
    const conflict = bookingConflict(error);
    expect(conflict.detail).toBe('The studio is already booked at that time.');
    expect(conflict.conflicts).toEqual([{ kind: 'BOOKING', reference: 'BKG-1', title: 'Ep.1' }]);
    expect(conflictSummary(conflict)).toBe('The studio is already booked at that time. Booked: BKG-1 "Ep.1"');
  });

  it('treats a plain 409 as a conflict without details', () => {
    expect(bookingConflict(new ApiError('Already booked.', 409))).toEqual({ detail: 'Already booked.', conflicts: [] });
  });

  it('ignores other errors and other 409 codes', () => {
    expect(bookingConflict(new ApiError('Nope', 400))).toBeNull();
    expect(bookingConflict(new ApiError('Edited elsewhere', 409, { code: 'EDIT_CONFLICT' }))).toBeNull();
    expect(bookingConflict(new Error('x'))).toBeNull();
  });

  it('describes a clash with no reference or times', () => {
    expect(conflictLine({ kind: 'MAINTENANCE' })).toBe('Maintenance: another session');
  });
});
