import { useEffect, useRef } from 'react';
import { CalendarDays, Clock, Mic, Pencil, UserRound, Users, X } from 'lucide-react';
import { useBookingParticipants } from '@/hooks/useSubmitters';
import { submitterLabel } from '@/services/submitters';
import { bookingPayment } from '@/lib/bookings';

const STATUS = {
  PENDING: { label: 'Awaiting approval', tone: 'amber' },
  APPROVED: { label: 'Approved', tone: 'green' },
  REJECTED: { label: 'Rejected', tone: 'rose' },
  CANCELLED: { label: 'Cancelled', tone: 'rose' },
  COMPLETED: { label: 'Completed', tone: 'green' },
  CHECKED_IN: { label: 'In session', tone: 'blue' },
};

const longDay = (value) => new Date(value).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const hhmm = (value) => new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const stamp = (value) => (value ? new Date(value).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

function minutesBetween(start, end) {
  return Math.max(0, Math.round((new Date(end) - new Date(start)) / 60000));
}

function duration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ') || '—';
}

/** Read-only details of one studio booking; approvers also get an Edit shortcut. */
export function PodcastBookingDetailsDialog({ token, booking, canSeeGuests, onEdit, onClose }) {
  const closeRef = useRef(null);
  const guests = useBookingParticipants(token, canSeeGuests ? booking.id : null);
  const status = STATUS[booking.status] ?? { label: booking.status, tone: 'blue' };
  const payment = bookingPayment(booking);

  useEffect(() => {
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', onKey);
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [onClose]);

  return (
    <div className="podcast-booking-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="pod-details-title" onClick={onClose}>
      <section className="podcast-booking-modal pod-details" data-tone={status.tone} onClick={(event) => event.stopPropagation()}>
        <header className="pod-details__head">
          <span className="pod-details__icon" aria-hidden="true"><Mic size={22} /></span>
          <div>
            <p className="eyebrow">{booking.reference}</p>
            <h2 id="pod-details-title">{booking.purpose}</h2>
            <span className="pod-status" data-tone={status.tone}>{status.label}</span>
            {payment && <span className="pod-payment" data-tone={payment.tone}>{payment.label}</span>}
          </div>
          <button ref={closeRef} type="button" className="podcast-booking-modal-close" aria-label="Close details" onClick={onClose}><X size={17} /></button>
        </header>

        <div className="pod-details__body">
          <dl className="pod-details__facts">
            <div><dt><CalendarDays size={13} aria-hidden="true" />Date</dt><dd>{longDay(booking.startsAt)}</dd></div>
            <div><dt><Clock size={13} aria-hidden="true" />Time</dt><dd>{hhmm(booking.startsAt)}–{hhmm(booking.endsAt)} <small>({duration(minutesBetween(booking.startsAt, booking.endsAt))})</small></dd></div>
            <div><dt><Mic size={13} aria-hidden="true" />Studio</dt><dd>{booking.facilityName}{booking.facilityLocation ? <small> · {booking.facilityLocation}</small> : null}</dd></div>
            <div><dt><UserRound size={13} aria-hidden="true" />Producer</dt><dd>{booking.operator || '—'}</dd></div>
            <div><dt><Users size={13} aria-hidden="true" />People in session</dt><dd>{booking.attendees}</dd></div>
            <div><dt>Requested by</dt><dd>{booking.requesterId || '—'}</dd></div>
          </dl>

          {booking.purposeDetail && (
            <section className="pod-details__block" aria-label="Session details">
              <h3>Session details</h3>
              <p>{booking.purposeDetail}</p>
            </section>
          )}

          {canSeeGuests && (
            <section className="pod-details__block" aria-label="Guests">
              <h3>Guests</h3>
              {guests.isPending && <p className="pod-details__muted">Loading guests…</p>}
              {guests.isError && <p className="pod-details__muted">Guests could not be loaded.</p>}
              {guests.isSuccess && guests.data.length === 0 && <p className="pod-details__muted">No submitter accounts are linked to this session.</p>}
              {guests.isSuccess && guests.data.length > 0 && (
                <ul className="pod-details__guests">
                  {guests.data.map((guest) => (
                    <li key={guest.id}><i aria-hidden="true">{(submitterLabel(guest)[0] ?? '?').toUpperCase()}</i><span><b>{submitterLabel(guest)}</b><small>{guest.email}</small></span></li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {(booking.rejectionReason || booking.decisionNote) && (
            <section className="pod-details__block" aria-label="Decision">
              <h3>Decision</h3>
              <p>{booking.rejectionReason || booking.decisionNote}</p>
              {booking.decidedAt && <small className="pod-details__muted">Decided {stamp(booking.decidedAt)}</small>}
            </section>
          )}

          <p className="pod-details__muted">Requested {stamp(booking.createdAt)}</p>
        </div>

        <footer className="pod-details__foot">
          {onEdit && ['PENDING', 'APPROVED'].includes(booking.status) && (
            <button type="button" className="btn btn-primary" onClick={() => onEdit(booking)}><Pencil size={14} />Edit booking</button>
          )}
          <button type="button" className="btn btn-outline" onClick={onClose}>Close</button>
        </footer>
      </section>
    </div>
  );
}
