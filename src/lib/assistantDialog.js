/*
 * The training assistant's conversation. Pure and synchronous: `respond` takes the current state plus
 * what the officer said and returns what to say, which quick replies to offer and which UI effects to
 * run. The component runs the effects and reports the outcome back through `afterEffect`, so every
 * decision stays testable without a browser.
 *
 *   Turn = { state, say, chips, effects, sayAfter, card, spoken }
 *   Effect = { type: 'sync', open, editId, patch }    open the form if needed, then fill the changed fields
 *          | { type: 'save', bodies: [{ id, body }] }
 *          | { type: 'remove', ids }
 *          | { type: 'close' }
 *
 * The form opens the moment the officer asks to add or change something, and each answer fills its field
 * straight away. `say` is shown first; `sayAfter` (and the review `card`) once the effects have finished,
 * so the next question appears next to the freshly filled field.
 */
import { resolveName } from './assistantMemory';
import { checkAvailability, dayName, formatDay, similarNames } from './availability';
import {
  DAYS, detectIntent, isAbort, isNo, isYes, matchSavedName, parseUtterance, wantsAll,
} from './assistantNlu';

const NAME_CHIPS = 5;
const NEW_PERSON = '(new)'; // the officer said this is a genuinely new instructor
const clock = (time) => (time ?? '').slice(0, 5);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const blankSlots = () => ({
  facilitator: '', days: [], startsAt: '', endsAt: '', effectiveFrom: '', effectiveTo: '', endAnswered: false,
});

export const initialState = () => ({
  phase: 'idle', // idle | choose | collect | name-check | locate | pick | confirm | confirm-remove | saving
  intent: null, // add | edit | remove
  slots: blankSlots(),
  expect: null,
  targetId: null,
  options: [],
  removeIds: [],
  dayIndex: 0,
  dirty: false,
  formShown: false,
  filled: null, // what the form currently holds, so only changes are pushed to it
  suggested: '',
  locate: { facilitator: '', days: [] },
});

const turn = (state, say = [], chips = [], extra = {}) => ({
  state, say: [].concat(say), chips, effects: [], sayAfter: [], card: null, spoken: '', ...extra,
});

/* ---------------------------------------------------------------- wording */

const windowLabel = (w) => `${dayName(w.dayOfWeek)} ${clock(w.startsAt)}–${clock(w.endsAt)}`;
const windowLine = (w) => `${w.facilitator} · ${windowLabel(w)} · ${w.effectiveFrom}${w.effectiveTo ? ` to ${w.effectiveTo}` : ' onward'}`;
const daysText = (days) => days.map((d) => `${dayName(d)}s`).join(' and ');

function describe(form) {
  const until = form.effectiveTo ? `until ${formatDay(form.effectiveTo)}` : 'with no end date';
  return `${form.facilitator} — every ${dayName(form.dayOfWeek)}, ${clock(form.startsAt)}–${clock(form.endsAt)}, from ${formatDay(form.effectiveFrom)} ${until}.`;
}

/** Short acknowledgement of what was just heard, so the officer knows it landed. */
function acknowledge(fields) {
  const parts = [];
  if (fields.facilitator) parts.push(fields.facilitator);
  const days = fields.newDay ? [fields.newDay] : fields.days;
  if (days?.length) parts.push(daysText(days));
  if (fields.startsAt && fields.endsAt) parts.push(`${fields.startsAt}–${fields.endsAt}`);
  else if (fields.startsAt) parts.push(`from ${fields.startsAt}`);
  else if (fields.endsAt) parts.push(`until ${fields.endsAt}`);
  if (fields.effectiveFrom) parts.push(`starting ${formatDay(fields.effectiveFrom)}`);
  if (fields.effectiveTo) parts.push(`until ${formatDay(fields.effectiveTo)}`);
  if (fields.noEndDate) parts.push('no end date');
  return parts.length ? [`Got it: ${parts.join(', ')}.`] : [];
}

export const INTRO = "Hi, I'm Navi. I add, reschedule or remove instructor availability. Type or speak, e.g. “Add Dr Mukasa on Mondays, 9am to 1pm.”";
const INTRO_CHIPS = ['Add availability', 'Reschedule availability', 'Remove availability', 'Who is available?'];
const DONE_CHIPS = ['Add availability', 'Reschedule availability', 'Remove availability'];

