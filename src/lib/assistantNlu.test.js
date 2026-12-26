import { describe, expect, it } from 'vitest';
import { detectIntent, isAbort, isNo, isYes, parseUtterance } from './assistantNlu';

// 2027-01-01 is a Friday.
const today = '2027-01-01';
const parse = (text, extra = {}) => parseUtterance(text, { today, names: [], ...extra }).fields;

describe('times', () => {
  it('reads a spoken range with am/pm', () => {
    expect(parse('Add Mukasa on Monday from 9am to 5pm')).toMatchObject({ startsAt: '09:00', endsAt: '17:00' });
  });
  it('reads dictated "a.m." and spaced minutes', () => {
    expect(parse('available 9:30 a.m. to 4 p.m.')).toMatchObject({ startsAt: '09:30', endsAt: '16:00' });
  });
  it('reads 24-hour times', () => {
    expect(parse('from 14:00 to 16:30')).toMatchObject({ startsAt: '14:00', endsAt: '16:30' });
  });
  it('guesses working-hours meridiem for a bare range', () => {
    expect(parse('between 9 and 5')).toMatchObject({ startsAt: '09:00', endsAt: '17:00' });
    expect(parse('from 2 to 4')).toMatchObject({ startsAt: '14:00', endsAt: '16:00' });
  });
  it('lets one suffix cover both ends', () => {
    expect(parse('from 2 to 4pm')).toMatchObject({ startsAt: '14:00', endsAt: '16:00' });
    expect(parse('from 10 to 2pm')).toMatchObject({ startsAt: '10:00', endsAt: '14:00' });
  });
  it('understands words and noon', () => {
    expect(parse('from nine am to noon')).toMatchObject({ startsAt: '09:00', endsAt: '12:00' });
    expect(parse('from nine thirty am to eleven am')).toMatchObject({ startsAt: '09:30', endsAt: '11:00' });
  });
  it('uses start/end cues for separate times', () => {
    expect(parse('starts at 10am and ends at 1pm')).toMatchObject({ startsAt: '10:00', endsAt: '13:00' });
    expect(parse('until 6pm')).toEqual({ endsAt: '18:00' });
  });
  it('answers a bare time in context', () => {
    expect(parse('9', { expect: 'startsAt' })).toEqual({ startsAt: '09:00' });
    expect(parse('five', { expect: 'endsAt' })).toEqual({ endsAt: '17:00' });
    expect(parse('half past two', { expect: 'startsAt' })).toEqual({ startsAt: '14:30' });
    expect(parse('at 3', { expect: 'endsAt' })).toEqual({ endsAt: '15:00' });
  });
  it('does not read a date range as a time range', () => {
    expect(parse('from 5 to 10 January')).not.toHaveProperty('startsAt');
  });
  it('turns a duration into minutes', () => {
    expect(parse('at 10am for 2 hours')).toMatchObject({ startsAt: '10:00', durationMin: 120 });
  });
});

