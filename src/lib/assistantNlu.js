/*
 * Understanding for the training assistant. Pure functions, no network: everything the officer says
 * (typed or dictated) is turned into instructor-availability fields right in the browser.
 *
 *   parseUtterance(text, { today, names, expect, intent }) -> { fields, ... }
 *
 * `expect` is the field the assistant just asked about, so a bare answer such as "9" or "Mukasa" is
 * understood in context.
 */

export const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

const DAY_WORDS = {
  monday: 'MONDAY', mon: 'MONDAY', tuesday: 'TUESDAY', tue: 'TUESDAY', tues: 'TUESDAY',
  wednesday: 'WEDNESDAY', wed: 'WEDNESDAY', weds: 'WEDNESDAY', thursday: 'THURSDAY', thu: 'THURSDAY',
  thur: 'THURSDAY', thurs: 'THURSDAY', friday: 'FRIDAY', fri: 'FRIDAY', saturday: 'SATURDAY', sat: 'SATURDAY',
  sunday: 'SUNDAY', sun: 'SUNDAY',
};
const DAY_RE = Object.keys(DAY_WORDS).sort((a, b) => b.length - a.length).join('|');

const MONTHS = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4, may: 5, june: 6, jun: 6,
  july: 7, jul: 7, august: 8, aug: 8, september: 9, sept: 9, sep: 9, october: 10, oct: 10,
  november: 11, nov: 11, december: 12, dec: 12,
};
const MONTH_RE = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');

const WORD_NUM = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
};
const NUM_WORD_RE = Object.keys(WORD_NUM).sort((a, b) => b.length - a.length).join('|');
const toNum = (value) => (/^\d+$/.test(value) ? Number(value) : WORD_NUM[value]);

/* ---------------------------------------------------------------- text helpers */

