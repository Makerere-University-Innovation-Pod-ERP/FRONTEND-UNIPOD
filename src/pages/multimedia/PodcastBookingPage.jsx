import { useEffect, useRef, useState } from 'react';
import { Calendar, CheckCircle2, Clock, LoaderCircle, Mic, Plus, ShieldAlert, Sparkles, X } from 'lucide-react';
import { useBookings, useCreateBooking, useFacilities, useTimetable } from '@/hooks/useBookings';
import { BLOCKING_BOOKING_STATUSES, rangesOverlap } from '@/services/bookings';
import { ErrorBanner, Loading } from './shared';
import '../notifications.css';
import './PodcastBookingPage.css';

// NOT payment-gated, unlike MediaServicesPage's service requests (src/lib/media.js)
// and every other paid board/booking in this app. The use-case document's own
// workflow 3.3 explicitly flags this as unresolved: "Whether it is free for
// students is [To confirm with the Multimedia head]." This form also has no
// field to tell a student booking from a public one, so there's nothing to
// gate on yet. Wiring a guessed payment requirement here risks contradicting
// whatever the Multimedia head actually decides — left undecided on purpose
// rather than invented.
const todayIso = () => new Date().toISOString().slice(0, 10);
const STUDIO_PATTERN = /podcast|studio|booth/i;

const EMPTY_FORM = {
  facilityId: '',
  date: todayIso(),
  start: '10:00',
  end: '11:00',
  showName: '',
  participants: '',
  producer: '',
};

function toInstant(date, time) {
  return new Date(`${date}T${time}:00`).toISOString();
}