const savedNames = (ctx) => [...new Set(ctx.windows.map((w) => w.facilitator))];
/** Saved instructors plus the names Navi has learned in use: what it listens for. */
const knownNames = (ctx) => [...new Set([...savedNames(ctx), ...(ctx.memory?.names ?? [])])];
const NAME_FIX = /^\s*(?:no[,.\s]+)?(?:i\s+said|i\s+meant|it'?s|it\s+is|that'?s|the\s+name\s+is|(?:his|her)\s+name\s+is|(?:it\s+)?should\s+be)\s+([a-z][a-z.'-]*(?:\s+[a-z][a-z.'-]*){0,3}?)(?:[,\s]+not\b.*)?\s*[.!]*\s*$/i;
const NOT_A_NAME = /^(?:mon|tues?|wednes|thurs?|fri|satur|sun)day|^(?:today|tomorrow|yes|no|noon|midnight|none|nothing)$/i;
/** "No, it's Peter" / "I said Peter, not Peta" while Navi is asking about something else: the name being fixed. */
function spokenNameFix(text) {
  const match = NAME_FIX.exec(text);
  const name = match?.[1]?.trim();
  if (!name || NOT_A_NAME.test(name) || name.split(/\s+/).some((word) => NOT_A_NAME.test(word))) return '';
  return name.replace(/\b([a-z])/g, (letter) => letter.toUpperCase());
}
/** Applies what Navi has learned (corrections, known spellings) to a heard name. */
const snapName = (ctx, fields) => (fields.facilitator && ctx.memory
  ? { ...fields, facilitator: resolveName(fields.facilitator, ctx.memory, savedNames(ctx)) }
  : fields);
const nameChips = (ctx) => savedNames(ctx).slice(0, NAME_CHIPS);

/* ---------------------------------------------------------------- slots */

function merge(slots, fields, { edit = false, today } = {}) {
  const next = { ...slots, days: [...slots.days] };
  if (fields.facilitator) next.facilitator = fields.facilitator;
  const days = fields.newDay ? [fields.newDay] : fields.days;
  if (days?.length) next.days = edit ? [days[days.length - 1]] : days;
  if (fields.startsAt) next.startsAt = fields.startsAt;
  if (fields.endsAt) next.endsAt = fields.endsAt;
  if (fields.effectiveFrom) next.effectiveFrom = fields.effectiveFrom;
  if (fields.effectiveTo) { next.effectiveTo = fields.effectiveTo; next.endAnswered = true; }
  if (fields.noEndDate) { next.effectiveTo = ''; next.endAnswered = true; }
  if (fields.durationMin && next.startsAt && !fields.endsAt) {
    const [h, m] = next.startsAt.split(':').map(Number);
    const total = h * 60 + m + fields.durationMin;
    if (total < 1440) next.endsAt = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  }
  if (today && next.effectiveFrom && next.effectiveFrom < today && !edit) next.effectiveFrom = today;
  return next;
}

const hasFields = (fields) => Object.keys(fields).length > 0;
const dayOf = (state) => state.slots.days[state.dayIndex] ?? state.slots.days[0];
const formFor = (state) => ({
  facilitator: state.slots.facilitator,
  dayOfWeek: dayOf(state),
  startsAt: state.slots.startsAt,
  endsAt: state.slots.endsAt,
  effectiveFrom: state.slots.effectiveFrom,
  effectiveTo: state.slots.effectiveTo,
});
const bodyFor = (form) => ({ ...form, effectiveTo: form.effectiveTo || null });

const clampDay = (state, slots) => Math.min(state.dayIndex, Math.max(0, slots.days.length - 1));

function nextMissing(state) {
  const { slots } = state;
  if (!slots.facilitator) return 'facilitator';
  if (!slots.days.length) return 'days';
  if (!slots.startsAt) return 'startsAt';
  if (!slots.endsAt) return 'endsAt';
  if (!slots.effectiveFrom) return 'effectiveFrom';
  if (!slots.endAnswered) return 'effectiveTo';
  return null;
}

const FIELD_NAME = {
  facilitator: 'the instructor', days: 'the day', startsAt: 'the start time', endsAt: 'the end time',
  effectiveFrom: 'the start date', effectiveTo: 'the end date',
};