export function normalise(text) {
  return ` ${String(text ?? '').toLowerCase()} `
    .replace(/[’‘`]/g, "'")
    .replace(/\b([ap])\.\s?m\b\.?/g, '$1m')
    .replace(/[,;!?]+/g, ' ')
    .replace(/\s+/g, ' ');
}

/** Blank out matched spans so later passes do not read the same words twice. */
const blank = (text, from, to) => text.slice(0, from) + ' '.repeat(to - from) + text.slice(to);

/* ---------------------------------------------------------------- dates */

const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const utc = (value) => new Date(`${value}T00:00:00Z`);

export function addDays(value, days) {
  const date = utc(value);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const weekdayIndex = (value) => (utc(value).getUTCDay() + 6) % 7; // Monday = 0
const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const validDate = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);

/** The next date on or after `today` that falls on month/day (this year, else next). */
function upcoming(today, month, day) {
  const year = Number(today.slice(0, 4));
  if (!validDate(year, month, day)) return validDate(year + 1, month, day) ? iso(year + 1, month, day) : null;
  const candidate = iso(year, month, day);
  return candidate >= today ? candidate : (validDate(year + 1, month, day) ? iso(year + 1, month, day) : null);
}

function nextWeekday(today, day, { strict }) {
  const target = DAYS.indexOf(day);
  let delta = (target - weekdayIndex(today) + 7) % 7;
  if (strict && delta === 0) delta = 7;
  return addDays(today, delta);
}

const TO_CUE = /(?:until|till|til|up to|through|thru|ending|ends?|finishing|expires?|to)\s*(?:on\s*)?(?:the\s*)?$/;
const FROM_CUE = /(?:from|starting|starts?|beginning|begins?|effective|commencing|since|on|with)\s*(?:the\s*)?$/;

function cueBefore(text, index) {
  const before = text.slice(Math.max(0, index - 28), index);
  if (TO_CUE.test(before)) return 'to';
  if (FROM_CUE.test(before)) return 'from';
  return null;
}

const ORDINALS = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
  eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17,
  eighteenth: 18, nineteenth: 19, twentieth: 20, thirtieth: 30,
};
const ORDINAL_RE = `(?:(?:twenty|thirty)[ -](?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth)|${Object.keys(ORDINALS).join('|')})`;
const ordinalValue = (word) => {
  const parts = word.split(/[ -]/);
  return parts.length === 2 ? (parts[0] === 'twenty' ? 20 : 30) + ORDINALS[parts[1]] : ORDINALS[parts[0]];
};

/** "january the fifth" -> "january 5" (only next to a month, so "the first time" is left alone). */
function digitiseOrdinals(text) {
  return text
    .replace(new RegExp(`\\b(${MONTH_RE})\\s+(?:the\\s+)?(${ORDINAL_RE})\\b`, 'g'), (_, month, word) => `${month} ${ordinalValue(word)}`)
    .replace(new RegExp(`\\b(?:the\\s+)?(${ORDINAL_RE})\\s+(?:of\\s+)?(${MONTH_RE})\\b`, 'g'), (_, word, month) => `${ordinalValue(word)} ${month}`);
}

/** Finds every date mentioned. Returns [{ iso, index, end, cue }] in reading order. */
function findDates(rawText, today) {
  const text = digitiseOrdinals(rawText);
  const found = [];
  const push = (match, value, extra = {}) => {
    if (value) found.push({ iso: value, index: match.index, end: match.index + match[0].length, cue: cueBefore(text, match.index), ...extra });
  };
  const run = (regex, build) => {
    for (const match of text.matchAll(regex)) {
      if (!found.some((f) => match.index < f.end && match.index + match[0].length > f.index)) push(match, build(match));
    }
  };

  run(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m) => (validDate(+m[1], +m[2], +m[3]) ? iso(+m[1], +m[2], +m[3]) : null));
  run(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4}|\d{2})\b/g, (m) => {
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return validDate(year, +m[2], +m[1]) ? iso(year, +m[2], +m[1]) : null;
  });
  run(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s+)?(${MONTH_RE})\\b\\.?(?:\\s*,?\\s*(\\d{4}))?`, 'g'), (m) => {
    const month = MONTHS[m[2]];
    const day = Number(m[1]);
    return m[3] ? (validDate(+m[3], month, day) ? iso(+m[3], month, day) : null) : upcoming(today, month, day);
  });
  run(new RegExp(`\\b(${MONTH_RE})\\b\\.?\\s*(\\d{1,2})(?:st|nd|rd|th)?\\b(?:\\s*,?\\s*(\\d{4}))?`, 'g'), (m) => {
    const month = MONTHS[m[1]];
    const day = Number(m[2]);
    return m[3] ? (validDate(+m[3], month, day) ? iso(+m[3], month, day) : null) : upcoming(today, month, day);
  });
  run(new RegExp(`\\bend of (?:the )?(${MONTH_RE})\\b(?:\\s*,?\\s*(\\d{4}))?`, 'g'), (m) => {
    const month = MONTHS[m[1]];
    const year = m[2] ? Number(m[2]) : Number(today.slice(0, 4));
    let date = iso(year, month, daysInMonth(year, month));
    if (!m[2] && date < today) date = iso(year + 1, month, daysInMonth(year + 1, month));
    return date;
  });
  run(/\bend of (?:the )?(year|month)\b/g, (m) => {
    const year = Number(today.slice(0, 4));
    const month = Number(today.slice(5, 7));
    return m[1] === 'year' ? iso(year, 12, 31) : iso(year, month, daysInMonth(year, month));
  });
  run(/\b(today|tonight)\b/g, () => today);
  run(/\btomorrow\b/g, () => addDays(today, 1));
  run(/\bday after tomorrow\b/g, () => addDays(today, 2));
  run(/\bnext week\b/g, () => nextWeekday(today, 'MONDAY', { strict: true }));
  run(/\bnext month\b/g, () => {
    const year = Number(today.slice(0, 4));
    const month = Number(today.slice(5, 7));
    return month === 12 ? iso(year + 1, 1, 1) : iso(year, month + 1, 1);
  });
  run(/\bin (\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten) (day|week|month)s?\b/g, (m) => {
    const n = toNum(m[1]);
    return m[2] === 'day' ? addDays(today, n) : m[2] === 'week' ? addDays(today, n * 7) : addDays(today, n * 30);
  });
  run(new RegExp(`\\b(next|this|coming)\\s+(${DAY_RE})\\b`, 'g'), (m) => nextWeekday(today, DAY_WORDS[m[2]], { strict: m[1] === 'next' }));

  return found.sort((a, b) => a.index - b.index);
}

