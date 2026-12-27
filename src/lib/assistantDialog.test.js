import { describe, expect, it } from 'vitest';
import { afterEffect, bestHeard, initialState, respond } from './assistantDialog';

const today = '2027-01-01'; // a Friday

const window = (id, facilitator, dayOfWeek, startsAt, endsAt, extra = {}) => ({
  id, facilitator, dayOfWeek, startsAt, endsAt, effectiveFrom: '2026-12-01', effectiveTo: null, ...extra,
});

const clockOf = (time) => time.slice(0, 5);

/** Plays the part of the page: keeps a copy of the form that sync effects open and fill. */
function chat(windows = []) {
  let state = initialState();
  let form = null;
  const ctx = { windows, today };
  const run = (turn) => {
    turn.effects.forEach((effect) => {
      if (effect.type === 'sync') {
        if (effect.open) {
          const saved = effect.editId && windows.find((w) => w.id === effect.editId);
          form = saved
            ? { facilitator: saved.facilitator, dayOfWeek: saved.dayOfWeek, startsAt: clockOf(saved.startsAt), endsAt: clockOf(saved.endsAt), effectiveFrom: saved.effectiveFrom, effectiveTo: saved.effectiveTo ?? '' }
            : { facilitator: '', dayOfWeek: 'MONDAY', startsAt: '09:00', endsAt: '17:00', effectiveFrom: today, effectiveTo: '' };
        }
        form = { ...form, ...effect.patch };
      } else if (effect.type === 'close') {
        form = null;
      }
    });
    return turn;
  };
  const api = {
    last: null,
    say(text) {
      api.last = run(respond(state, text, ctx));
      state = api.last.state;
      return api.last;
    },
    done(event) {
      api.last = run(afterEffect(state, event, ctx));
      state = api.last.state;
      return api.last;
    },
    get state() { return state; },
    get text() { return [...api.last.say, ...api.last.sayAfter].join(' | '); },
    get form() { return form; },
  };
  return api;
}

