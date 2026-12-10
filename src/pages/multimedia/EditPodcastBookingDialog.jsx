import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { LoaderCircle, Save, X } from 'lucide-react';
import { useRescheduleBooking } from '@/hooks/useBookings';
import { useBookingParticipants, useSetBookingParticipants } from '@/hooks/useSubmitters';
import { SubmitterPicker } from '@/components/SubmitterPicker';
import { BLOCKING_BOOKING_STATUSES, rangesOverlap } from '@/services/bookings';
import { bookingConflict, conflictSummary } from '@/lib/bookings';

const pad = (n) => String(n).padStart(2, '0');
const toDate = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const toTime = (iso) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const toInstant = (date, time) => new Date(`${date}T${time}:00`).toISOString();

/**
 * Lets an approver change a studio booking's time (reschedule) and, where the role allows it, its guests.
 * `others` are the other known bookings, used to warn about a clash before the request is sent.
 */
export function EditPodcastBookingDialog({ token, booking, others, canEditGuests, onClose }) {
  const reschedule = useRescheduleBooking(token);
  const setGuests = useSetBookingParticipants(token);
  const currentGuests = useBookingParticipants(token, canEditGuests ? booking.id : null);
  const [date, setDate] = useState(toDate(booking.startsAt));
  const [start, setStart] = useState(toTime(booking.startsAt));
  const [end, setEnd] = useState(toTime(booking.endsAt));
  const [guests, setGuestList] = useState(null);
  const [saving, setSaving] = useState(false);

  const list = guests ?? (currentGuests.data ?? []).map((guest) => ({ ...guest, fullName: guest.fullName }));
  const validRange = date && start && end && end > start;
  const startsAt = validRange ? toInstant(date, start) : null;
  const endsAt = validRange ? toInstant(date, end) : null;
  const timeChanged = validRange && (new Date(startsAt).getTime() !== new Date(booking.startsAt).getTime()
    || new Date(endsAt).getTime() !== new Date(booking.endsAt).getTime());
  const clash = validRange ? others.find((other) => other.id !== booking.id
    && other.facilityId === booking.facilityId
    && BLOCKING_BOOKING_STATUSES.includes(other.status)
    && rangesOverlap(startsAt, endsAt, other.startsAt, other.endsAt)) : null;
  const guestsChanged = guests !== null;

  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!clash) return;
    toast.warning('Schedule conflict', {
      id: 'podcast-edit-conflict',
      description: `Clashes with ${clash.reference}: "${clash.purpose}".`,
    });
  }, [clash]);

  async function save(event) {
    event.preventDefault();
    if (!validRange || clash || (!timeChanged && !guestsChanged)) return;
    setSaving(true);
    try {
      if (timeChanged) await reschedule.mutateAsync({ id: booking.id, startsAt, endsAt });
      if (guestsChanged) await setGuests.mutateAsync({ bookingId: booking.id, submitterIds: list.map((guest) => guest.id) });
      toast.success(`${booking.reference} updated`, { description: 'The requester has been notified of the change.' });
      onClose();
    } catch (reason) {
      const conflict = bookingConflict(reason);
      toast.error(conflict ? 'That time clashes with another session' : 'Could not save the changes', {
        description: conflict ? conflictSummary(conflict) : reason instanceof Error ? reason.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="podcast-booking-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="podcast-edit-title" onClick={onClose}>
      <section className="podcast-booking-modal" onClick={(event) => event.stopPropagation()}>
        <div className="podcast-booking-modal-heading">
          <div>
            <p className="eyebrow">{booking.reference}</p>
            <h2 id="podcast-edit-title">Edit studio booking</h2>
            <p>{booking.purpose}</p>
          </div>
          <button type="button" className="podcast-booking-modal-close" aria-label="Close edit" onClick={onClose}><X size={17} /></button>
        </div>
        <form className="tx-form podcast-booking-modal-form" onSubmit={save}>
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="pod-edit-date">Date*</label>
              <input id="pod-edit-date" type="date" required value={date} onChange={(event) => setDate(event.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="pod-edit-start">Start time*</label>
              <input id="pod-edit-start" type="time" required value={start} onChange={(event) => setStart(event.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="pod-edit-end">End time*</label>
              <input id="pod-edit-end" type="time" required value={end} onChange={(event) => setEnd(event.target.value)} />
            </div>
          </div>
          {!validRange && <p className="tx-field-error" role="alert">The end time must be after the start time.</p>}

          {canEditGuests && (
            <div className="form-field">
              <label htmlFor="pod-edit-guest">Guests (submitter accounts)</label>
              {currentGuests.isPending && <p className="podcast-panel-note">Loading guests…</p>}
              {currentGuests.isSuccess && (
                <>
                  {list.length > 0 && (
                    <ul className="pod-guest-list" aria-label="Guests">
                      {list.map((guest) => (
                        <li key={guest.id}>
                          <SubmitterPicker token={token} value={guest} onChange={() => setGuestList(list.filter((entry) => entry.id !== guest.id))} />
                        </li>
                      ))}
                    </ul>
                  )}
                  <SubmitterPicker
                    key={list.length}
                    id="pod-edit-guest"
                    label="Add a guest"
                    token={token}
                    value={null}
                    exclude={list.map((guest) => guest.id)}
                    placeholder="Search guests by name, email or student number"
                    onChange={(account) => { if (account) setGuestList([...list, account]); }}
                  />
                </>
              )}
              {currentGuests.isError && <p className="tx-field-error" role="alert">Could not load the current guests. Close and try again.</p>}
            </div>
          )}

          <div className="tx-actions">
            <button type="submit" className="btn btn-primary" disabled={!validRange || Boolean(clash) || (!timeChanged && !guestsChanged) || saving}>
              {saving ? <LoaderCircle className="spin" size={15} /> : <Save size={15} />}Save changes
            </button>
            <button type="button" className="btn btn-outline" onClick={onClose}>Close</button>
          </div>
        </form>
      </section>
    </div>
  );
}