describe('days', () => {
  it('reads one or several days, plurals and short forms', () => {
    expect(parse('every Tuesday')).toMatchObject({ days: ['TUESDAY'] });
    expect(parse('on mondays and wed')).toMatchObject({ days: ['MONDAY', 'WEDNESDAY'] });
  });
  it('expands ranges and groups', () => {
    expect(parse('monday to friday')).toMatchObject({ days: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'] });
    expect(parse('weekdays').days).toHaveLength(5);
    expect(parse('daily').days).toHaveLength(7);
  });
  it('treats "to" between two days as a move when editing', () => {
    expect(parse('move Monday to Wednesday', { intent: 'edit' })).toMatchObject({ days: ['MONDAY'], newDay: 'WEDNESDAY' });
    expect(parse('move it to Thursday', { intent: 'edit' })).toMatchObject({ newDay: 'THURSDAY' });
  });
});

describe('dates', () => {
  it('reads ISO, day-month and month-day dates', () => {
    expect(parse('from 2027-02-03')).toMatchObject({ effectiveFrom: '2027-02-03' });
    expect(parse('starting 5th January')).toMatchObject({ effectiveFrom: '2027-01-05' });
    expect(parse('until March 31st')).toMatchObject({ effectiveTo: '2027-03-31' });
  });
  it('rolls a past month/day into next year', () => {
    expect(parse('from 1 Jan', { }).effectiveFrom).toBe('2027-01-01');
    expect(parse('from 15 December').effectiveFrom).toBe('2027-12-15');
    expect(parseUtterance('from 3 Jan', { today: '2027-06-01', names: [] }).fields.effectiveFrom).toBe('2028-01-03');
  });
  it('reads relative dates', () => {
    expect(parse('starting tomorrow')).toMatchObject({ effectiveFrom: '2027-01-02' });
    expect(parse('starting next Monday')).toMatchObject({ effectiveFrom: '2027-01-04' });
    expect(parse('from today until end of June')).toMatchObject({ effectiveFrom: '2027-01-01', effectiveTo: '2027-06-30' });
    expect(parse('starting next Monday').days).toBeUndefined();
  });
  it('recognises open-ended wording', () => {
    expect(parse('no end date')).toEqual({ noEndDate: true });
    expect(parse('it is ongoing')).toEqual({ noEndDate: true });
  });
  it('uses what was asked for a lone date', () => {
    expect(parse('5 Feb', { expect: 'effectiveTo' })).toEqual({ effectiveTo: '2027-02-05' });
    expect(parse('5 Feb', { expect: 'effectiveFrom' })).toEqual({ effectiveFrom: '2027-02-05' });
  });
});

describe('names', () => {
  it('finds a name after a trigger word', () => {
    expect(parse('Add availability for Dr Mukasa on Monday').facilitator).toBe('Dr. Mukasa');
    expect(parse('add john okello every tuesday 9am to 11am').facilitator).toBe('John Okello');
    expect(parse('new instructor Mary Namutebi, fridays').facilitator).toBe('Mary Namutebi');
  });
  it('takes the whole reply when asked for a name', () => {
    expect(parse("it's Sarah Nakato", { expect: 'facilitator' }).facilitator).toBe('Sarah Nakato');
    expect(parse('the instructor is mr kiggundu', { expect: 'facilitator' }).facilitator).toBe('Mr. Kiggundu');
  });
  it('prefers a saved name, including by surname', () => {
    const names = ['Dr. John Mukasa', 'Sarah Nakato'];
    expect(parse('reschedule Mukasa', { names }).facilitator).toBe('Dr. John Mukasa');
    expect(parse('sarah nakato friday', { names }).facilitator).toBe('Sarah Nakato');
  });
  it('does not mistake days or times for a name', () => {
    expect(parse('every Monday 9am to 5pm').facilitator).toBeUndefined();
    expect(parse('9', { expect: 'startsAt' }).facilitator).toBeUndefined();
  });
});

describe('replies and intents', () => {
  it('recognises confirmations and refusals', () => {
    for (const yes of ['yes', 'Yeah, go ahead', 'ok', 'confirm', 'Yes please', 'add it']) expect(isYes(yes)).toBe(true);
    for (const no of ['no', 'nope', 'wait', 'change something']) expect(isNo(no)).toBe(true);
    expect(isYes('no')).toBe(false);
  });
  it('recognises abort words', () => {
    expect(isAbort('never mind')).toBe(true);
    expect(isAbort('cancel')).toBe(true);
    expect(isAbort('monday')).toBe(false);
  });
  it('classifies what the officer wants', () => {
    expect(detectIntent('I want to add a new instructor')).toBe('add');
    expect(detectIntent('reschedule Mukasa to Tuesday')).toBe('edit');
    expect(detectIntent('remove Okello on Friday')).toBe('remove');
    expect(detectIntent('we need to reschedule or add a new instructor')).toBe('either');
    expect(detectIntent('who is available on monday')).toBe('list');
    expect(detectIntent('hello')).toBe('help');
    expect(detectIntent('banana')).toBeNull();
  });
});