describe('adding availability', () => {
  it('fills everything from one sentence, confirms, then saves', () => {
    const c = chat();
    c.say('Add Dr Mukasa on Mondays from 9am to 1pm starting next Monday, no end date');
    expect(c.state.phase).toBe('confirm');
    expect(c.form).toEqual({
      facilitator: 'Dr. Mukasa', dayOfWeek: 'MONDAY', startsAt: '09:00', endsAt: '13:00', effectiveFrom: '2027-01-04', effectiveTo: '',
    });
    expect(c.last.effects[0]).toMatchObject({ type: 'sync', open: true, editId: null });
    expect(c.text).toContain('Shall I add it?');
    expect(c.last.card.rows).toContainEqual(['Instructor', 'Dr. Mukasa']);
    expect(c.last.card.rows).toContainEqual(['Time', '09:00–13:00 · 4 hours']);
    expect(c.last.chips).toContain('Cancel');

    const filled = { ...c.form };
    const save = c.say('yes');
    expect(save.effects).toEqual([{ type: 'save', bodies: [{ id: null, body: { ...filled, effectiveTo: null } }] }]);
    c.done({ type: 'saved' });
    expect(c.state.phase).toBe('idle');
    expect(c.text).toContain('Anything else?');
  });

  it('asks for each missing detail in turn', () => {
    const c = chat();
    c.say('We need to add a new instructor');
    expect(c.text).toContain('Who is the instructor?');
    c.say("it's John Okello");
    expect(c.text).toContain('Which day');
    c.say('Tuesday');
    expect(c.text).toContain('What time does John Okello become available');
    c.say('9');
    expect(c.text).toContain('until what time');
    c.say('1pm');
    expect(c.text).toContain('From which date');
    c.say('today');
    expect(c.text).toContain('end date');
    c.say('no end date');
    expect(c.state.phase).toBe('confirm');
    expect(c.form).toMatchObject({ facilitator: 'John Okello', dayOfWeek: 'TUESDAY', startsAt: '09:00', endsAt: '13:00', effectiveFrom: '2027-01-01', effectiveTo: '' });
  });

  it('keeps what it already knows when details arrive out of order', () => {
    const c = chat();
    c.say('add sarah nakato fridays');
    expect(c.text).toContain('What time does Sarah Nakato become available on Fridays');
    c.say('from 2 to 4pm, starting today until end of March');
    expect(c.state.phase).toBe('confirm');
    expect(c.form).toMatchObject({ startsAt: '14:00', endsAt: '16:00', effectiveFrom: '2027-01-01', effectiveTo: '2027-03-31' });
  });

  it('lets the officer correct the filled form before confirming', () => {
    const c = chat();
    c.say('Add Mary Namutebi Monday 9am to 11am from today no end date');
    c.say('no, make it 10am to 12pm');
    expect(c.state.phase).toBe('confirm');
    expect(c.form).toMatchObject({ startsAt: '10:00', endsAt: '12:00' });
    c.say('change something');
    expect(c.text).toContain('what should I change');
    c.say('change the day');
    expect(c.text).toContain('which day');
    c.say('Thursday');
    expect(c.form.dayOfWeek).toBe('THURSDAY');
  });

  it('handles several days one by one or all at once', () => {
    const c = chat();
    c.say('Add Mary Namutebi on Monday and Wednesday 9am to 11am from today no end date');
    expect(c.last.chips).toContain('Yes, add all 2 days');
    const all = c.say('Yes, add all 2 days');
    expect(all.effects[0].bodies.map((b) => b.body.dayOfWeek)).toEqual(['MONDAY', 'WEDNESDAY']);

    const d = chat();
    d.say('Add Mary Namutebi on Monday and Wednesday 9am to 11am from today no end date');
    d.say('yes');
    d.done({ type: 'saved' });
    expect(d.state.phase).toBe('confirm');
    expect(d.form.dayOfWeek).toBe('WEDNESDAY');
    expect(d.text).toContain('Next up: Wednesday');
  });

  it('refuses an end time before the start time', () => {
    const c = chat();
    c.say('Add Mary Namutebi on Monday from 3pm to 2pm from today no end date');
    expect(c.state.phase).toBe('collect');
    expect(c.text).toContain('end time has to be after');
    c.say('5pm');
    expect(c.state.phase).toBe('confirm');
    expect(c.form.endsAt).toBe('17:00');
  });

  it('warns about an overlap with the same instructor', () => {
    const c = chat([window('w1', 'John Okello', 'MONDAY', '09:00:00', '11:00:00')]);
    c.say('Add John Okello on Monday from 10am to 12pm from today no end date');
    expect(c.state.phase).toBe('collect');
    expect(c.text).toContain('clashes');
    c.say('Change the times');
    c.say('11am to 1pm');
    expect(c.state.phase).toBe('confirm');
  });

  it('asks before creating a near-duplicate name', () => {
    const c = chat([window('w1', 'John Okello', 'MONDAY', '09:00', '11:00')]);
    c.say('Add Okello Peter on Friday from 9 to 11 from today no end date');
    expect(c.state.phase).toBe('name-check');
    expect(c.last.chips[0]).toBe('Yes, John Okello');
    c.say('Yes, John Okello');
    expect(c.form.facilitator).toBe('John Okello');

    const d = chat([window('w1', 'John Okello', 'MONDAY', '09:00', '11:00')]);
    d.say('Add Okello Peter on Friday from 9 to 11 from today no end date');
    d.say('No, new instructor');
    expect(d.form.facilitator).toBe('Okello Peter');
  });

  it('reports a save failure and stays ready to retry', () => {
    const c = chat();
    c.say('Add Mary Namutebi Monday 9am to 11am from today no end date');
    c.say('yes');
    c.done({ type: 'failed', error: 'The server said no.' });
    expect(c.state.phase).toBe('confirm');
    expect(c.text).toContain('The server said no.');
  });

  it('can be cancelled at any point and closes a form it opened', () => {
    const c = chat();
    c.say('Add Mary Namutebi Monday 9am to 11am from today no end date');
    const out = c.say('cancel');
    expect(out.effects).toEqual([{ type: 'close' }]);
    expect(c.state.phase).toBe('idle');

    const d = chat();
    d.say('add an instructor');
    expect(d.say('never mind').effects).toEqual([{ type: 'close' }]);
    expect(d.form).toBeNull();
  });

  it('asks what is meant when it is not sure whether to add or reschedule', () => {
    const c = chat([window('w1', 'John Okello', 'MONDAY', '09:00', '11:00')]);
    c.say('Okay we need to reschedule or add a new instructor');
    expect(c.state.phase).toBe('choose');
    c.say('add new availability');
    expect(c.text).toContain('Who is the instructor?');
  });
});