/* ---------------------------------------------------------------- times */

const MER = '(?:am|pm)';
const HOUR = `(?:\\d{1,2}|${NUM_WORD_RE})`;
const MIN_WORD = '(?:fifteen|thirty|forty[ -]?five|\\d{2})';
const minuteValue = (value) => (/^\d+$/.test(value) ? Number(value) : /forty/.test(value) ? 45 : WORD_NUM[value]);

/**
 * "9", "9:30", "9 30 am", "nine am", "14:00", "noon" -> { minutes, mer, literal } or null.
 * `literal` means the hour needs no am/pm guessing (24-hour or explicit).
 */
function parseClock(raw) {
  const text = raw.trim();
  if (/^(noon|midday)$/.test(text)) return { minutes: 720, mer: 'pm', literal: true };
  if (/^midnight$/.test(text)) return { minutes: 0, mer: 'am', literal: true };
  const match = text.match(new RegExp(`^(${HOUR})(?::(\\d{2})|\\s+(${MIN_WORD}))?\\s*(${MER})?$`));
  if (!match) return null;
  let hour = toNum(match[1]);
  const minute = match[2] ? Number(match[2]) : match[3] ? minuteValue(match[3]) : 0;
  const mer = match[4] ?? null;
  if (hour === undefined || minute > 59) return null;
  if (mer) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (mer === 'pm' ? 12 : 0);
    return { minutes: hour * 60 + minute, mer, literal: true };
  }
  if (hour > 24 || (hour === 24 && minute > 0)) return null;
  const literal = hour === 0 || hour > 12 || /^0\d/.test(text);
  return { minutes: (hour === 24 ? 0 : hour) * 60 + minute, mer: null, literal };
}

/** A bare "2" or "9:30" is almost always a working-hours time: 1-6 -> afternoon, 7-11 -> morning. */
function guessMeridiem(clock) {
  if (clock.literal) return clock.minutes;
  const hour = Math.floor(clock.minutes / 60);
  return hour >= 1 && hour <= 6 ? clock.minutes + 720 : clock.minutes;
}

export const toClock = (minutes) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

/** Settles an unsuffixed pair like "9 to 5" or "2 to 4:30" and an "9 to 5pm" pair. */
function settlePair(a, b) {
  let start = a.minutes;
  let end = b.minutes;
  if (a.mer && !b.mer) {
    end = guessMeridiem(b);
    if (end <= start && !b.literal) end = b.minutes + (Math.floor(b.minutes / 60) < 12 ? 720 : 0);
  } else if (!a.mer && b.mer) {
    start = b.mer === 'pm' && !a.literal && a.minutes + 720 < end ? a.minutes + 720 : a.minutes;
    if (start >= end) start = a.minutes;
  } else if (!a.mer && !b.mer) {
    start = guessMeridiem(a);
    end = guessMeridiem(b);
    if (end <= start && !b.literal && end + 720 < 1440) end += 720;
  }
  return [start, end];
}

const NUMBERISH = `(?:\\d{1,2}(?::\\d{2})?|${NUM_WORD_RE}|noon|midday)(?:\\s+${MIN_WORD}(?=\\s*${MER}\\b))?\\s*${MER}?`;
const RANGE_RE = new RegExp(`(?:\\b(from|between|at|make it|change it to|move it to|set it to|to be|is)\\s+)?\\b(${NUMBERISH})\\s*(?:to|till|til|until|-|–|—|and|through)\\s*(${NUMBERISH})(?!\\d)`, 'g');
const STRICT_TIME = `(?:\\d{1,2}:\\d{2}\\s*${MER}?|${HOUR}(?:\\s+${MIN_WORD}(?=\\s*${MER}\\b))?\\s*${MER}\\b|noon|midday|midnight|${HOUR}\\s+o'clock)`;
const SINGLE_RE = new RegExp(`(?:\\b((?:start\\w*|begin\\w*|open\\w*|end\\w*|finish\\w*|clos\\w*)(?:\\s+time)?(?:\\s+(?:at|from|by|with|to|as|be))?|from|at|until|till|til|to|by|up to|after|before)\\s+)?\\b(${STRICT_TIME})`, 'g');
const START_CUE = /^(start|begin|from|open|at|after)/;

