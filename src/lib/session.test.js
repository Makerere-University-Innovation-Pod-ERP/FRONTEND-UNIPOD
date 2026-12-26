import { describe, expect, it } from 'vitest';
import { checkSession } from './session';

const form = {
  title: 'Mixing', departmentId: 'm', facilitator: 'Katia', capacity: '12', venue: 'Studio',
  facilityId: '', date: '2026-12-10T14:00+03:00', endsAt: '',
};
const windows = [{ facilitator: 'katia', dayOfWeek: 'THURSDAY', startsAt: '09:00:00', endsAt: '17:00:00', effectiveFrom: '2026-01-01', effectiveTo: null }];
const studio = { id: 's', name: 'Studio', capacity: 10 };

describe('session checks', () => {
  it('accepts a good session and assumes two hours', () => {
    expect(checkSession(form, { windows })).toMatchObject({ valid: true, hours: 2 });
  });

  it('flags a room that is too small and a wrong end time', () => {
    expect(checkSession(form, { facility: studio }).errors.capacity).toBe('Studio holds 10 at most.');
    expect(checkSession({ ...form, endsAt: '2026-12-10T13:00+03:00' }, {}).errors.endsAt).toMatch(/after the start/);
  });

  it('flags a time outside the instructor’s hours and says what they are', () => {
    const late = checkSession({ ...form, date: '2026-12-10T16:00+03:00' }, { windows });
    expect(late.errors.facilitator).toBe('Not available then. Their hours: Thursday 09:00–17:00.');
  });

  it('flags a double-booked instructor or room, ignoring cancelled sessions', () => {
    const other = { title: 'Lighting', facilitator: 'KATIA', facilityId: 's', date: '2026-12-10T15:00+03:00', status: 'UPCOMING' };
    const clash = checkSession({ ...form, capacity: '5' }, { sessions: [other], facility: studio });
    expect(clash.errors.facilitator).toContain('Lighting');
    expect(clash.errors.facility).toContain('Lighting');
    expect(checkSession(form, { sessions: [{ ...other, status: 'CANCELLED' }] }).valid).toBe(true);
  });
});
