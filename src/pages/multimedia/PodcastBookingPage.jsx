import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Calendar, Check, CheckCircle2, Clock, LoaderCircle, Mic, Pencil, Plus, Sparkles, X } from 'lucide-react';
import { useApproveBooking, useBookings, useCreateBooking, useFacilities, useRejectBooking, useTimetable } from '@/hooks/useBookings';
import { BLOCKING_BOOKING_STATUSES, guestsSavedWithBooking, rangesOverlap } from '@/services/bookings';
import { bookingConflict, bookingPayment, conflictLine, conflictSummary } from '@/lib/bookings';
import { SubmitterPicker } from '@/components/SubmitterPicker';
import { useSetBookingParticipants } from '@/hooks/useSubmitters';
import { submitterLabel } from '@/services/submitters';
import { EditPodcastBookingDialog } from './EditPodcastBookingDialog';
import { PodcastBookingDetailsDialog } from './PodcastBookingDetailsDialog';
import { ErrorBanner, Loading } from './shared';
import '../notifications.css';
import './PodcastBookingPage.css';
import { PageGuide, PageGuideTrigger, usePageGuide } from '@/components/PageGuide';

const GUIDE_KEY = 'podcast-booking-guide-dismissed';
const GUIDE_STEPS = [
  {
    target: '#podcast-hero-actions',
    title: 'Book the studio',
    description: 'Use New studio booking to reserve studio time. You will see schedule conflicts before you submit.',
  },
  {
    target: '.pod-toolbar',
    title: 'Filter your bookings',
    description: 'Switch between booking statuses to find a session quickly.',
  },
  {
    target: '.podcast-booking-page .tx-table-panel',
    title: 'Review upcoming sessions',
    description: 'Open a booking to see its details, guests and status, or edit it while it is still allowed.',
  },
];

// NOT payment-gated, unlike MediaServicesPage's service requests (src/lib/media.js)
// and every other paid board/booking in this app. The use-case document's own
// workflow 3.3 explicitly flags this as unresolved: "Whether it is free for
// students is [To confirm with the Multimedia head]." This form also has no
// field to tell a student booking from a public one, so there's nothing to
// gate on yet. Wiring a guessed payment requirement here risks contradicting
// whatever the Multimedia head actually decides — left undecided on purpose
// rather than invented.
const APPROVER_ROLES = ['ROLE_ADMINISTRATOR', 'ROLE_INNOVATION_COORDINATOR', 'ROLE_DEPARTMENT_COORDINATOR', 'ROLE_SECTOR_OFFICER'];
const todayIso = () => new Date().toISOString().slice(0, 10);
const STUDIO_PATTERN = /podcast|studio|booth/i;

// C-FE4: what the studio is asked to set up. Codes follow the proposed `equipmentNeeded` field.
const STUDIO_EQUIPMENT = [
  { code: 'MICROPHONES', label: 'Microphones' },
  { code: 'HEADPHONES', label: 'Headphones' },
  { code: 'AUDIO_MIXER', label: 'Audio mixer' },
  { code: 'CAMERAS', label: 'Cameras' },
  { code: 'LIGHTING', label: 'Lighting' },
];

const EMPTY_FORM = {
  facilityId: '',
  date: todayIso(),
  start: '10:00',
  end: '11:00',
  showName: '',
  participants: '',
  producer: '',
  people: '',
  equipment: [],
};

function toInstant(date, time) {
  return new Date(`${date}T${time}:00`).toISOString();
}