function question(field, state, ctx) {
  const name = state.slots.facilitator;
  const day = state.slots.days[state.dayIndex];
  switch (field) {
    case 'facilitator':
      return turn(state, 'Who is the instructor?', nameChips(ctx));
    case 'days':
      return turn(state, `Which day of the week is ${name} available?`, ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Weekdays']);
    case 'startsAt':
      return turn(state, `What time does ${name} become available${day ? ` on ${dayName(day)}s` : ''}?`, ['08:00', '09:00', '10:00', '14:00']);
    case 'endsAt':
      return turn(state, 'And until what time?', ['12:00', '13:00', '16:00', '17:00']);
    case 'effectiveFrom':
      return turn(state, 'From which date?', ['Today', 'Next Monday']);
    case 'effectiveTo':
      return turn(state, 'Any end date?', ['No end date']);
    default:
      return turn(state, 'What should change?', ['Change the day', 'Change the times', 'Change the dates', 'Change the instructor']);
  }
}

const ask = (state, field, ctx, lead = []) => {
  const next = { ...state, phase: 'collect', expect: field };
  const t = question(field, next, ctx);
  return { ...t, say: [...lead, ...t.say] };
};

function reviewCard(state, form, check) {
  const multi = state.intent === 'add' && state.slots.days.length > 1;
  return {
    title: state.intent === 'edit' ? 'Review the changes' : 'Review the availability',
    rows: [
      ['Instructor', form.facilitator],
      ['Day', `Every ${dayName(form.dayOfWeek)}${multi ? ` (${state.dayIndex + 1} of ${state.slots.days.length})` : ''}`],
      ['Time', `${clock(form.startsAt)}–${clock(form.endsAt)} · ${check.hours} ${check.hours === 1 ? 'hour' : 'hours'}`],
      ['From', formatDay(form.effectiveFrom)],
      ['Until', form.effectiveTo ? formatDay(form.effectiveTo) : 'No end date'],
    ],
  };
}

/** Decides the next move for an add/edit that has some slots filled in. */
function advance(state, ctx, lead = []) {
  const missing = nextMissing(state);
  if (missing === 'facilitator') return ask(state, missing, ctx, lead);
  if (state.intent === 'edit' && !state.dirty) return ask(state, 'change', ctx, lead);

  if (state.slots.facilitator && !state.suggested && state.intent === 'add') {
    const similar = similarNames(state.slots.facilitator, savedNames(ctx));
    if (similar.length) {
      return turn({ ...state, phase: 'name-check', suggested: similar[0], expect: null },
        [...lead, `I already have ${similar.map((n) => `“${n}”`).join(' / ')} saved. Is “${state.slots.facilitator}” the same person?`],
        [`Yes, ${similar[0]}`, 'No, new instructor']);
    }
  }
  if (missing) return ask(state, missing, ctx, lead);

  const form = formFor(state);
  const check = checkAvailability(form, ctx.windows, state.targetId);
  if (!check.valid) return fixProblem(state, check, ctx, lead);

  const remaining = state.slots.days.length - state.dayIndex;
  const verb = state.intent === 'edit' ? 'save changes' : 'add it';
  const chips = [`Yes, ${verb}`];
  if (state.intent === 'add' && remaining > 1) chips.push(`Yes, add all ${remaining} days`);
  chips.push('Change something', 'Cancel');

  return turn({ ...state, phase: 'confirm', expect: null }, lead, chips, {
    card: reviewCard(state, form, check),
    spoken: describe(form),
    sayAfter: [state.intent === 'edit' ? 'Shall I save these changes?' : 'Shall I add it?'],
  });
}

function fixProblem(state, check, ctx, lead) {
  const next = { ...state, slots: { ...state.slots } };
  if (check.errors.endsAt) {
    next.slots.endsAt = '';
    return ask(next, 'endsAt', ctx, [...lead, `The end time has to be after the start time (${check.startsAt}).`]);
  }
  if (check.errors.effectiveTo) {
    next.slots.effectiveTo = '';
    next.slots.endAnswered = false;
    return ask(next, 'effectiveTo', ctx, [...lead, `${check.errors.effectiveTo} Let's pick the end date again.`]);
  }
  return turn({ ...next, phase: 'collect', expect: 'conflict' },
    [...lead, `That clashes with an existing schedule: ${check.errors.overlap} What would you like to change?`],
    ['Change the times', 'Change the day', 'Cancel']);
}

/* ---------------------------------------------------------------- keeping the form in step */

const normaliseWindow = (w) => ({
  facilitator: w.facilitator, dayOfWeek: w.dayOfWeek, startsAt: clock(w.startsAt), endsAt: clock(w.endsAt),
  effectiveFrom: w.effectiveFrom, effectiveTo: w.effectiveTo ?? '',
});

/** What the page shows right after it opens the form: a blank add form, or the saved window. */
function baselineFor(state, ctx) {
  const saved = state.intent === 'edit' ? ctx.windows.find((w) => w.id === state.targetId) : null;
  return saved
    ? normaliseWindow(saved)
    : { facilitator: '', dayOfWeek: 'MONDAY', startsAt: '09:00', endsAt: '17:00', effectiveFrom: ctx.today, effectiveTo: '' };
}

function desiredForm(state) {
  const { slots } = state;
  const form = {
    facilitator: slots.facilitator,
    startsAt: slots.startsAt,
    endsAt: slots.endsAt,
    effectiveFrom: slots.effectiveFrom,
    effectiveTo: slots.endAnswered ? slots.effectiveTo : '',
  };
  const day = dayOf(state);
  if (day) form.dayOfWeek = day;
  return form;
}

const SYNC_IDLE = new Set(['idle', 'choose', 'locate', 'pick', 'confirm-remove']);

/**
 * Pushes whatever changed in the slots into the form: opens it on the first call, then fills only the
 * fields that differ. Questions move after the fill so they appear beside the field just completed.
 */
function withSync(t, ctx) {
  const s = t.state;
  const active = (s.intent === 'add' || (s.intent === 'edit' && s.targetId)) && !SYNC_IDLE.has(s.phase);
  if (!active) return t;

  const open = !s.formShown;
  const base = open ? baselineFor(s, ctx) : s.filled;
  const want = desiredForm(s);
  const patch = {};
  Object.keys(want).forEach((key) => { if (want[key] !== base[key]) patch[key] = want[key]; });
  const state = { ...s, formShown: true, filled: { ...base, ...want } };
  if (!open && Object.keys(patch).length === 0) return { ...t, state };

  const opening = open ? [s.intent === 'edit' ? 'Opening that schedule in the form.' : 'Opening the availability form.'] : [];
  return {
    ...t,
    state,
    effects: [{ type: 'sync', open, editId: s.intent === 'edit' ? s.targetId : null, patch }, ...t.effects],
    say: opening,
    sayAfter: [...t.say, ...t.sayAfter],
  };
}

/* ---------------------------------------------------------------- locating existing windows */

function findWindows(ctx, { facilitator, days }) {
  const wanted = (facilitator ?? '').toLowerCase().trim();
  const words = wanted.split(/[\s.]+/).filter((word) => word.length > 2);
  return ctx.windows.filter((w) => {
    const name = w.facilitator.toLowerCase();
    const nameOk = !wanted || name === wanted || name.includes(wanted)
      || (words.length > 0 && words.some((word) => name.split(/[\s.]+/).includes(word)));
    return nameOk && (!days?.length || days.includes(w.dayOfWeek));
  });
}

function startLocate(state, ctx, fields, purpose) {
  const locate = { facilitator: fields.facilitator ?? state.locate.facilitator, days: fields.days ?? state.locate.days };
  const base = { ...state, intent: purpose, locate, expect: null, dirty: false };
  const noun = purpose === 'remove' ? 'remove' : 'reschedule';

  if (!ctx.windows.length) {
    return turn(initialState(), `There are no instructor schedules saved yet, so there's nothing to ${noun}. Say “add availability” to create the first one.`, ['Add availability']);
  }
  if (!locate.facilitator && ctx.windows.length > 1) {
    return turn({ ...base, phase: 'locate' }, `Whose availability do you want to ${noun}?`, nameChips(ctx));
  }
  const matches = findWindows(ctx, locate);
  if (matches.length === 0) {
    const known = savedNames(ctx);
    const who = locate.facilitator ? `“${locate.facilitator}”` : 'that';
    const dayPart = locate.days.length ? ` on ${locate.days.map(dayName).join(' / ')}` : '';
    return turn({ ...base, phase: 'locate' },
      `I couldn't find a saved window for ${who}${dayPart}. Saved instructors: ${known.join(', ')}. Which one do you mean?`, known.slice(0, NAME_CHIPS));
  }
  if (matches.length > 1 && purpose === 'remove' && wantsAll(fields.raw ?? '')) {
    return confirmRemove({ ...base, options: matches, removeIds: matches.map((w) => w.id) });
  }
  if (matches.length > 1) {
    const options = matches.slice(0, 8);
    return turn({ ...base, phase: 'pick', options },
      [`${matches[0].facilitator} has ${plural(matches.length, 'window')}. Which one do you mean?`, ...options.map((w, i) => `${i + 1}. ${windowLine(w)}`)],
      options.map((w) => `${dayName(w.dayOfWeek).slice(0, 3)} ${clock(w.startsAt)}–${clock(w.endsAt)}`));
  }
  return pickTarget(base, ctx, matches[0], fields);
}

function pickTarget(state, ctx, window, fields = {}) {
  if (state.intent === 'remove') return confirmRemove({ ...state, options: [window], removeIds: [window.id] });
  const slots = {
    facilitator: window.facilitator,
    days: [window.dayOfWeek],
    startsAt: clock(window.startsAt),
    endsAt: clock(window.endsAt),
    effectiveFrom: window.effectiveFrom,
    effectiveTo: window.effectiveTo ?? '',
    endAnswered: true,
  };
  const change = { ...fields };
  delete change.facilitator; // the name only picked the window
  if (fields.newDay) change.days = [fields.newDay];
  else delete change.days; // a single day mentioned while locating is the one already on file
  const merged = merge(slots, change, { edit: true });
  const dirty = JSON.stringify(merged) !== JSON.stringify(slots);
  return advance({ ...state, phase: 'collect', targetId: window.id, slots: merged, dirty, dayIndex: 0, options: [], formShown: false, filled: null }, ctx,
    [`Found ${window.facilitator}'s ${windowLabel(window)} window.`]);
}

function confirmRemove(state) {
  const lines = state.options.map(windowLine);
  const what = state.options.length === 1 ? 'this window' : `these ${state.options.length} windows`;
  return turn({ ...state, phase: 'confirm-remove' },
    [`Remove ${what}?`, ...lines, "This can't be undone."], ['Yes, remove it', 'No, keep it']);
}

/* ---------------------------------------------------------------- listing */

function listWindows(ctx, fields) {
  const matches = findWindows(ctx, { facilitator: fields.facilitator, days: fields.days });
  if (!ctx.windows.length) return ['No instructor schedules are saved yet.'];
  if (!matches.length) return [`I couldn't find any matching windows. Saved instructors: ${savedNames(ctx).join(', ')}.`];
  const shown = matches.slice(0, 12);
  return [`${plural(matches.length, 'window')}${matches.length > shown.length ? ` (showing ${shown.length})` : ''}:`, ...shown.map(windowLine)];
}

/* ---------------------------------------------------------------- direct commands */

const CLOSE_CMD = /(?:\b(?:close|hide|dismiss|shut)\b.*\b(?:form|dialog|window|popup|pop-up|it)\b|^\s*close\s*$)/;
const RESET_CMD = /\b(?:start (?:over|again|afresh)|from scratch|(?:clear|reset|empty|wipe) (?:the |this )?(?:form|everything|all)|reset (?:it|everything))\b/;
const CLEAR_CMD = /\b(?:clear|erase|empty|reset|delete|remove|wipe|undo)\s+(?:the\s+|my\s+)?(instructor(?:'s)? name|instructor|facilitator|trainer|name|day|start time|end time|start date|end date|effective from|effective to|start|end|times?|dates?)\b/;
const READBACK_CMD = /\b(?:read (?:it |that |them )?back|what (?:have you got|did you (?:get|fill|put)|do you have|is (?:filled|in the form)|'?s (?:filled|in the form))|so far|summar(?:y|ise|ize)|repeat (?:the )?(?:details|form|summary))\b/;
const HELP_CMD = /\b(?:what can you do|what should i say|how does this work|help me)\b/;
const SAVE_CMD = /^\s*(?:please\s+)?(?:save|submit|finish|done)\b/;

function summarySoFar(state) {
  const s = state.slots;
  const parts = [];
  if (s.facilitator) parts.push(`instructor ${s.facilitator}`);
  if (s.days.length) parts.push(daysText(s.days));
  if (s.startsAt && s.endsAt) parts.push(`${s.startsAt} to ${s.endsAt}`);
  else if (s.startsAt) parts.push(`from ${s.startsAt}`);
  if (s.effectiveFrom) parts.push(`starting ${formatDay(s.effectiveFrom)}`);
  if (s.endAnswered) parts.push(s.effectiveTo ? `until ${formatDay(s.effectiveTo)}` : 'no end date');
  return parts.length ? `So far I have ${parts.join(', ')}.` : "I haven't filled anything in yet.";
}

function clearField(state, noun) {
  const slots = { ...state.slots, days: [...state.slots.days] };
  let label = '';
  if (/instructor|facilitator|trainer|name/.test(noun)) { slots.facilitator = ''; label = 'the instructor'; }
  else if (/^day/.test(noun)) { slots.days = []; label = 'the day'; }
  else if (/start time|^start$/.test(noun)) { slots.startsAt = ''; label = 'the start time'; }
  else if (/end time|^end$/.test(noun)) { slots.endsAt = ''; label = 'the end time'; }
  else if (/start date|effective from/.test(noun)) { slots.effectiveFrom = ''; label = 'the start date'; }
  else if (/end date|effective to/.test(noun)) { slots.effectiveTo = ''; slots.endAnswered = true; label = 'the end date — there is now no end date'; }
  else if (/times/.test(noun)) { slots.startsAt = ''; slots.endsAt = ''; label = 'the times'; }
  else if (/dates/.test(noun)) { slots.effectiveFrom = ''; slots.effectiveTo = ''; slots.endAnswered = false; label = 'the dates'; }
  return { slots, label };
}

/** Commands that work at any point while a form is being filled in. Returns a Turn, or null. */
function handleCommand(state, ctx, text) {
  const lower = text.toLowerCase();
  const edit = state.intent === 'edit';

  if (HELP_CMD.test(lower)) return advance(state, ctx, [INTRO]);
  if (CLOSE_CMD.test(lower)) return abort(state, 'Closed the form. Nothing was saved.');

  if (RESET_CMD.test(lower)) {
    if (edit) {
      const saved = ctx.windows.find((w) => w.id === state.targetId);
      if (saved) return pickTarget({ ...state, formShown: true, filled: state.filled }, ctx, saved, {});
    }
    return advance({ ...state, slots: blankSlots(), dayIndex: 0, suggested: '', dirty: false }, ctx, ['Okay, starting again.']);
  }

  const clear = lower.match(CLEAR_CMD);
  if (clear && !/\bfrom the schedule\b/.test(lower)) {
    const { slots, label } = clearField(state, clear[1]);
    return advance({ ...state, slots, dirty: true, suggested: slots.facilitator ? state.suggested : '' }, ctx, [`Cleared ${label}.`]);
  }

  if (READBACK_CMD.test(lower)) return advance(state, ctx, [summarySoFar(state)]);

  if (SAVE_CMD.test(lower) && state.phase === 'collect') {
    const missing = nextMissing(state);
    if (missing) {
      return ask(state, missing, ctx, [`I can't save yet — I still need ${FIELD_NAME[missing]}.`]);
    }
    return handleConfirm({ ...state, phase: 'confirm' }, ctx, 'yes');
  }
  return null;
}

/* ---------------------------------------------------------------- entry points */

function abort(state, text = 'No problem, I left everything as it was.') {
  const effects = state.formShown ? [{ type: 'close' }] : [];
  return turn(initialState(), text, DONE_CHIPS, { effects });
}

function startAdd(state, ctx, fields) {
  const slots = merge(blankSlots(), fields, { today: ctx.today });
  return advance({ ...initialState(), intent: 'add', slots }, ctx, acknowledge(fields));
}

function startFromIdle(state, ctx, text) {
  const intent = detectIntent(text);
  if (intent === 'help' || HELP_CMD.test(text.toLowerCase())) return turn(initialState(), INTRO, INTRO_CHIPS);

  const names = knownNames(ctx);
  const editing = intent === 'edit' || intent === 'remove';
  const parsed = parseUtterance(text, { today: ctx.today, names, intent: editing ? 'edit' : null, partialNames: editing });
  parsed.fields = editing ? parsed.fields : snapName(ctx, parsed.fields);
  const fields = { ...parsed.fields, raw: text };

  if (intent === 'list') return turn(initialState(), listWindows(ctx, fields), DONE_CHIPS);
  if (intent === 'remove') return startLocate(initialState(), ctx, fields, 'remove');
  if (intent === 'edit') return startLocate(initialState(), ctx, fields, 'edit');
  if (intent === 'either') {
    const slots = merge(blankSlots(), { ...parsed.fields, facilitator: matchSavedName(text, names, { partial: false }) || undefined }, { today: ctx.today });
    return turn({ ...initialState(), phase: 'choose', slots, locate: { facilitator: fields.facilitator ?? '', days: fields.days ?? [] } },
      'Do you want to add availability for a new instructor, or reschedule one that is already saved?', ['Add new availability', 'Reschedule existing']);
  }
  if (intent === 'add' || hasFields(parsed.fields)) return startAdd(state, ctx, parsed.fields);
  return turn(initialState(), "I'm not sure what you'd like to do. I can add, reschedule or remove instructor availability.", INTRO_CHIPS);
}

function handleChoose(state, ctx, text) {
  const t = text.toLowerCase();
  if (/\b(resched|existing|change|saved|edit|update|move)\b/.test(t)) {
    return startLocate({ ...initialState(), locate: state.locate }, ctx, { ...state.locate }, 'edit');
  }
  if (/\b(add|new|create)\b/.test(t)) return advance({ ...initialState(), intent: 'add', slots: state.slots }, ctx);
  return turn(state, 'Please choose: add a new instructor, or reschedule an existing one.', ['Add new availability', 'Reschedule existing']);
}

function handleNameCheck(state, ctx, text) {
  if (isYes(text)) {
    const slots = { ...state.slots, facilitator: state.suggested };
    return advance({ ...state, slots }, ctx, [`Using ${state.suggested}.`]);
  }
  return advance({ ...state, suggested: NEW_PERSON }, ctx);
}

function handleCollect(state, ctx, text) {
  if (isAbort(text) && !/\b(start (?:over|again)|clear|reset)\b/i.test(text)) return abort(state);
  const edit = state.intent === 'edit';
  const lower = text.toLowerCase();

  // Quick replies that reopen a field.
  if (/\bchange the (?:time|times)\b/.test(lower) || (state.expect === 'change' && /\btimes?\b/.test(lower) && !/\d/.test(lower))) {
    const slots = { ...state.slots, startsAt: '', endsAt: '' };
    return ask({ ...state, slots, dirty: true }, 'startsAt', ctx, ['Okay — what are the new start and end times? You can say “10am to 1pm”.']);
  }
  if (/\bchange the day\b/.test(lower) || (state.expect === 'change' && /\bday\b/.test(lower) && !/\d/.test(lower))) {
    const slots = { ...state.slots, days: [] };
    return ask({ ...state, slots, dirty: true, dayIndex: 0 }, 'days', ctx, ['Okay — which day should it be?']);
  }
  if (/\bchange the dates?\b/.test(lower) || (state.expect === 'change' && /\bdates?\b/.test(lower) && !/\d/.test(lower))) {
    const slots = { ...state.slots, effectiveFrom: '', effectiveTo: '', endAnswered: false };
    return ask({ ...state, slots, dirty: true }, 'effectiveFrom', ctx, ['Okay — from which date?']);
  }
  if (/\bchange the (?:instructor|name)\b/.test(lower) || (state.expect === 'change' && /\b(instructor|name)\b/.test(lower))) {
    return ask({ ...state, slots: { ...state.slots, facilitator: '' }, dirty: true }, 'facilitator', ctx, ['Okay — who should it be?']);
  }

  const command = handleCommand(state, ctx, text);
  if (command) return command;

  if (state.expect === 'effectiveTo' && (isNo(text) || /^\s*(?:none|nothing|nope|no)\b/i.test(text))) {
    return advance({ ...state, slots: { ...state.slots, effectiveTo: '', endAnswered: true } }, ctx, ['Got it: no end date.']);
  }

  const expect = state.expect && state.expect !== 'change' && state.expect !== 'conflict' ? state.expect : null;
  const parsed = parseUtterance(text, {
    today: ctx.today,
    names: knownNames(ctx),
    expect: state.expect === 'change' ? 'change' : expect,
    intent: edit ? 'edit' : null,
    partialNames: edit,
  });
  const fix = !edit && state.slots.facilitator ? spokenNameFix(text) : '';
  const fields = edit ? { ...parsed.fields } : snapName(ctx, fix ? { ...parsed.fields, facilitator: fix } : parsed.fields);
  if (edit && expect !== 'facilitator') delete fields.facilitator;
  if (!hasFields(fields)) {
    const again = question(state.expect === 'conflict' ? 'change' : state.expect ?? 'change', state, ctx);
    // the first miss repeats the question; further misses stay short so a noisy room doesn't get nagged
    if (state.missed) return turn({ ...state, missed: true }, ['Still nothing I can use. Try again, or type it.'], again.chips);
    return turn({ ...state, missed: true }, ["Sorry, I didn't catch that.", ...again.say], again.chips);
  }
  const slots = merge(state.slots, fields, { edit, today: ctx.today });
  const changedIdentity = fields.facilitator && fields.facilitator !== state.slots.facilitator && !edit;
  const result = advance({ ...state, slots, dirty: true, suggested: changedIdentity ? '' : state.suggested, dayIndex: clampDay(state, slots) }, ctx, acknowledge(fields));
  // a name replaced by a very similar one is a correction: tell the page so it can remember it
  return changedIdentity && state.slots.facilitator ? { ...result, learn: { alias: [state.slots.facilitator, fields.facilitator] } } : result;
}

function handleConfirm(state, ctx, text) {
  if (isAbort(text) && !/\b(start (?:over|again)|clear|reset)\b/i.test(text)) return abort(state);
  const command = handleCommand(state, ctx, text);
  if (command) return command;

  const parsed = parseUtterance(text, { today: ctx.today, names: savedNames(ctx), intent: state.intent === 'edit' ? 'edit' : null, partialNames: false });
  const fields = { ...parsed.fields };
  // Once the form is filled in, only an already-saved name counts as a name change.
  if (!matchSavedName(text, savedNames(ctx), { partial: false })) delete fields.facilitator;
  if (state.intent === 'edit') delete fields.facilitator;
  const yes = isYes(text);

  if (yes && !hasFields(fields)) {
    const remaining = state.slots.days.slice(state.dayIndex);
    const all = state.intent === 'add' && remaining.length > 1 && wantsAll(text);
    const forms = (all ? remaining : [dayOf(state)]).map((day) => ({ ...formFor(state), dayOfWeek: day }));
    const checks = forms.map((form) => checkAvailability(form, ctx.windows, state.targetId));
    const bad = checks.findIndex((check) => !check.valid);
    if (bad >= 0) return advance({ ...state, phase: 'collect' }, ctx, [`${dayName(forms[bad].dayOfWeek)} doesn't work yet.`]);
    return turn({ ...state, phase: 'saving', saveCount: forms.length }, state.intent === 'edit' ? 'Saving the changes…' : `Adding ${forms.length > 1 ? `${forms.length} windows` : 'it'}…`, [], {
      effects: [{ type: 'save', bodies: forms.map((form) => ({ id: state.targetId, body: bodyFor(form) })) }],
    });
  }
  if (hasFields(fields)) {
    const slots = merge(state.slots, fields, { edit: state.intent === 'edit', today: ctx.today });
    return advance({ ...state, slots, dirty: true, dayIndex: clampDay(state, slots) }, ctx, acknowledge(fields));
  }
  if (isNo(text) || /\bchange something\b/i.test(text)) {
    return turn({ ...state, phase: 'collect', expect: 'change' }, 'Sure — what should I change?', ['Change the day', 'Change the times', 'Change the dates', 'Change the instructor']);
  }
  return turn(state, 'Say “yes” to confirm, or tell me what to change.', [`Yes, ${state.intent === 'edit' ? 'save changes' : 'add it'}`, 'Change something', 'Cancel']);
}

function handlePick(state, ctx, text) {
  if (isAbort(text)) return abort(state);
  const number = text.match(/\b(?:no\.?\s*)?(\d)\b/);
  let chosen = number && !/:/.test(text) ? state.options[Number(number[1]) - 1] : null;
  if (!chosen) {
    const parsed = parseUtterance(text, { today: ctx.today, names: [], intent: 'edit' }).fields;
    const candidates = state.options.filter((w) => (!parsed.days?.length || parsed.days.includes(w.dayOfWeek))
      && (!parsed.startsAt || clock(w.startsAt) === parsed.startsAt)
      && (!parsed.endsAt || clock(w.endsAt) === parsed.endsAt));
    if (candidates.length === 1 && (parsed.days || parsed.startsAt || parsed.endsAt)) [chosen] = candidates;
  }
  if (!chosen) {
    return turn(state, 'Which one? Say the number, or the day and time.', state.options.map((w) => `${dayName(w.dayOfWeek).slice(0, 3)} ${clock(w.startsAt)}–${clock(w.endsAt)}`));
  }
  return pickTarget(state, ctx, chosen, {});
}

function handleLocate(state, ctx, text) {
  if (isAbort(text)) return abort(state);
  const parsed = parseUtterance(text, { today: ctx.today, names: savedNames(ctx), expect: 'facilitator', intent: 'edit' }).fields;
  const known = matchSavedName(text, savedNames(ctx));
  const fields = { ...parsed, facilitator: known || parsed.facilitator };
  if (!fields.facilitator) return turn(state, "I didn't catch a name. Which instructor?", nameChips(ctx));
  return startLocate(state, ctx, { ...fields, days: parsed.days ?? state.locate.days }, state.intent);
}

function handleConfirmRemove(state, ctx, text) {
  if (isYes(text)) {
    return turn({ ...state, phase: 'saving' }, 'Removing…', [], { effects: [{ type: 'remove', ids: state.removeIds }] });
  }
  return abort(state, 'Okay, I kept it.');
}

function route(state, text, ctx) {
  switch (state.phase) {
    case 'choose': return isAbort(text) ? abort(state) : handleChoose(state, ctx, text);
    case 'name-check': return isAbort(text) ? abort(state) : handleNameCheck(state, ctx, text);
    case 'collect': return handleCollect(state, ctx, text);
    case 'locate': return handleLocate(state, ctx, text);
    case 'pick': return handlePick(state, ctx, text);
    case 'confirm': return handleConfirm(state, ctx, text);
    case 'confirm-remove': return handleConfirmRemove(state, ctx, text);
    case 'saving': return turn(state, 'One moment — still saving.');
    default: return startFromIdle(state, ctx, text);
  }
}

/**
 * @param {object} state  current dialog state
 * @param {string} text   what the officer said or typed
 * @param {{ windows: object[], today: string }} ctx
 */
export function respond(state, text, ctx) {
  const input = String(text ?? '').trim();
  if (!input) return turn(state);
  const result = withSync(route(state, input, ctx), ctx);
  if (!result.state.missed || result.say.some((line) => /didn't catch|Still nothing/.test(line))) return result;
  return { ...result, state: { ...result.state, missed: false } };
}

/** How well the dialog makes sense of a phrase right now: 0 = not at all, higher = more of it understood. */
export function understanding(state, text, ctx) {
  const result = respond(state, text, ctx);
  if (result.say.some((line) => /didn't catch|Still nothing/.test(line))) return 0;
  return 1
    + (result.state.phase !== state.phase ? 1 : 0)
    + (result.state.expect !== state.expect ? 1 : 0);
}

/** Of the browser's readings of one phrase, the one the dialog understands best (the browser's own first choice wins a tie). */
export function bestHeard(state, readings, ctx) {
  const list = [...new Set(readings.filter(Boolean))];
  if (list.length < 2) return list[0] ?? '';
  let best = list[0];
  let bestScore = understanding(state, best, ctx);
  for (const reading of list.slice(1)) {
    const score = understanding(state, reading, ctx);
    if (score > bestScore) { best = reading; bestScore = score; }
  }
  return best;
}

function outcome(state, event, ctx) {
  if (event.type === 'failed') {
    return turn({ ...state, phase: state.intent === 'remove' ? 'confirm-remove' : 'confirm' },
      `That didn't work: ${event.error} Want to try again?`,
      state.intent === 'remove' ? ['Yes, remove it', 'No, keep it'] : ['Yes, try again', 'Change something', 'Cancel']);
  }
  if (event.type === 'removed') {
    return turn(initialState(), `Removed. ${plural(event.count, 'window')} deleted. Anything else?`, DONE_CHIPS);
  }
  if (event.type === 'saved') {
    const form = formFor(state);
    const added = state.saveCount ?? 1;
    const remaining = state.slots.days.length - state.dayIndex - added;
    if (state.intent === 'add' && remaining > 0) {
      // the page clears its form after a save, so the next day reopens a fresh one
      const next = { ...state, phase: 'collect', dayIndex: state.dayIndex + added, saveCount: undefined, formShown: false, filled: null };
      return advance(next, ctx, [`Added ${dayName(form.dayOfWeek)}. Next up: ${dayName(next.slots.days[next.dayIndex])}.`]);
    }
    const done = state.intent === 'edit' ? 'Saved' : added > 1 ? `Added ${added} windows` : 'Added';
    return turn(initialState(), [`${done}. ${added > 1 ? `${state.slots.facilitator} now has those days under Configured schedules.` : describe(form)}`, 'Anything else?'], DONE_CHIPS);
  }
  return turn(state);
}

/** Outcome of an effect, reported by the component. */
export function afterEffect(state, event, ctx) {
  return withSync(outcome(state, event, ctx), ctx);
}

export { DAYS };
