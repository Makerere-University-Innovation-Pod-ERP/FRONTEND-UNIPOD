import { useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Award, CalendarDays, ChevronRight, CircleCheck, Clock3, Flag, GraduationCap, MapPin, Mic, Sparkles, Target, User, Users, Wallet, X } from 'lucide-react';
import { useMyTrainingAndMentorship } from '@/hooks/useSubmitters';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import './MySubmissionsPage.css';
import './MyTrainingMentorshipPage.css';

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const monthFmt = new Intl.DateTimeFormat('en-GB', { month: 'short' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

function day(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : dateFmt.format(date);
}

function time(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : timeFmt.format(date);
}

function DateBadge({ value }) {
  const date = new Date(value);
  const valid = !Number.isNaN(date.getTime());
  return (
    <span className="mtm-date" aria-hidden="true">
      <strong>{valid ? date.getDate() : '—'}</strong>
      <small>{valid ? monthFmt.format(date) : ''}</small>
    </span>
  );
}

function label(value) {
  return String(value ?? '').toLowerCase().replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());
}

function tone(status) {
  if (['COMPLETED', 'CONFIRMED', 'APPROVED'].includes(status)) return 'green';
  if (['ACTION_REQUIRED', 'PENDING_PAYMENT', 'PENDING'].includes(status)) return 'amber';
  if (['CANCELLED', 'REJECTED'].includes(status)) return 'rose';
  return 'blue';
}

function Section({ icon: Icon, title, subtitle, count, empty, children, accent }) {
  return (
    <section className="mtm-section" data-accent={accent} aria-label={title}>
      <header className="mtm-section__head">
        <span className="mtm-section__icon" aria-hidden="true"><Icon size={18} /></span>
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        <b>{count}</b>
      </header>
      {count === 0
        ? <div className="mtm-empty"><span aria-hidden="true"><Icon size={22} /></span><p>{empty}</p></div>
        : <ul className="mtm-list">{children}</ul>}
    </section>
  );
}

export function MyTrainingMentorshipPage({ token }) {
  const query = useMyTrainingAndMentorship(token);
  const data = query.data;
  const [selectedFollowUp, setSelectedFollowUp] = useState(null);

  return (
    <div className="live-page page-enter my-submissions-page mtm-page">
      <section className="my-submissions-hero" aria-labelledby="mtm-title">
        <div className="my-submissions-hero-copy">
          <p className="eyebrow">MY WORKSPACE · TRAINING &amp; MENTORSHIP</p>
          <div className="my-submissions-title-row">
            <h1 id="mtm-title">Training &amp; Mentorship</h1>
          </div>
          <p className="my-submissions-hero-description">
            Your mentorship follow-ups, training seats and podcast sessions, as set up by the Multimedia team.
          </p>
          {data && (
            <dl className="mtm-hero-counts">
              <div><dd>{data.followUps.length}</dd><dt>Follow-ups</dt></div>
              <div><dd>{data.trainingSessions.length}</dd><dt>Training seats</dt></div>
              <div><dd>{data.bookings.length}</dd><dt>Studio sessions</dt></div>
            </dl>
          )}
        </div>
        <div className="my-submissions-hero-visual">
          <img src="/login-hero.jpg" alt="" />
          <div className="my-submissions-hero-image-shade" aria-hidden="true" />
          <div className="my-submissions-hero-orbit" aria-hidden="true" />
          <aside className="my-submissions-hero-stat" aria-label="Training and mentorship overview">
            <span className="my-submissions-hero-stat-label">
              <Sparkles size={13} aria-hidden="true" />
              YOUR PROGRESS
            </span>
            <strong>{data ? data.followUps.length + data.trainingSessions.length + data.bookings.length : '—'}</strong>
            <span>activities in your workspace</span>
          </aside>
          <div className="my-submissions-hero-caption">
            <span>MAKERERE UNIVERSITY · UNIPOD</span>
            <p>Learn, grow<br />and build.</p>
          </div>
        </div>
      </section>

      {query.isPending && <LoadingSkeleton label="Loading your training and mentorship…" />}
      {query.isError && (
        <p className="api-error api-error-banner" role="alert">
          {query.error instanceof Error ? query.error.message : 'Could not load your training and mentorship.'}
        </p>
      )}

      {data && (
        <div className="mtm-grid">
          <Section icon={Target} accent="forest" title="Mentorship follow-ups" subtitle="Check-ins with your mentor" count={data.followUps.length} empty="No mentorship follow-ups yet. Your mentor will schedule one with you.">
            {data.followUps.map((item) => (
              <li
                key={item.id}
                className="mtm-card mtm-card--clickable"
                data-tone={tone(item.status)}
                tabIndex={0}
                aria-label={`View details for ${item.title}`}
                onClick={() => setSelectedFollowUp(item)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setSelectedFollowUp(item);
                  }
                }}
              >
                <DateBadge value={item.scheduledDate} />
                <div className="mtm-card__main">
                  <div className="mtm-card__head">
                    <b>{item.title}</b>
                    <span className="mtm-pill" data-tone={tone(item.status)}>{label(item.status)}</span>
                  </div>
                  <p className="mtm-meta"><CalendarDays size={13} aria-hidden="true" />{day(item.scheduledDate)} · Mentor: {item.mentor}</p>
                  <p className="mtm-focus">{item.focus}</p>
                  <div className="mtm-progress-row">
                    <div className="mtm-progress" role="progressbar" aria-valuenow={item.progressPercent} aria-valuemin={0} aria-valuemax={100} aria-label={`Progress ${item.progressPercent}%`}>
                      <i style={{ width: `${item.progressPercent}%` }} />
                    </div>
                    <small>{item.progressPercent}% complete</small>
                  </div>
                  {item.outcome && <p className="mtm-note"><CircleCheck size={14} aria-hidden="true" /><span><b>Outcome:</b> {item.outcome}</span></p>}
                  {item.nextSteps && <p className="mtm-note"><Target size={14} aria-hidden="true" /><span><b>Next steps:</b> {item.nextSteps}</span></p>}
                  <span className="mtm-card__cta">View details<ChevronRight size={14} aria-hidden="true" /></span>
                </div>
              </li>
            ))}
          </Section>

          <Section icon={GraduationCap} accent="gold" title="Training sessions" subtitle="Courses you are signed up for" count={data.trainingSessions.length} empty="You are not signed up for any training sessions.">
            {data.trainingSessions.map((item) => (
              <li key={item.participantId} className="mtm-card" data-tone={tone(item.status)}>
                <DateBadge value={item.startsAt} />
                <div className="mtm-card__main">
                  <div className="mtm-card__head">
                    <b>{item.title}</b>
                    <span className="mtm-pill" data-tone={tone(item.status)}>{label(item.status)}</span>
                  </div>
                  <p className="mtm-meta"><Clock3 size={13} aria-hidden="true" />{day(item.startsAt)} · {time(item.startsAt)}</p>
                  {item.venue && <p className="mtm-meta"><MapPin size={13} aria-hidden="true" />{item.venue}</p>}
                  {item.facilitator && <p className="mtm-meta"><Users size={13} aria-hidden="true" />Facilitator: {item.facilitator}</p>}
                  {item.status === 'PENDING_PAYMENT' && <p className="mtm-note mtm-note--warn"><Wallet size={14} aria-hidden="true" /><span>Payment of UGX {item.fee.toLocaleString()} is needed to confirm your seat. Check Invoices and Payments.</span></p>}
                  <small className="mtm-attendance">{item.passed && <Award size={13} aria-hidden="true" />}Attendance: {label(item.attendance ?? 'UNMARKED')}{item.passed ? ' · Passed' : ''}</small>
                </div>
              </li>
            ))}
          </Section>

          <Section icon={Mic} accent="blue" title="Podcast & studio sessions" subtitle="Your studio bookings" count={data.bookings.length} empty="You have not been added to any studio sessions.">
            {data.bookings.map((item) => (
              <li key={item.id} className="mtm-card" data-tone={tone(item.status)}>
                <DateBadge value={item.startsAt} />
                <div className="mtm-card__main">
                  <div className="mtm-card__head">
                    <b>{item.purpose || item.facilityName}</b>
                    <span className="mtm-pill" data-tone={tone(item.status)}>{label(item.status)}</span>
                  </div>
                  <p className="mtm-meta"><Clock3 size={13} aria-hidden="true" />{day(item.startsAt)} · {time(item.startsAt)}–{time(item.endsAt)}</p>
                  <small className="mtm-ref">{item.facilityName} · {item.reference}</small>
                </div>
              </li>
            ))}
          </Section>
        </div>
      )}
      <DialogPrimitive.Root open={Boolean(selectedFollowUp)} onOpenChange={(open) => { if (!open) setSelectedFollowUp(null); }}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="mtm-details-overlay" />
          <DialogPrimitive.Content className="mtm-details" data-tone={selectedFollowUp ? tone(selectedFollowUp.status) : undefined}>
            <header className="mtm-details__header">
              <span className="mtm-details__icon" aria-hidden="true"><Target size={22} /></span>
              <div>
                <span className="mtm-details__eyebrow">MENTORSHIP FOLLOW-UP</span>
                <DialogPrimitive.Title className="mtm-details__title">{selectedFollowUp?.title ?? 'Follow-up details'}</DialogPrimitive.Title>
                <DialogPrimitive.Description className="mtm-details__description">
                  {selectedFollowUp ? `With ${selectedFollowUp.mentor} · ${day(selectedFollowUp.scheduledDate)}` : ''}
                </DialogPrimitive.Description>
              </div>
              <DialogPrimitive.Close className="mtm-details__close" aria-label="Close follow-up details"><X size={17} aria-hidden="true" /></DialogPrimitive.Close>
            </header>
            {selectedFollowUp && (
              <div className="mtm-details__body">
                <div className="mtm-details__summary">
                  <span className="mtm-pill" data-tone={tone(selectedFollowUp.status)}>{label(selectedFollowUp.status)}</span>
                  <div className="mtm-progress-row">
                    <div className="mtm-progress" role="progressbar" aria-valuenow={selectedFollowUp.progressPercent} aria-valuemin={0} aria-valuemax={100} aria-label={`Progress ${selectedFollowUp.progressPercent}%`}>
                      <i style={{ width: `${selectedFollowUp.progressPercent}%` }} />
                    </div>
                    <small>{selectedFollowUp.progressPercent}% complete</small>
                  </div>
                </div>
                <dl className="mtm-details__grid">
                  <div><dt><CalendarDays size={13} aria-hidden="true" />Follow-up date</dt><dd>{day(selectedFollowUp.scheduledDate)}</dd></div>
                  <div><dt><User size={13} aria-hidden="true" />Mentor</dt><dd>{selectedFollowUp.mentor}</dd></div>
                  {selectedFollowUp.priority && <div><dt><Flag size={13} aria-hidden="true" />Priority</dt><dd>{label(selectedFollowUp.priority)}</dd></div>}
                  {selectedFollowUp.programName && <div><dt><GraduationCap size={13} aria-hidden="true" />Programme</dt><dd>{[selectedFollowUp.programName, selectedFollowUp.cohort].filter(Boolean).join(' · ')}</dd></div>}
                  {selectedFollowUp.updatedAt && <div><dt><Clock3 size={13} aria-hidden="true" />Last updated</dt><dd>{day(selectedFollowUp.updatedAt)}</dd></div>}
                </dl>
                <section className="mtm-details__block">
                  <h3>Focus area</h3>
                  <p>{selectedFollowUp.focus}</p>
                </section>
                <section className="mtm-details__block mtm-details__block--outcome">
                  <h3><CircleCheck size={14} aria-hidden="true" />Outcome</h3>
                  <p>{selectedFollowUp.outcome || 'No outcome has been recorded yet.'}</p>
                </section>
                <section className="mtm-details__block mtm-details__block--next">
                  <h3><Target size={14} aria-hidden="true" />Next steps</h3>
                  <p>{selectedFollowUp.nextSteps || 'Your mentor will add next steps after the follow-up.'}</p>
                </section>
              </div>
            )}
            <footer className="mtm-details__footer">
              <DialogPrimitive.Close className="btn btn-outline">Close</DialogPrimitive.Close>
            </footer>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  );
}
