import { describe, expect, it } from 'vitest';
import { mediaSlaState } from './media';

const NOW = new Date('2026-12-18T10:00:00Z');

describe('mediaSlaState', () => {
  it('returns null without a deadline', () => {
    expect(mediaSlaState({ status: 'SCHEDULED' }, NOW)).toBeNull();
  });

  it('returns null for closed requests, even with a deadline', () => {
    expect(mediaSlaState({
      status: 'DELIVERED',
      slaDueAt: '2026-12-10T10:00:00Z',
    }, NOW)).toBeNull();
  });

  it('ignores an invalid deadline', () => {
    expect(mediaSlaState({ status: 'SCHEDULED', slaDueAt: 'not-a-date' }, NOW)).toBeNull();
  });

  it('flags an open request past its deadline as overdue', () => {
    const sla = mediaSlaState({ status: 'IN_PRODUCTION', slaDueAt: '2026-12-17T10:00:00Z' }, NOW);
    expect(sla).toMatchObject({ dueAt: '2026-12-17T10:00:00Z', overdue: true });
    expect(sla.dueSoon).toBe(false);
  });

  it('flags a deadline within 24 hours as due soon', () => {
    const sla = mediaSlaState({ status: 'SCHEDULED', slaDueAt: '2026-12-19T09:00:00Z' }, NOW);
    expect(sla).toMatchObject({ overdue: false, dueSoon: true });
  });

  it('leaves a further deadline on track', () => {
    const sla = mediaSlaState({ status: 'SCHEDULED', slaDueAt: '2026-12-21T10:00:00Z' }, NOW);
    expect(sla).toMatchObject({ overdue: false, dueSoon: false });
  });
});
