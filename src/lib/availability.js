/*
 * Live checks for the instructor availability form. The overlap and ordering rules mirror
 * TrainingInstructorAvailabilityService, which stays the final safeguard.
 */

const DAY_INDEX = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

export const dayName = (day) => day.charAt(0) + day.slice(1).toLowerCase();
const clock = (time) => (time ?? '').slice(0, 5);
const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const clean = (name) => name.trim().toLowerCase();

const toDate = (value) => new Date(`${value}T00:00:00Z`);
export const formatDay = (value) => new Intl.DateTimeFormat('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
}).format(toDate(value)).replace(',', '');

/** First date on or after `from` that falls on the chosen weekday. */
export function firstSessionDate(from, dayOfWeek) {
  if (!from) return '';
  const date = toDate(from);
  date.setUTCDate(date.getUTCDate() + ((DAY_INDEX.indexOf(dayOfWeek) - date.getUTCDay() + 7) % 7));
  return date.toISOString().slice(0, 10);
}

/** Saved names that look like the typed one, to stop one person being entered twice. */
export function similarNames(typed, saved) {
  const name = clean(typed);
  if (!name || saved.some((other) => clean(other) === name)) return [];
  const words = name.split(/[\s.]+/).filter((word) => word.length > 2);
  return saved.filter((other) => clean(other).split(/[\s.]+/).some((word) => words.includes(word))).slice(0, 3);
}

export function checkAvailability(form, windows, editingId) {
  const { facilitator, dayOfWeek, effectiveFrom, effectiveTo } = form;
  const startsAt = clock(form.startsAt);
  const endsAt = clock(form.endsAt);
  const errors = {};
  const missing = [];

  if (!facilitator.trim()) missing.push('instructor name');
  if (!startsAt) missing.push('start time');
  if (!endsAt) missing.push('end time');
  if (!effectiveFrom) missing.push('start date');

  if (startsAt && endsAt && endsAt <= startsAt) errors.endsAt = `Must be later than ${startsAt}.`;

  let firstDate = firstSessionDate(effectiveFrom, dayOfWeek);
  if (effectiveFrom && effectiveTo && effectiveTo < effectiveFrom) {
    errors.effectiveTo = 'Cannot be before the start date.';
    firstDate = '';
  } else if (firstDate && effectiveTo && firstDate > effectiveTo) {
    errors.effectiveTo = `No ${dayName(dayOfWeek)}s between these dates.`;
    firstDate = '';
  }

  const clash = facilitator.trim() && startsAt && endsAt && effectiveFrom && !errors.endsAt
    ? windows.find((other) => other.id !== editingId
      && clean(other.facilitator) === clean(facilitator)
      && other.dayOfWeek === dayOfWeek
      && (!other.effectiveTo || other.effectiveTo >= effectiveFrom)
      && (!effectiveTo || effectiveTo >= other.effectiveFrom)
      && startsAt < clock(other.endsAt)
      && endsAt > clock(other.startsAt))
    : undefined;
  if (clash) {
    errors.overlap = `Overlaps ${dayName(dayOfWeek)} ${clock(clash.startsAt)}–${clock(clash.endsAt)} for this instructor.`;
  }

  const valid = missing.length === 0 && Object.keys(errors).length === 0;
  const hours = valid ? Math.round(((minutes(endsAt) - minutes(startsAt)) / 60) * 100) / 100 : 0;
  return { errors, missing, valid, firstDate, hours, startsAt, endsAt };
}
