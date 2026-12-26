import { describe, expect, it } from 'vitest';
import { checkAvailability, firstSessionDate, similarNames } from './availability';

const form = {
  facilitator: 'John Okello', dayOfWeek: 'MONDAY', startsAt: '09:00', endsAt: '17:00',
  effectiveFrom: '2026-12-26', effectiveTo: '',
};
const saved = [{
  id: 'a', facilitator: 'john okello', dayOfWeek: 'MONDAY', startsAt: '08:00:00', endsAt: '12:00:00',
  effectiveFrom: '2026-01-01', effectiveTo: null,
}];

describe('availability checks', () => {
  it('finds the first real session date', () => {
    expect(firstSessionDate('2026-12-26', 'MONDAY')).toBe('2026-12-28');
    expect(firstSessionDate('2026-12-28', 'MONDAY')).toBe('2026-12-28');
  });

  it('accepts a good window and counts its hours', () => {
    expect(checkAvailability(form, [], null)).toMatchObject({ valid: true, hours: 8 });
  });

  it('flags times and dates the wrong way round or without the chosen day', () => {
    expect(checkAvailability({ ...form, endsAt: '09:00' }, [], null).errors.endsAt).toBe('Must be later than 09:00.');
    expect(checkAvailability({ ...form, effectiveTo: '2026-12-01' }, [], null).errors.effectiveTo).toMatch(/before the start/);
    expect(checkAvailability({ ...form, effectiveTo: '2026-12-27' }, [], null).errors.effectiveTo).toBe('No Mondays between these dates.');
  });

  it('flags an overlap, but not against the window being edited', () => {
    expect(checkAvailability(form, saved, null).errors.overlap).toContain('08:00–12:00');
    expect(checkAvailability(form, saved, 'a').valid).toBe(true);
    expect(checkAvailability({ ...form, startsAt: '12:00' }, saved, null).valid).toBe(true);
  });

  it('suggests a saved name that looks like the typed one', () => {
    expect(similarNames('J. Okello', ['John Okello', 'Mary Akello'])).toEqual(['John Okello']);
    expect(similarNames('john okello', ['John Okello'])).toEqual([]);
  });
});