function formatTime(value) {
  return new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function formatDay(value) {
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function PodcastBookingPage({ token }) {
  const facilitiesQuery = useFacilities(token);
  const createBooking = useCreateBooking(token);
  const [form, setForm] = useState(EMPTY_FORM);
  const [confirmed, setConfirmed] = useState(null);
  const [showBookingForm, setShowBookingForm] = useState(false);
  const [pageOpenedAt] = useState(() => new Date().toISOString());
  const bookingCloseRef = useRef(null);

  const facilities = facilitiesQuery.data ?? [];
  const studios = facilities.filter((facility) => STUDIO_PATTERN.test(facility.name));
  const studioOptions = studios.length > 0 ? studios : facilities;
  const facilityId = form.facilityId || studioOptions[0]?.id || '';
  const studio = facilities.find((facility) => facility.id === facilityId);

  const dayBookingsQuery = useBookings(token, { date: form.date });
  const upcomingQuery = useBookings(token);
  const validRange = form.date && form.start && form.end && form.end > form.start;
  const startsAt = validRange ? toInstant(form.date, form.start) : null;
  const endsAt = validRange ? toInstant(form.date, form.end) : null;
  const timetableQuery = useTimetable(token, { facilityId, from: startsAt, to: endsAt }, Boolean(facilityId && validRange));

  const clashes = [];
  if (form.start && form.end && !validRange) clashes.push('The end time must be after the start time.');
  if (studio?.status === 'MAINTENANCE') clashes.push(`${studio.name} is under maintenance and cannot be booked.`);
  if (validRange) {
    for (const booking of dayBookingsQuery.data ?? []) {
      if (booking.facilityId === facilityId && BLOCKING_BOOKING_STATUSES.includes(booking.status)
        && rangesOverlap(startsAt, endsAt, booking.startsAt, booking.endsAt)) {
        clashes.push(`Clashes with ${booking.reference}: "${booking.purpose}" (${formatTime(booking.startsAt)}–${formatTime(booking.endsAt)}).`);
      }
    }
    for (const block of timetableQuery.data ?? []) {
      if (rangesOverlap(startsAt, endsAt, block.starts_at, block.ends_at)) {
        clashes.push(`A class is scheduled: "${block.title}" (${formatTime(block.starts_at)}–${formatTime(block.ends_at)}).`);
      }
    }
  }

  const participantNames = form.participants.split(',').map((name) => name.trim()).filter(Boolean);
  const ready = facilityId && validRange && form.showName.trim() && form.producer.trim() && participantNames.length > 0;

  const upcoming = (upcomingQuery.data ?? [])
    .filter((booking) => !booking.isEquipmentRequest && studioOptions.some((s) => s.id === booking.facilityId)
      && BLOCKING_BOOKING_STATUSES.includes(booking.status) && booking.endsAt >= pageOpenedAt)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  useEffect(() => {
    if (!showBookingForm) return undefined;
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    bookingCloseRef.current?.focus();
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setShowBookingForm(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', closeOnEscape);
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [showBookingForm]);

  function set(field) {
    return (event) => {
      setConfirmed(null);
      setForm((prev) => ({ ...prev, [field]: event.target.value }));
    };
  }

  function onSubmit(event) {
    event.preventDefault();
    if (!ready || clashes.length > 0) return;
    createBooking.mutate({
      facilityId,
      requestType: 'FACILITY',
      purpose: `Podcast: ${form.showName.trim()}`,
      purposeDetail: `Show: ${form.showName.trim()} · Taking part: ${participantNames.join(', ')} · Producer: ${form.producer.trim()}`,
      operator: form.producer.trim(),
      attendees: participantNames.length,
      startsAt,
      endsAt,
    }, {
      onSuccess: (saved) => {
        setConfirmed(saved);
        setForm({ ...EMPTY_FORM, facilityId });
      },
    });
  }

  return (
    <div className="live-page page-enter podcast-booking-page">
      <section className="inbox-hero podcast-booking-hero" aria-labelledby="podcast-booking-title">
        <div className="inbox-hero-copy">
          <p className="inbox-eyebrow"><Sparkles size={13} aria-hidden="true" /> MULTIMEDIA · PODCAST STUDIO</p>
          <h1 id="podcast-booking-title">Book a <em>podcast slot</em></h1>
          <p className="inbox-hero-description">
            Reserve your studio time with a clear view of upcoming sessions and schedule conflicts.
          </p>
          <div className="inbox-hero-meta">
            <span><i /> {upcoming.length} upcoming bookings</span>
            <span>Studio, show and producer in one request</span>
          </div>
          <div className="podcast-booking-hero-actions">
            <button type="button" className="btn btn-primary" onClick={() => setShowBookingForm(true)}>
              <Plus size={15} />New studio booking
            </button>
          </div>
        </div>
        <div className="inbox-hero-art" aria-hidden="true">
          <div className="inbox-orbit inbox-orbit-one" />
          <div className="inbox-orbit inbox-orbit-two" />
          <div className="podcast-hero-mark"><Mic size={35} strokeWidth={1.5} /></div>
          <div className="inbox-float-card podcast-hero-float">
            <span className="inbox-float-icon"><Calendar size={14} /></span>
            <span><b>{studioOptions.length}</b><small>studio options</small></span>
          </div>
          <span className="inbox-spark inbox-spark-one">✦</span>
          <span className="inbox-spark inbox-spark-two">✧</span>
        </div>
      </section>

      <ErrorBanner
        error={facilitiesQuery.error || upcomingQuery.error || (!showBookingForm && createBooking.error)}
        fallback="Could not book the podcast slot."
      />
      {confirmed && !showBookingForm && (
        <p className="tx-success podcast-booking-notice">
          <CheckCircle2 size={15} />Requested {confirmed.reference}: {confirmed.purpose} on {formatDay(confirmed.startsAt)} ({formatTime(confirmed.startsAt)}–{formatTime(confirmed.endsAt)}). It is waiting for approval.
        </p>
      )}

      <div className="detail-grid">
        <section className="live-panel tx-table-panel">
          <h3 className="tx-panel-title"><Calendar size={17} aria-hidden="true" />Upcoming studio bookings</h3>
          <p className="podcast-panel-note">A quick view of confirmed and pending sessions in the studio.</p>
          {upcomingQuery.isPending ? <Loading label="Loading bookings…" variant="table" /> : (
            <div className="live-table-wrap">
              <table className="live-table">
                <thead>
                  <tr>
                    <th>DATE</th>
                    <th>TIME</th>
                    <th>SHOW / PURPOSE</th>
                    <th>PRODUCER</th>
                    <th>STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {upcoming.map((booking) => (
                    <tr key={booking.id} data-testid={`podcast-booking-${booking.id}`}>
                      <td>{formatDay(booking.startsAt)}</td>
                      <td>{formatTime(booking.startsAt)}–{formatTime(booking.endsAt)}</td>
                      <td><b className="tx-strong">{booking.purpose}</b> <small>{booking.facilityName}</small></td>
                      <td>{booking.operator || '—'}</td>
                      <td>{booking.status === 'PENDING' ? 'Awaiting approval' : 'Approved'}</td>
                    </tr>
                  ))}
                  {upcoming.length === 0 && (
                    <tr><td colSpan={5} className="live-empty">No podcast slots booked yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {showBookingForm && (
        <div
          className="podcast-booking-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="podcast-booking-modal-title"
          aria-describedby="podcast-booking-modal-description"
          onClick={() => setShowBookingForm(false)}
        >
          <section className="podcast-booking-modal" onClick={(event) => event.stopPropagation()}>
            <div className="podcast-booking-modal-heading">
              <div>
                <p className="eyebrow">NEW STUDIO SESSION</p>
                <h2 id="podcast-booking-modal-title">Reserve the studio</h2>
                <p id="podcast-booking-modal-description">Add the recording details below. Required fields are marked with an asterisk.</p>
              </div>
              <button
                ref={bookingCloseRef}
                type="button"
                className="podcast-booking-modal-close"
                aria-label="Close studio booking"
                onClick={() => setShowBookingForm(false)}
              >
                <X size={17} />
              </button>
            </div>
            <form className="tx-form podcast-booking-modal-form" onSubmit={onSubmit}>
              {confirmed && (
                <p className="tx-success">
                  <CheckCircle2 size={15} />Requested {confirmed.reference}: {confirmed.purpose} on {formatDay(confirmed.startsAt)} ({formatTime(confirmed.startsAt)}–{formatTime(confirmed.endsAt)}). It is waiting for approval.
                </p>
              )}
              {createBooking.error && <ErrorBanner error={createBooking.error} fallback="Could not book the podcast slot." />}
              <div className="form-field">
                <label htmlFor="pod-studio">Studio*</label>
                <select id="pod-studio" required value={facilityId} onChange={set('facilityId')} disabled={facilitiesQuery.isPending}>
                  {facilitiesQuery.isPending && <option value="">Loading studios…</option>}
                  {studioOptions.map((facility) => (
                    <option key={facility.id} value={facility.id}>{facility.name}{facility.status === 'MAINTENANCE' ? ' (maintenance)' : ''}</option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="pod-date">Date*</label>
                <input id="pod-date" type="date" required min={todayIso()} value={form.date} onChange={set('date')} />
              </div>
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="pod-start">Start time*</label>
                  <input id="pod-start" type="time" required value={form.start} onChange={set('start')} />
                </div>
                <div className="form-field">
                  <label htmlFor="pod-end">End time*</label>
                  <input id="pod-end" type="time" required value={form.end} onChange={set('end')} />
                </div>
              </div>
              <div className="form-field">
                <label htmlFor="pod-show">Show name*</label>
                <input id="pod-show" required value={form.showName} onChange={set('showName')} placeholder="e.g. Innovation Spotlight Ep.14" />
              </div>
              <div className="form-field">
                <label htmlFor="pod-participants">Who is taking part* (comma separated)</label>
                <input id="pod-participants" required value={form.participants} onChange={set('participants')} placeholder="e.g. Joan Nakazzi, Arthur Kanyike" />
              </div>
              <div className="form-field">
                <label htmlFor="pod-producer">Producer*</label>
                <input id="pod-producer" required value={form.producer} onChange={set('producer')} />
              </div>

            {clashes.length > 0 && (
              <div className="tx-clash" role="alert">
                <ShieldAlert size={16} />
                <div>
                  <b>Schedule conflict:</b>
                  <ul>{clashes.map((clash) => <li key={clash}>{clash}</li>)}</ul>
                </div>
              </div>
            )}

            <div className="tx-actions">
              <button type="submit" className="btn btn-primary" disabled={!ready || clashes.length > 0 || createBooking.isPending}>
                {createBooking.isPending ? <LoaderCircle className="spin" size={15} /> : <Clock size={15} />}Request booking
              </button>
              <button type="button" className="btn btn-outline" onClick={() => setShowBookingForm(false)}>Close</button>
            </div>
          </form>
          </section>
        </div>
      )}
    </div>
  );
}