function formatTime(value) {
  return new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function dayParts(value) {
  const date = new Date(value);
  return {
    day: date.toLocaleDateString('en-GB', { day: 'numeric' }),
    month: date.toLocaleDateString('en-GB', { month: 'short' }),
    weekday: date.toLocaleDateString('en-GB', { weekday: 'short' }),
  };
}

function initials(name) {
  return String(name ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('') || '—';
}

function formatDay(value) {
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function PodcastBookingPage({ token, roles = [] }) {
  const facilitiesQuery = useFacilities(token);
  const createBooking = useCreateBooking(token);
  const setGuests = useSetBookingParticipants(token);
  const approveBooking = useApproveBooking(token);
  const rejectBooking = useRejectBooking(token);
  const canDecide = roles.some((role) => APPROVER_ROLES.includes(role));
  const [showPast, setShowPast] = useState(false);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [guests, setGuestList] = useState([]);
  // A booking the server saved without its guests (older backend, then the link call failed twice).
  const [unlinked, setUnlinked] = useState(null);
  const [linkingGuests, setLinkingGuests] = useState(false);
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

  const serverConflict = bookingConflict(createBooking.error);
  const participantNames = guests.map(submitterLabel);
  // Left empty, the head count follows the guest list; it can be raised for crew who have no account.
  const people = form.people === '' ? participantNames.length : Number(form.people);
  const capacity = studio?.capacity > 0 ? studio.capacity : null;
  const peopleProblem = participantNames.length === 0
    ? null
    : !Number.isInteger(people) || people < participantNames.length
      ? `The head count cannot be fewer than the ${participantNames.length} guest${participantNames.length === 1 ? '' : 's'} added.`
      : capacity && people > capacity
        ? `${studio.name} holds ${capacity} people at most.`
        : null;
  const ready = facilityId && validRange && form.showName.trim() && form.producer.trim() && participantNames.length > 0 && !peopleProblem;

  const upcoming = (upcomingQuery.data ?? [])
    .filter((booking) => !booking.isEquipmentRequest && studioOptions.some((s) => s.id === booking.facilityId)
      && BLOCKING_BOOKING_STATUSES.includes(booking.status)
      // A request nobody has decided yet stays listed even once its time has passed, so it can still be cleared.
      && (showPast || booking.status === 'PENDING' || booking.endsAt >= pageOpenedAt))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const visibleBookings = upcoming.filter((booking) => statusFilter === 'ALL' || booking.status === statusFilter);
  const pendingCount = upcoming.filter((booking) => booking.status === 'PENDING').length;

  // A conflict is announced as a notification, once per distinct set of conflicts, instead of a block in the form.
  const clashKey = clashes.join('|');
  useEffect(() => {
    if (!showBookingForm || !clashKey) return;
    toast.warning('Schedule conflict', {
      id: 'podcast-schedule-conflict',
      description: clashKey.split('|').join(' '),
      duration: 8000,
    });
  }, [clashKey, showBookingForm]);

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

  async function approve(booking) {
    try {
      await approveBooking.mutateAsync(booking.id);
      toast.success(`${booking.reference} approved`, { description: 'The requester has been notified.' });
    } catch (reason) {
      const conflict = bookingConflict(reason);
      toast.error(conflict ? `${booking.reference} clashes with another session` : 'Could not approve the booking', {
        description: conflict ? conflictSummary(conflict) : reason instanceof Error ? reason.message : undefined,
      });
    }
  }

  async function reject(booking) {
    if (!rejectReason.trim()) return;
    try {
      await rejectBooking.mutateAsync({ id: booking.id, reason: rejectReason.trim() });
      toast.success(`${booking.reference} rejected`, { description: 'The requester has been notified with your reason.' });
      setRejecting(null);
      setRejectReason('');
    } catch (reason) {
      toast.error('Could not reject the booking', { description: reason instanceof Error ? reason.message : undefined });
    }
  }

  function set(field) {
    return (event) => {
      setConfirmed(null);
      setForm((prev) => ({ ...prev, [field]: event.target.value }));
    };
  }

  function toggleEquipment(code) {
    setConfirmed(null);
    setForm((prev) => ({
      ...prev,
      equipment: prev.equipment.includes(code) ? prev.equipment.filter((item) => item !== code) : [...prev.equipment, code],
    }));
  }

  async function linkGuests(bookingId, guestIds, attempts) {
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        await setGuests.mutateAsync({ bookingId, submitterIds: guestIds });
        return null;
      } catch (reason) {
        if (attempt === attempts) return reason instanceof Error ? reason.message : 'The guests could not be linked.';
      }
    }
    return null;
  }

  async function onSubmit(event) {
    event.preventDefault();
    if (!ready || clashes.length > 0 || createBooking.isPending || linkingGuests) return;
    const guestIds = guests.map((guest) => guest.id);
    const equipment = STUDIO_EQUIPMENT.filter((item) => form.equipment.includes(item.code));
    let saved;
    try {
      saved = await createBooking.mutateAsync({
        facilityId,
        requestType: 'FACILITY',
        purpose: `Podcast: ${form.showName.trim()}`,
        // Equipment is repeated in the detail text so it is kept even before the backend stores equipmentNeeded.
        purposeDetail: [
          `Show: ${form.showName.trim()}`,
          `Taking part: ${participantNames.join(', ')}`,
          `Producer: ${form.producer.trim()}`,
          equipment.length ? `Equipment: ${equipment.map((item) => item.label).join(', ')}` : null,
        ].filter(Boolean).join(' · '),
        ...(equipment.length ? { equipmentNeeded: equipment.map((item) => item.code) } : {}),
        operator: form.producer.trim(),
        attendees: people,
        participantIds: guestIds,
        startsAt,
        endsAt,
      });
    } catch (reason) {
      // The browser check is only a hint: refresh what it knows so the clash also shows there.
      if (bookingConflict(reason)) {
        dayBookingsQuery.refetch();
        timetableQuery.refetch();
      }
      return;
    }
    setUnlinked(null);
    // C-BE3: guests travel with the booking. Only an older backend needs the separate link call.
    if (!guestsSavedWithBooking(saved, guestIds)) {
      setLinkingGuests(true);
      const failure = await linkGuests(saved.id, guestIds, 2);
      setLinkingGuests(false);
      if (failure) setUnlinked({ booking: saved, guestIds, guestNames: participantNames, message: failure });
    }
    setConfirmed(saved);
    setGuestList([]);
    setForm({ ...EMPTY_FORM, facilityId });
  }

  async function retryLinking() {
    if (!unlinked) return;
    setLinkingGuests(true);
    const failure = await linkGuests(unlinked.booking.id, unlinked.guestIds, 1);
    setLinkingGuests(false);
    if (failure) {
      setUnlinked((prev) => ({ ...prev, message: failure }));
      return;
    }
    toast.success(`Guests linked to ${unlinked.booking.reference}`);
    setUnlinked(null);
  }

  async function withdrawUnlinked() {
    if (!unlinked) return;
    try {
      await rejectBooking.mutateAsync({ id: unlinked.booking.id, reason: 'Withdrawn: the guests could not be linked to this booking.' });
      toast.success(`${unlinked.booking.reference} withdrawn`, { description: 'Request the slot again when you are ready.' });
      setUnlinked(null);
      setConfirmed(null);
    } catch (reason) {
      toast.error('Could not withdraw the booking', { description: reason instanceof Error ? reason.message : undefined });
    }
  }

  const unlinkedNotice = unlinked && (
    <div className="api-error api-error-banner pod-unlinked" role="alert">
      <p>
        <b>{unlinked.booking.reference} was saved, but its guests are not linked yet.</b>{' '}
        {unlinked.guestNames.join(', ')} will not see this session until they are. ({unlinked.message})
      </p>
      <div className="pod-unlinked__actions">
        <button type="button" className="btn btn-sm btn-primary" onClick={retryLinking} disabled={linkingGuests}>
          {linkingGuests ? <LoaderCircle className="spin" size={14} /> : null}Retry linking guests
        </button>
        {canDecide ? (
          <button type="button" className="btn btn-sm btn-outline" onClick={withdrawUnlinked} disabled={linkingGuests || rejectBooking.isPending}>
            Withdraw booking
          </button>
        ) : (
          <small>If you no longer want this slot, ask an approver to reject {unlinked.booking.reference}.</small>
        )}
      </div>
    </div>
  );

  const guide = usePageGuide({ storageKey: GUIDE_KEY, steps: GUIDE_STEPS, ready: !upcomingQuery.isPending });

  return (
    <div className="live-page page-enter podcast-booking-page">
      <PageGuide guide={guide} steps={GUIDE_STEPS} label='Podcast booking' titleId='podcast-guide' />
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
          <div className="podcast-booking-hero-actions" id="podcast-hero-actions">
            <PageGuideTrigger guide={guide} />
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
        error={facilitiesQuery.error || upcomingQuery.error || (!showBookingForm && !serverConflict && createBooking.error)}
        fallback="Could not book the podcast slot."
      />
      {!showBookingForm && unlinkedNotice}
      {confirmed && !showBookingForm && (
        <p className="tx-success podcast-booking-notice">
          <CheckCircle2 size={15} />Requested {confirmed.reference}: {confirmed.purpose} on {formatDay(confirmed.startsAt)} ({formatTime(confirmed.startsAt)}–{formatTime(confirmed.endsAt)}). It is waiting for approval.
        </p>
      )}

      <div className="detail-grid">
        <section className="live-panel tx-table-panel">
          <h3 className="tx-panel-title"><Calendar size={17} aria-hidden="true" />Upcoming studio bookings</h3>
          <p className="podcast-panel-note">A quick view of confirmed and pending sessions in the studio.</p>
          <div className="pod-toolbar">
            <div className="pod-chips" role="group" aria-label="Filter bookings">
              {[['ALL', 'All', upcoming.length], ['PENDING', 'Awaiting approval', pendingCount], ['APPROVED', 'Approved', upcoming.length - pendingCount]].map(([key, label, count]) => (
                <button key={key} type="button" className={`pod-chip${statusFilter === key ? ' is-active' : ''}`} data-filter={key} aria-pressed={statusFilter === key} onClick={() => setStatusFilter(key)}>
                  {label}<b>{count}</b>
                </button>
              ))}
            </div>
            <label className="pod-switch">
              <input type="checkbox" checked={showPast} onChange={(event) => setShowPast(event.target.checked)} />
              <span aria-hidden="true" />
              Include past sessions
            </label>
          </div>
          {upcomingQuery.isPending ? <Loading label="Loading bookings…" variant="table" /> : (
            <div className="live-table-wrap pod-table-wrap">
              <table className="live-table pod-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Time</th>
                    <th>Show / purpose</th>
                    <th>Producer</th>
                    <th>Status</th>
                    {canDecide && <th>Decision</th>}
                  </tr>
                </thead>
                <tbody>
                  {visibleBookings.map((booking) => {
                    const when = dayParts(booking.startsAt);
                    const isPast = booking.endsAt < pageOpenedAt;
                    const payment = bookingPayment(booking);
                    return (
                      <tr
                        key={booking.id}
                        className="pod-row"
                        data-testid={`podcast-booking-${booking.id}`}
                        data-tone={booking.status === 'PENDING' ? 'amber' : 'green'}
                        tabIndex={0}
                        aria-label={`View details of ${booking.reference}`}
                        onClick={() => setViewing(booking)}
                        onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); setViewing(booking); } }}
                      >
                        <td data-label="Date">
                          <span className="pod-date" title={formatDay(booking.startsAt)}>
                            <b>{when.day}</b><small>{when.month}</small>
                            <em>{when.weekday}</em>
                          </span>
                          <span className="pod-sr">{formatDay(booking.startsAt)}</span>
                        </td>
                        <td data-label="Time">
                          <span className="pod-time"><Clock size={13} aria-hidden="true" />{formatTime(booking.startsAt)}–{formatTime(booking.endsAt)}</span>
                          {isPast && <span className="pod-past-tag">Past</span>}
                        </td>
                        <td data-label="Show">
                          <span className="pod-show"><b className="tx-strong">{booking.purpose}</b><small><Mic size={11} aria-hidden="true" />{booking.facilityName} · {booking.reference}</small></span>
                        </td>
                        <td data-label="Producer">
                          {booking.operator ? (
                            <span className="pod-producer"><i aria-hidden="true">{initials(booking.operator)}</i>{booking.operator}</span>
                          ) : '—'}
                        </td>
                        <td data-label="Status">
                          <span className="pod-status" data-tone={booking.status === 'PENDING' ? 'amber' : 'green'}>
                            {booking.status === 'PENDING' ? 'Awaiting approval' : 'Approved'}
                          </span>
                          {payment && <span className="pod-payment" data-tone={payment.tone}>{payment.label}</span>}
                        </td>
                      {canDecide && (
                        <td data-label="Decision" onClick={(event) => event.stopPropagation()}>
                          {booking.status === 'PENDING' ? (rejecting === booking.id ? (
                            <div className="pod-decision pod-decision--reject">
                              <input
                                aria-label={`Reason for rejecting ${booking.reference}`}
                                placeholder="Reason for rejecting"
                                value={rejectReason}
                                maxLength={500}
                                onChange={(event) => setRejectReason(event.target.value)}
                              />
                              <button type="button" className="btn btn-primary" disabled={!rejectReason.trim() || rejectBooking.isPending} onClick={() => reject(booking)}>Confirm reject</button>
                              <button type="button" className="btn btn-outline" onClick={() => { setRejecting(null); setRejectReason(''); }}>Cancel</button>
                            </div>
                          ) : (
                            <div className="pod-decision">
                              <button
                                type="button"
                                className="btn btn-primary"
                                disabled={approveBooking.isPending || payment?.blocksApproval}
                                title={payment?.blocksApproval ? 'Payment has to be confirmed before this booking can be approved.' : undefined}
                                onClick={() => approve(booking)}
                              >
                                <Check size={14} />Approve
                              </button>
                              <button type="button" className="btn btn-outline" onClick={() => { setRejecting(booking.id); setRejectReason(''); }}><X size={14} />Reject</button>
                            </div>
                          )) : <span className="pod-decided">Decided</span>}
                          {rejecting !== booking.id && (
                            <button type="button" className="btn btn-outline pod-edit-btn" aria-label={`Edit ${booking.reference}`} onClick={() => setEditing(booking)}>
                              <Pencil size={13} />Edit
                            </button>
                          )}
                        </td>
                      )}
                      </tr>
                    );
                  })}
                  {visibleBookings.length === 0 && (
                    <tr><td colSpan={canDecide ? 6 : 5} className="live-empty">No podcast slots booked yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {viewing && (
        <PodcastBookingDetailsDialog
          token={token}
          booking={viewing}
          canSeeGuests={roles.some((role) => ['ROLE_ADMINISTRATOR', 'ROLE_DEPARTMENT_COORDINATOR', 'ROLE_MULTIMEDIA_OFFICER'].includes(role))}
          onEdit={canDecide ? (booking) => { setViewing(null); setEditing(booking); } : null}
          onClose={() => setViewing(null)}
        />
      )}

      {editing && (
        <EditPodcastBookingDialog
          token={token}
          booking={editing}
          others={upcomingQuery.data ?? []}
          canEditGuests={roles.some((role) => ['ROLE_ADMINISTRATOR', 'ROLE_DEPARTMENT_COORDINATOR'].includes(role))}
          onClose={() => setEditing(null)}
        />
      )}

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
              {unlinkedNotice}
              {serverConflict ? (
                <div className="pod-server-conflict" role="alert">
                  <p><AlertTriangle size={15} aria-hidden="true" /><b>The studio is no longer free at this time.</b></p>
                  <p>{serverConflict.detail}</p>
                  {serverConflict.conflicts.length > 0 && (
                    <ul>{serverConflict.conflicts.map((conflict, index) => <li key={index}>{conflictLine(conflict)}</li>)}</ul>
                  )}
                  <p className="pod-server-conflict__hint">Pick another time and request again.</p>
                </div>
              ) : createBooking.error && <ErrorBanner error={createBooking.error} fallback="Could not book the podcast slot." />}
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
                <label htmlFor="pod-participants">Who is taking part* (submitter accounts)</label>
                {guests.length > 0 && (
                  <ul className="pod-guest-list" aria-label="Guests">
                    {guests.map((guest) => (
                      <li key={guest.id}>
                        <SubmitterPicker
                          token={token}
                          value={guest}
                          onChange={() => setGuestList((prev) => prev.filter((entry) => entry.id !== guest.id))}
                        />
                      </li>
                    ))}
                  </ul>
                )}
                <SubmitterPicker
                  key={guests.length}
                  id="pod-participants"
                  label="Add a guest"
                  token={token}
                  value={null}
                  exclude={guests.map((guest) => guest.id)}
                  placeholder={guests.length ? 'Add another guest' : 'Search guests by name, email or student number'}
                  onChange={(account) => { if (account) { setConfirmed(null); setGuestList((prev) => [...prev, account]); } }}
                />
              </div>
              <div className="form-field">
                <label htmlFor="pod-producer">Producer*</label>
                <input id="pod-producer" required value={form.producer} onChange={set('producer')} />
              </div>
              <div className="form-field">
                <label htmlFor="pod-people">People in the studio{capacity ? ` (up to ${capacity})` : ''}</label>
                <input
                  id="pod-people"
                  type="number"
                  min={Math.max(1, participantNames.length)}
                  max={capacity ?? undefined}
                  value={form.people}
                  onChange={set('people')}
                  placeholder={participantNames.length ? `${participantNames.length} (your guests)` : 'Counts your guests'}
                  aria-invalid={peopleProblem ? true : undefined}
                  aria-describedby={peopleProblem ? 'pod-people-problem' : undefined}
                />
                {peopleProblem && <small id="pod-people-problem" className="tx-field-error" role="alert">{peopleProblem}</small>}
              </div>
              <fieldset className="pod-equipment">
                <legend>Equipment needed</legend>
                {STUDIO_EQUIPMENT.map((item) => (
                  <label key={item.code} className={form.equipment.includes(item.code) ? 'is-on' : undefined}>
                    <input type="checkbox" checked={form.equipment.includes(item.code)} onChange={() => toggleEquipment(item.code)} />
                    {item.label}
                  </label>
                ))}
              </fieldset>

            <div className="tx-actions">
              <button type="submit" className="btn btn-primary" disabled={!ready || clashes.length > 0 || createBooking.isPending || linkingGuests}>
                {createBooking.isPending || linkingGuests ? <LoaderCircle className="spin" size={15} /> : <Clock size={15} />}Request booking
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
