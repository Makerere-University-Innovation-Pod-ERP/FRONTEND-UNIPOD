/*
 * Live checks for the training session form. They mirror TrainingSessionService and
 * TrainingInstructorAvailabilityService, which stay the final safeguard (the server also checks
 * facility bookings and the class timetable, which this form cannot see).
 */

const DEFAULT_MS = 2 * 60 * 60 * 1000;

/** Day, weekday and clock time as the server sees them (Kampala). */
function kampala(instant) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Kampala', weekday: 'long', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(instant).map((part) => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, weekday: parts.weekday.toUpperCase(), time: `${parts.hour}:${parts.minute}` };
}

export const formatWhen = (instant) => new Intl.DateTimeFormat('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).format(instant).replace(',', '');

const title = (day) => day.charAt(0) + day.slice(1).toLowerCase();
const same = (a, b) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();

export function instructorHours(windows, facilitator) {
  return windows.filter((window) => same(window.facilitator, facilitator))
    .map((window) => `${title(window.dayOfWeek)} ${window.startsAt.slice(0, 5)}–${window.endsAt.slice(0, 5)}`)
    .join(', ');
}

/**
 * `windows` is null when the instructor's availability does not apply (another department) or is
 * not loaded yet. `needsFacility` is true for the Multimedia officer, who picks a room instead of
 * typing a venue.
 */
export function checkSession(form, { windows = null, sessions = [], facility, needsFacility = false, now = new Date() }) {
  const errors = {};
  const missing = [];
  const capacity = Number(form.capacity);

  if (!form.title.trim()) missing.push('title');
  if (!form.departmentId) missing.push('department');
  if (!form.facilitator.trim()) missing.push('facilitator');
  if (form.capacity === '') missing.push('capacity');
  if (!form.date) missing.push('date and time');
  if (needsFacility ? !form.facilityId : !form.venue.trim()) missing.push(needsFacility ? 'facility' : 'venue');

  if (form.capacity !== '' && (!Number.isInteger(capacity) || capacity < 1)) errors.capacity = 'Must be at least 1 seat.';
  else if (facility && capacity > facility.capacity) errors.capacity = `${facility.name} holds ${facility.capacity} at most.`;

  const start = form.date ? new Date(form.date) : null;
  const end = !start ? null : form.endsAt ? new Date(form.endsAt) : new Date(start.getTime() + DEFAULT_MS);
  if (start && end <= start) errors.endsAt = 'Must be after the start time.';

  if (start && !errors.endsAt) {
    const clashes = sessions.filter((session) => session.status !== 'CANCELLED' && (() => {
      const from = new Date(session.date);
      const to = session.endsAt ? new Date(session.endsAt) : new Date(from.getTime() + DEFAULT_MS);
      return start < to && end > from;
    })());
    const busy = form.facilitator.trim() && clashes.find((session) => same(session.facilitator, form.facilitator));
    if (busy) errors.facilitator = `Already teaching “${busy.title}” at this time.`;
    const booked = facility && clashes.find((session) => session.facilityId === facility.id);
    if (booked) errors.facility = `${facility.name} is taken by “${booked.title}” at this time.`;

    if (!busy && windows && form.facilitator.trim()) {
      const from = kampala(start);
      const to = kampala(end);
      const covered = from.date === to.date && windows.some((window) => same(window.facilitator, form.facilitator)
        && window.dayOfWeek === from.weekday
        && from.date >= window.effectiveFrom
        && (!window.effectiveTo || from.date <= window.effectiveTo)
        && from.time >= window.startsAt.slice(0, 5)
        && to.time <= window.endsAt.slice(0, 5));
      if (!covered) {
        const hours = instructorHours(windows, form.facilitator);
        errors.facilitator = hours
          ? `Not available then. Their hours: ${hours}.`
          : 'This instructor has no availability set up.';
      }
    }
  }

  return {
    errors,
    missing,
    valid: missing.length === 0 && Object.keys(errors).length === 0,
    start,
    end,
    hours: start && end > start ? Math.round(((end - start) / 3600000) * 100) / 100 : 0,
    inPast: Boolean(start) && start < now,
  };
}