describe('rescheduling', () => {
  const windows = [
    window('w1', 'Dr. John Mukasa', 'MONDAY', '09:00:00', '11:00:00'),
    window('w2', 'Sarah Nakato', 'TUESDAY', '14:00:00', '16:00:00'),
    window('w3', 'Sarah Nakato', 'THURSDAY', '09:00:00', '10:00:00'),
  ];

  it('moves an instructor with one window to another day', () => {
    const c = chat(windows);
    c.say('reschedule Mukasa to Wednesday');
    expect(c.state.phase).toBe('confirm');
    expect(c.last.effects[0]).toMatchObject({ type: 'sync', open: true, editId: 'w1' });
    expect(c.form).toMatchObject({ facilitator: 'Dr. John Mukasa', dayOfWeek: 'WEDNESDAY', startsAt: '09:00', endsAt: '11:00' });
    expect(c.text).toContain('save these changes');
    const save = c.say('yes');
    expect(save.effects[0].bodies[0]).toMatchObject({ id: 'w1', body: { dayOfWeek: 'WEDNESDAY' } });
    c.done({ type: 'saved' });
    expect(c.text).toContain('Saved');
  });

  it('changes just the times of a window', () => {
    const c = chat(windows);
    c.say('change Mukasa to 10am to 12pm');
    expect(c.form).toMatchObject({ dayOfWeek: 'MONDAY', startsAt: '10:00', endsAt: '12:00' });
  });

  it('asks which window when an instructor has several', () => {
    const c = chat(windows);
    c.say('reschedule Sarah Nakato');
    expect(c.state.phase).toBe('pick');
    expect(c.text).toContain('2 windows');
    c.say('thursday');
    expect(c.state.targetId).toBe('w3');
    expect(c.text).toContain('What should change');
    c.say('make it 10 to 11');
    expect(c.form).toMatchObject({ dayOfWeek: 'THURSDAY', startsAt: '10:00', endsAt: '11:00' });
  });

  it('picks the right window by day and moves it', () => {
    const c = chat(windows);
    c.say('move Sarah Nakato Thursday to Friday');
    expect(c.state.targetId).toBe('w3');
    expect(c.form.dayOfWeek).toBe('FRIDAY');
  });

  it('asks whose schedule when no name is given, and explains when nothing matches', () => {
    const c = chat(windows);
    c.say('I want to reschedule an instructor');
    expect(c.state.phase).toBe('locate');
    c.say('Nakato');
    expect(c.state.phase).toBe('pick');

    const d = chat(windows);
    d.say('reschedule Kiggundu');
    expect(d.text).toContain("couldn't find");
    expect(d.state.phase).toBe('locate');
  });
});

describe('removing and listing', () => {
  const windows = [
    window('w1', 'John Okello', 'MONDAY', '09:00:00', '11:00:00'),
    window('w2', 'Sarah Nakato', 'TUESDAY', '14:00:00', '16:00:00'),
  ];

  it('confirms before removing', () => {
    const c = chat(windows);
    c.say('remove Okello');
    expect(c.state.phase).toBe('confirm-remove');
    expect(c.text).toContain("can't be undone");
    const out = c.say('yes');
    expect(out.effects).toEqual([{ type: 'remove', ids: ['w1'] }]);
    c.done({ type: 'removed', count: 1 });
    expect(c.state.phase).toBe('idle');
  });

  it('keeps the window when the officer says no', () => {
    const c = chat(windows);
    c.say('delete Sarah Nakato on Tuesday');
    const out = c.say('no');
    expect(out.effects).toEqual([]);
    expect(c.state.phase).toBe('idle');
  });

  it('lists schedules, optionally for one person', () => {
    const c = chat(windows);
    c.say('who is available on Tuesday');
    expect(c.text).toContain('Sarah Nakato');
    expect(c.text).not.toContain('John Okello');
  });

  it('greets and explains itself', () => {
    const c = chat(windows);
    c.say('hello');
    expect(c.text).toContain('Navi');
    expect(c.last.chips).toContain('Add availability');
  });
});

describe('opening the form straight away and filling it as the officer speaks', () => {
  it('opens a blank form the moment the officer asks to add, then asks who', () => {
    const c = chat();
    c.say('I want to add an availability');
    expect(c.last.effects).toHaveLength(1);
    expect(c.last.effects[0]).toMatchObject({ type: 'sync', open: true, editId: null });
    expect(c.form).toMatchObject({ facilitator: '', startsAt: '', endsAt: '', effectiveFrom: '', effectiveTo: '' });
    expect(c.last.say).toEqual(['Opening the availability form.']);
    expect(c.last.sayAfter).toEqual(['Who is the instructor?']);
  });

  it('fills each field as it is answered, acknowledges it, and only then asks the next question', () => {
    const c = chat();
    c.say('I want to add an availability');
    c.say('John Okello');
    expect(c.form.facilitator).toBe('John Okello');
    expect(c.last.effects[0]).toMatchObject({ type: 'sync', open: false, patch: { facilitator: 'John Okello' } });
    expect(c.last.sayAfter[0]).toBe('Got it: John Okello.');
    expect(c.last.sayAfter[1]).toContain('Which day');
    c.say('Tuesdays');
    expect(c.form.dayOfWeek).toBe('TUESDAY');
    c.say('from nine to one');
    expect(c.form).toMatchObject({ startsAt: '09:00', endsAt: '13:00' });
    c.say('today');
    expect(c.form.effectiveFrom).toBe('2027-01-01');
    c.say('no end date');
    expect(c.state.phase).toBe('confirm');
    expect(c.form).toMatchObject({ facilitator: 'John Okello', dayOfWeek: 'TUESDAY', effectiveTo: '' });
  });

  it('loads a saved window into the form straight away when rescheduling', () => {
    const c = chat([window('w1', 'Dr. John Mukasa', 'MONDAY', '09:00:00', '11:00:00')]);
    c.say('I want to reschedule Mukasa');
    expect(c.last.effects[0]).toMatchObject({ type: 'sync', open: true, editId: 'w1' });
    expect(c.form).toMatchObject({ facilitator: 'Dr. John Mukasa', startsAt: '09:00' });
    expect(c.text).toContain('What should change');
  });

  it('reopens a fresh form for the next day after a multi-day save', () => {
    const c = chat();
    c.say('Add Mary Namutebi on Monday and Wednesday 9am to 11am from today no end date');
    c.say('yes');
    c.done({ type: 'saved' });
    expect(c.last.effects[0]).toMatchObject({ type: 'sync', open: true });
    expect(c.form).toMatchObject({ facilitator: 'Mary Namutebi', dayOfWeek: 'WEDNESDAY', startsAt: '09:00', endsAt: '11:00' });
  });
});