function findTimes(text, expect, bareRange = false) {
  const result = { startsAt: null, endsAt: null, durationMin: null };
  let work = text;

  const followedByMonth = (from) => new RegExp(`^\\s*(?:st|nd|rd|th)?\\s*(?:of\\s+)?(?:${MONTH_RE})\\b`).test(work.slice(from));

  for (const match of [...work.matchAll(RANGE_RE)]) {
    const [whole, cue, left, right] = match;
    const first = parseClock(left);
    const second = parseClock(right);
    if (!first || !second || followedByMonth(match.index + whole.length)) continue;
    const marked = /am|pm|:/.test(left + right) || /noon|midday/.test(left + right);
    if (!marked && !cue && !bareRange) continue;
    if (result.startsAt === null) {
      const [start, end] = settlePair(first, second);
      if (end > start) {
        result.startsAt = toClock(start);
        result.endsAt = toClock(end);
        work = blank(work, match.index, match.index + whole.length);
      }
    }
  }

  const loose = [];
  for (const match of [...work.matchAll(SINGLE_RE)]) {
    const [whole, cue, raw] = match;
    const clock = parseClock(raw.replace(/\s+o'clock$/, ''));
    if (!clock) continue;
    const minutes = guessMeridiem(clock);
    loose.push({ minutes, role: cue ? (START_CUE.test(cue) ? 'start' : 'end') : null, index: match.index, end: match.index + whole.length });
  }
  for (const item of loose) {
    if (item.role === 'start' && result.startsAt === null) result.startsAt = toClock(item.minutes);
    else if (item.role === 'end' && result.endsAt === null) result.endsAt = toClock(item.minutes);
  }
  const unassigned = loose.filter((item) => !item.role);
  for (const item of unassigned) {
    if (expect === 'endsAt' && result.endsAt === null) result.endsAt = toClock(item.minutes);
    else if (result.startsAt === null) result.startsAt = toClock(item.minutes);
    else if (result.endsAt === null) result.endsAt = toClock(item.minutes);
  }

  const duration = work.match(new RegExp(`\\bfor\\s+(\\d+(?:\\.\\d+)?|${NUM_WORD_RE}|an?|half an?)\\s*(hours?|hrs?|minutes?|mins?)\\b`));
  if (duration) {
    const raw = duration[1];
    const amount = /^half/.test(raw) ? 0.5 : /^an?$/.test(raw) ? 1 : /^\d/.test(raw) ? Number(raw) : toNum(raw);
    result.durationMin = Math.round(amount * (/^h/.test(duration[2]) ? 60 : 1));
  }

  // Bare answer to "what time?": "9", "nine", "half past two".
  if ((expect === 'startsAt' || expect === 'endsAt') && result.startsAt === null && result.endsAt === null) {
    const bare = work.trim().replace(/^(at|around|about|by|from|until|till|it'?s|its|make it|let'?s say|say)\s+/, '').replace(/\s*(sharp|exactly)$/, '');
    const half = bare.match(new RegExp(`^(half|quarter)\\s+(past|to)\\s+(${HOUR})$`));
    let clock = null;
    if (half) {
      const hour = toNum(half[3]);
      const delta = half[1] === 'half' ? 30 : 15;
      clock = half[2] === 'past' ? { minutes: hour * 60 + delta, literal: hour > 12 } : { minutes: hour * 60 - delta, literal: hour > 12 };
    } else {
      clock = parseClock(bare.replace(/\s+o'clock$/, ''));
    }
    if (clock) result[expect] = toClock(guessMeridiem(clock));
  }
  return result;
}

/* ---------------------------------------------------------------- days */

function findDays(text, { allowRange }) {
  const days = [];
  const add = (day) => { if (!days.includes(day)) days.push(day); };
  let work = text;
  const wordRe = new RegExp(`\\b(${DAY_RE})s?\\b`, 'g');

  if (/\b(weekdays?|every weekday|working days?)\b/.test(work)) DAYS.slice(0, 5).forEach(add);
  if (/\bweekends?\b/.test(work)) DAYS.slice(5).forEach(add);
  if (/\b(every ?day|daily|all week|seven days|7 days)\b/.test(work)) DAYS.forEach(add);

  if (allowRange) {
    const range = work.match(new RegExp(`\\b(${DAY_RE})s?\\s*(?:to|-|–|—|through|thru|till|until)\\s*(${DAY_RE})s?\\b`));
    if (range) {
      const from = DAYS.indexOf(DAY_WORDS[range[1]]);
      let to = DAYS.indexOf(DAY_WORDS[range[2]]);
      if (to < from) to += 7;
      for (let i = from; i <= to; i += 1) add(DAYS[i % 7]);
      work = blank(work, range.index, range.index + range[0].length);
    }
  }
  for (const match of work.matchAll(wordRe)) add(DAY_WORDS[match[1]]);
  return days.sort((a, b) => DAYS.indexOf(a) - DAYS.indexOf(b));
}

/* ---------------------------------------------------------------- names */

const TITLES = '(?:mr|mrs|ms|miss|dr|prof|professor|eng|engr|sir|madam|mx)';
const NAME_STOP = new RegExp(`^(on|every|each|from|at|starting|start|starts|until|till|to|between|for|and|available|availability|is|are|will|can|should|who|whose|with|that|this|next|today|tomorrow|please|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mondays|tuesdays|wednesdays|thursdays|fridays|saturdays|sundays|weekdays|weekends|daily|${MONTH_RE}|\\d.*)$`, 'i');
const NAME_FILLER = /^(the|a|an|new|another|our|my|instructor|facilitator|trainer|teacher|lecturer|tutor|coach|person|named|called|name|is|it's|its|it|that's|thats|that|would|be|we|have|has|i|want|to|like|need|please|add|set|up|create|register|put|down|schedule|reschedule|change|move|update|edit|remove|delete|availability|window|windows|time|times|slot|slots|schedules|for|of|with|by|okay|ok|so|um|uh|hmm|well|then|and|also|or|something|anything|everything|all|both|each|every|them|him|her|us|you|me|one|ones|more|again|back|now|here|there|else|different|other|time|times|day|days|date|dates|name|details|info)$/i;

const titleCase = (word) => (/^[A-Z]/.test(word) ? word : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());

function tidyName(tokens) {
  const clean = tokens.map((token) => token.replace(/^[^\p{L}]+|[^\p{L}.'’-]+$/gu, '')).filter(Boolean);
  const name = clean.slice(0, 4).map((token) => {
    const bare = token.replace(/\.$/, '');
    return new RegExp(`^${TITLES}$`, 'i').test(bare) ? `${titleCase(bare)}.` : titleCase(token);
  }).join(' ').trim();
  if (!name || clean.every((token) => NAME_FILLER.test(token) || NAME_STOP.test(token))) return '';
  return name.length >= 2 ? name : '';
}

/** Longest saved name that appears in the text (whole name first, then a unique first/last name). */
export function matchSavedName(text, names, { partial: allowPartial = true } = {}) {
  const lower = normalise(text);
  const full = names.filter((name) => lower.includes(` ${name.toLowerCase()}`) || lower.includes(name.toLowerCase()))
    .sort((a, b) => b.length - a.length);
  if (full.length) return full[0];
  if (!allowPartial) return '';
  const words = new Set(lower.split(/[\s.']+/).filter((word) => word.length > 2));
  const partial = names.filter((name) => name.toLowerCase().split(/[\s.]+/).some((part) => part.length > 2 && words.has(part)));
  return partial.length === 1 ? partial[0] : '';
}

function findName(original, { names, expect, partialNames }) {
  const known = matchSavedName(original, names, { partial: partialNames });
  if (known) return known;

  const tokens = original.replace(/[,;!?()]/g, ' ').split(/\s+/).filter(Boolean);
  const startOfName = (index) => {
    const out = [];
    for (let i = index; i < tokens.length && out.length < 4; i += 1) {
      const token = tokens[i];
      if (NAME_STOP.test(token.replace(/[^\p{L}\d.'’-]/gu, '')) || /\d/.test(token)) break;
      if (out.length === 0 && NAME_FILLER.test(token)) continue;
      if (out.length > 0 && /^(the|a|an|is|are|will|can|and|please)$/i.test(token)) break;
      out.push(token);
    }
    return out;
  };

  if (expect === 'facilitator') {
    const name = tidyName(startOfName(0));
    if (name) return name;
  }

  // "... for Dr Mukasa", "add John Okello", "instructor Mary Namutebi", "Okello is available"
  const trigger = /^(for|add|instructor|facilitator|trainer|teacher|lecturer|tutor|coach|named|called|reschedule|change|move|update|edit|remove|delete|with|to)$/i;
  for (let i = 0; i < tokens.length; i += 1) {
    if (trigger.test(tokens[i])) {
      const name = tidyName(startOfName(i + 1));
      if (name && !/^(availability|window|time|schedule|slot|monday|tuesday)/i.test(name)) return name;
    }
  }
  // Capitalised words ("Mukasa is free on Monday") or a title ("dr mukasa").
  const titled = original.match(new RegExp(`\\b${TITLES}\\.?\\s+[\\p{L}'’-]+(?:\\s+[\\p{L}'’-]+)?`, 'iu'));
  if (titled) return tidyName(titled[0].split(/\s+/));
  const capitals = tokens.findIndex((token, i) => i > 0 && /^[A-Z][\p{L}'’-]+$/u.test(token) && !NAME_STOP.test(token) && !NAME_FILLER.test(token));
  if (capitals > 0) return tidyName(startOfName(capitals));
  return '';
}

/* ---------------------------------------------------------------- intents + replies */

const YES = /^\s*(?:yes|yeah|yea|yep|yup|ya|sure|ok|okay|alright|all right|correct|confirm(?:ed)?|go ahead|go for it|do it|do that|please do|proceed|save(?: it| that| this)?|add it|add that|submit(?: it)?|looks good|sounds good|that works|that'?s (?:right|correct|good|fine|perfect)|right|perfect|fine|good|great|affirmative|exactly|absolutely|definitely|sure thing|you can|please go|yes please)\b/;
const NO = /^\s*(?:no|nope|nah|not yet|not quite|wait|hold on|hang on|wrong|incorrect|not right|that'?s (?:wrong|not right|not correct)|change|edit|fix)\b/;
const ABORT = /\b(?:cancel(?: that| this| it| everything)?|never ?mind|forget it|stop|abort|quit|exit|start over|scrap that|leave it)\b/;

export const isYes = (text) => YES.test(normalise(text).trim());
export const isNo = (text) => NO.test(normalise(text).trim());
export const isAbort = (text) => ABORT.test(normalise(text));
export const wantsAll = (text) => /\b(all|every|both|each|everything)\b/.test(normalise(text));

export function detectIntent(text) {
  const t = normalise(text);
  if (/^\s*(?:hi|hello|hey|good (?:morning|afternoon|evening)|help|what can you do|how does this work)\b/.test(t) && t.trim().split(/\s+/).length <= 6) return 'help';
  if (/\b(?:who|list|show|view|see|check|what)\b.*\b(?:available|availability|schedules?|windows|free)\b/.test(t)
    && !/\b(?:add|new|create|remove|delete|reschedule|change|move)\b/.test(t)) return 'list';
  const remove = /\b(?:remove|delete|drop|clear|get rid of|take off|take out|cancel|unschedule)\b/.test(t);
  const edit = /\b(?:reschedul\w*|change|move|shift|update|edit|modify|adjust|swap|postpone|extend|shorten|amend|correct)\b/.test(t);
  const add = /\b(?:add|new|create|set up|register|put|assign|insert|another|available|availability|schedule)\b/.test(t);
  if (remove) return 'remove';
  if (edit && add && /\bor\b/.test(t)) return 'either';
  if (edit) return 'edit';
  if (add) return 'add';
  return null;
}

/* ---------------------------------------------------------------- main entry */

/**
 * Pulls every availability field it can find out of one utterance.
 *
 *   fields: { facilitator?, days?, startsAt?, endsAt?, effectiveFrom?, effectiveTo?, noEndDate?, durationMin? }
 *   newDay: for "move Monday to Tuesday" the destination day (edit only)
 */
export function parseUtterance(text, { today, names = [], expect = null, intent = null, partialNames = true } = {}) {
  const original = String(text ?? '');
  let work = normalise(original);
  const fields = {};

  // 1. open-ended wording
  if (/\b(?:no end(?: date)?|without (?:an )?end|indefinite(?:ly)?|forever|open[- ]ended|ongoing|permanent(?:ly)?|never ends?|no expiry|no expiration)\b/.test(work)) {
    fields.noEndDate = true;
    work = work.replace(/\b(?:no end(?: date)?|without (?:an )?end(?: date)?|indefinite(?:ly)?|forever|open[- ]ended|ongoing|permanent(?:ly)?|never ends?|no expiry|no expiration)\b/g, ' ');
  }

  // 2. dates (before times and days: "next monday" is a date, not a weekday answer)
  work = digitiseOrdinals(work);
  const dates = findDates(work, today);
  for (const date of dates) work = blank(work, date.index, date.end);
  if (dates.length) {
    const remaining = [...dates];
    const take = (cue) => {
      const i = remaining.findIndex((d) => d.cue === cue);
      return i >= 0 ? remaining.splice(i, 1)[0] : null;
    };
    const to = take('to');
    const from = take('from');
    if (from) fields.effectiveFrom = from.iso;
    if (to) { fields.effectiveTo = to.iso; delete fields.noEndDate; }
    for (const date of remaining) {
      if (expect === 'effectiveTo' && !fields.effectiveTo) fields.effectiveTo = date.iso;
      else if (expect === 'effectiveFrom' && !fields.effectiveFrom) fields.effectiveFrom = date.iso;
      else if (!fields.effectiveFrom && !fields.effectiveTo) fields.effectiveFrom = date.iso;
      else if (!fields.effectiveFrom) fields.effectiveFrom = date.iso;
      else if (!fields.effectiveTo) fields.effectiveTo = date.iso;
    }
  }

  // 3. times
  const times = findTimes(work, expect, expect === 'startsAt' || expect === 'endsAt' || expect === 'change');
  if (times.startsAt) fields.startsAt = times.startsAt;
  if (times.endsAt) fields.endsAt = times.endsAt;
  if (times.durationMin) fields.durationMin = times.durationMin;
  work = work.replace(new RegExp(STRICT_TIME, 'g'), ' ').replace(RANGE_RE, ' ');

  // 4. days (a "monday to tuesday" in an edit means "move", not a range)
  const days = findDays(work, { allowRange: intent !== 'edit' });
  let newDay = null;
  if (intent === 'edit' && days.length === 2) {
    const ordered = [...work.matchAll(new RegExp(`\\b(${DAY_RE})s?\\b`, 'g'))].map((m) => DAY_WORDS[m[1]]);
    fields.days = [ordered[0]];
    newDay = ordered[ordered.length - 1];
  } else if (intent === 'edit' && days.length === 1 && /\b(?:to|onto|into|instead|switch(?:ed)? to|change(?:d)? to|make it)\b\s*(?:every\s+)?(?:the\s+)?$/.test(work.slice(0, work.search(new RegExp(`\\b(${DAY_RE})`))))) {
    newDay = days[0];
  } else if (days.length) {
    fields.days = days;
  }
  if (newDay) fields.newDay = newDay;

  // 5. who
  const name = findName(original.replace(new RegExp(`\\b(${DAY_RE})s?\\b`, 'gi'), (word) => ` ${word.toLowerCase()} `), { names, expect, partialNames });
  if (name && !(expect && expect !== 'facilitator' && !matchSavedName(original, names) && !/\b(?:for|add|instructor|facilitator|trainer)\b/i.test(original))) {
    fields.facilitator = name;
  }
  return { fields };
}