describe('direct commands while the form is open', () => {
  const fill = () => {
    const c = chat();
    c.say('Add Mary Namutebi on Monday 9am to 11am from today no end date');
    return c;
  };

  it('clears a field on request and asks for it again', () => {
    const c = fill();
    c.say('clear the end time');
    expect(c.form.endsAt).toBe('');
    expect(c.text).toContain('Cleared the end time');
    expect(c.text).toContain('until what time');
    c.say('12');
    expect(c.form.endsAt).toBe('12:00');
  });

  it('treats clearing the end date as "no end date"', () => {
    const c = chat();
    c.say('Add Mary Namutebi on Monday 9am to 11am from today until 31 March');
    expect(c.form.effectiveTo).toBe('2027-03-31');
    c.say('clear the end date');
    expect(c.form.effectiveTo).toBe('');
    expect(c.state.phase).toBe('confirm');
  });

  it('closes the form on command without saving', () => {
    const c = fill();
    const out = c.say('close the form');
    expect(out.effects).toEqual([{ type: 'close' }]);
    expect(c.form).toBeNull();
    expect(c.state.phase).toBe('idle');
  });

  it('starts over with a blank form', () => {
    const c = fill();
    c.say('start over');
    expect(c.form).toMatchObject({ facilitator: '', startsAt: '', endsAt: '' });
    expect(c.text).toContain('Who is the instructor?');
  });

  it('reads the form back', () => {
    const c = chat();
    c.say('Add Mary Namutebi on Monday');
    c.say('what have you got so far');
    expect(c.text).toContain('So far I have instructor Mary Namutebi, Mondays');
  });

  it('saves on "save it" once everything is in, and says what is missing otherwise', () => {
    const c = chat();
    c.say('Add Mary Namutebi on Monday');
    c.say('save it');
    expect(c.text).toContain("I can't save yet — I still need the start time");
    const done = fill();
    expect(done.say('save it').effects[0].type).toBe('save');
  });

  it('changes a single field by command', () => {
    const c = fill();
    c.say('set the day to Thursday');
    expect(c.form.dayOfWeek).toBe('THURSDAY');
    c.say('make the end time 12pm');
    expect(c.form.endsAt).toBe('12:00');
  });

  it('understands spoken ordinal dates', () => {
    const c = chat();
    c.say('Add Mary Namutebi on Monday 9am to 11am starting January the fifth no end date');
    expect(c.form.effectiveFrom).toBe('2027-01-05');
  });
});

describe('choosing between what the browser might have heard', () => {
  const ctx = { windows: [window('w1', 'Sarah Nakato', 'MONDAY', '09:00:00', '13:00:00')], today };

  it('prefers the reading that answers the question asked', () => {
    const state = respond(initialState(), 'add Peter Okello', ctx).state; // now waiting for the day
    expect(bestHeard(state, ['Monday', 'Monde a'], ctx)).toBe('Monday');
    expect(bestHeard(state, ['blue chair', 'Tuesday'], ctx)).toBe('Tuesday');
  });

  it('keeps the browser’s first choice when every reading is equally good', () => {
    const state = respond(initialState(), 'add Peter Okello', ctx).state;
    expect(bestHeard(state, ['Monday', 'Tuesday'], ctx)).toBe('Monday');
  });

  it('copes with a single reading or none', () => {
    expect(bestHeard(initialState(), ['hello'], ctx)).toBe('hello');
    expect(bestHeard(initialState(), [], ctx)).toBe('');
  });
});
