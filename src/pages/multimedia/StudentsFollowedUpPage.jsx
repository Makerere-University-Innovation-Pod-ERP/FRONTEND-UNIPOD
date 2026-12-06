import { useState } from 'react';
import { SubmitterPicker } from '@/components/SubmitterPicker';
import { submitterLabel } from '@/services/submitters';
import { Activity, ArrowUpRight, CalendarDays, CheckCircle2, FileText, Flag, GraduationCap, Plus, RefreshCw, Search, Target, Trash2, User, UserCheck, UsersRound, X } from 'lucide-react';
import { FormAlert } from '@/components/FormAlert';
import { SubmissionDatePicker } from '@/components/SubmissionDatePicker';
import { PageHeroBanner } from '@/components/PageHeroBanner';
import { useCreateFollowUp, useDeleteMentorshipFollowUp, useMentorshipFollowUps, useUpdateMentorshipFollowUp } from '@/hooks/useTraining';
import { ErrorBanner, Loading } from './shared';
import './StudentsFollowedUpPage.css';
import { PageGuide, PageGuideTrigger, usePageGuide } from '@/components/PageGuide';

const GUIDE_KEY = 'students-followed-up-guide-dismissed';
const GUIDE_STEPS = [
  {
    target: '.mentorship-hero .inbox-hero-actions',
    title: 'Add a follow-up',
    description: 'Record a new mentorship follow-up with a mentor, a date and a focus area.',
  },
  {
    target: '.mentorship-metrics',
    title: 'See who needs support',
    description: 'These cards count follow-ups that need attention, are completed, and the total tracked.',
  },
  {
    target: '.mentorship-register',
    title: 'Open any follow-up',
    description: 'Search or filter the register, then select a row to update its status and notes.',
  },
];

const STATUS_OPTIONS = [
  { value: 'PENDING_FOLLOW_UP', label: 'Pending Follow-up' },
  { value: 'ACTION_REQUIRED', label: 'Action Required' },
  { value: 'SCHEDULED', label: 'Scheduled' },
  { value: 'COMPLETED', label: 'Completed' },
];
const STATUS_LABEL = Object.fromEntries(STATUS_OPTIONS.map((option) => [option.value, option.label]));
const PRIORITY_LABEL = { NORMAL: 'Normal', HIGH: 'High', URGENT: 'Urgent' };
const PRIORITY_HINT = { NORMAL: 'Routine check-in', HIGH: 'Needs attention soon', URGENT: 'Act today' };
const NEW_FOLLOW_UP_DEFAULTS = { title: '', mentee: '', mentor: '', scheduledDate: '', focus: '', priority: 'NORMAL', notes: '' };

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function getInitials(value) {
  return value.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '—';
}

const AVATAR_TONES = ['red', 'blue', 'green', 'amber', 'violet', 'teal'];

function avatarTone(name) {
  const total = [...String(name ?? '')].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return AVATAR_TONES[total % AVATAR_TONES.length];
}

/** "Today", "In 3 days" or "2 days overdue" for a YYYY-MM-DD check-in date; empty when unknown. */
function checkInHint(value, status) {
  if (!value || status === 'COMPLETED') return { text: '', tone: 'none' };
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return { text: '', tone: 'none' };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((date - today) / 86_400_000);
  if (days < 0) return { text: `${-days} ${-days === 1 ? 'day' : 'days'} overdue`, tone: 'late' };
  if (days === 0) return { text: 'Today', tone: 'soon' };
  if (days <= 7) return { text: `In ${days} ${days === 1 ? 'day' : 'days'}`, tone: 'soon' };
  return { text: `In ${days} days`, tone: 'ok' };
}

function statusTone(status) {
  if (status === 'COMPLETED') return 'tx-positive';
  if (status === 'ACTION_REQUIRED') return 'tx-danger';
  return 'tx-attention';
}

export function StudentsFollowedUpPage({ token }) {
  const followUpsQuery = useMentorshipFollowUps(token);
  const updateFollowUp = useUpdateMentorshipFollowUp(token);
  const deleteFollowUp = useDeleteMentorshipFollowUp(token);
  const createFollowUp = useCreateFollowUp(token);
  const [selectedId, setSelectedId] = useState(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [dialogError, setDialogError] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newFollowUp, setNewFollowUp] = useState(NEW_FOLLOW_UP_DEFAULTS);
  const [menteeAccount, setMenteeAccount] = useState(null);
  const [createError, setCreateError] = useState('');
  const [invalidFields, setInvalidFields] = useState([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [recentIds, setRecentIds] = useState([]);

  const followUps = followUpsQuery.data ?? [];
  // Newest first. The API sends createdAt; anything added in this session is pinned to the top
  // as well, so the new row shows first even if the server has not sent a timestamp.
  const newestFirst = followUps
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const pinA = recentIds.indexOf(a.item.id);
      const pinB = recentIds.indexOf(b.item.id);
      if (pinA !== -1 || pinB !== -1) return (pinA === -1 ? Infinity : pinA) - (pinB === -1 ? Infinity : pinB);
      const timeA = a.item.createdAt ? Date.parse(a.item.createdAt) : Number.NEGATIVE_INFINITY;
      const timeB = b.item.createdAt ? Date.parse(b.item.createdAt) : Number.NEGATIVE_INFINITY;
      return timeA === timeB ? a.index - b.index : timeB - timeA;
    })
    .map(({ item }) => item);
  const selected = followUps.find((item) => item.id === selectedId) ?? null;
  const pendingCount = followUps.filter((item) => item.status === 'PENDING_FOLLOW_UP' || item.status === 'ACTION_REQUIRED').length;
  const completedCount = followUps.filter((item) => item.status === 'COMPLETED').length;

  const needle = query.trim().toLowerCase();
  const visibleFollowUps = newestFirst.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (!needle) return true;
    return [item.mentee, item.title, item.mentor, item.focus, item.programName, item.cohort]
      .some((value) => String(value ?? '').toLowerCase().includes(needle));
  });
  const filtering = needle !== '' || statusFilter !== 'all';

  function openFollowUp(item) {
    setSelectedId(item.id);
    setNotesDraft(item.notes ?? '');
    setDialogError('');
  }

  async function save(status) {
    if (!selected) return;
    setDialogError('');
    try {
      await updateFollowUp.mutateAsync({ id: selected.id, status, notes: notesDraft, version: selected.version });
    } catch (reason) {
      setDialogError(reason instanceof Error ? reason.message : 'Could not save the follow-up.');
    }
  }

  async function removeFollowUp() {
    if (!selected) return;
    if (!window.confirm(`Delete the follow-up for ${selected.mentee}? This cannot be undone.`)) return;
    setDialogError('');
    try {
      await deleteFollowUp.mutateAsync(selected.id);
      setSelectedId(null);
    } catch (reason) {
      setDialogError(reason instanceof Error ? reason.message : 'Could not delete the follow-up.');
    }
  }

  function setNewField(field) {
    return (event) => {
      setNewFollowUp((prev) => ({ ...prev, [field]: event.target.value }));
      setInvalidFields((prev) => (prev.includes(field) ? prev.filter((name) => name !== field) : prev));
    };
  }

  async function submitNewFollowUp(event) {
    event.preventDefault();
    setCreateError('');
    setInvalidFields([]);
    const { title, mentee, mentor, scheduledDate, focus } = newFollowUp;
    const problems = [
      ['title', title, 'Give the follow-up a short title.'],
      ['mentee', menteeAccount ? mentee : '', 'Pick the submitter being mentored.'],
      ['mentor', mentor, 'Enter the mentor responsible.'],
      ['scheduledDate', scheduledDate, 'Pick a follow-up date.'],
      ['focus', focus, 'Describe what the follow-up will focus on.'],
    ].filter(([, value]) => !value.trim());
    if (problems.length > 0) {
      setInvalidFields(problems.map(([field]) => field));
      setCreateError({
        title: problems.length === 1 ? 'One thing needs fixing' : `${problems.length} things need fixing`,
        items: problems.map(([, , message]) => message),
      });
      const firstId = { scheduledDate: 'date' }[problems[0][0]] ?? problems[0][0];
      document.getElementById(`new-followup-${firstId}`)?.focus();
      return;
    }
    try {
      const created = await createFollowUp.mutateAsync({
        title: title.trim(),
        mentee: mentee.trim(),
        menteeUserId: menteeAccount.id,
        mentor: mentor.trim(),
        scheduledDate,
        focus: focus.trim(),
        priority: newFollowUp.priority,
        ...(newFollowUp.notes.trim() ? { notes: newFollowUp.notes.trim() } : {}),
      });
      if (created?.id) setRecentIds((prev) => [created.id, ...prev]);
      setNewFollowUp(NEW_FOLLOW_UP_DEFAULTS);
      setMenteeAccount(null);
      setShowCreateForm(false);
    } catch (reason) {
      setCreateError({ title: 'The follow-up could not be added', items: [reason instanceof Error ? reason.message : 'Something went wrong. Please try again.'] });
    }
  }

  const guide = usePageGuide({ storageKey: GUIDE_KEY, steps: GUIDE_STEPS, ready: !followUpsQuery.isPending });

  return (
    <div className="live-page page-enter students-followed-up-page">
      <PageGuide guide={guide} steps={GUIDE_STEPS} label='Students followed up' titleId='followed-up-guide' />
      <PageHeroBanner
        id="students-followed-up-title"
        className="mentorship-hero"
        eyebrow="STUDENT SUPPORT · MULTIMEDIA"
        title={<>Students <em>followed up</em></>}
        description="Keep every mentorship check-in moving forward. See who needs support, what comes next, and where each student is headed."
        metaPrimary={followUpsQuery.isPending
          ? 'Loading follow-ups'
          : `${followUps.length} follow-up${followUps.length === 1 ? '' : 's'} tracked`}
        metaSecondary="Support plans that keep ideas moving"
        icon={UsersRound}
        statValue={followUpsQuery.isPending ? '—' : pendingCount}
        statLabel="Need attention"
        statIcon={Activity}
        actions={(
          <>
            <PageGuideTrigger guide={guide} />
            <button type="button" className="btn btn-primary" onClick={() => setShowCreateForm(true)}>
              <Plus size={16} aria-hidden="true" />Add follow-up
            </button>
          </>
        )}
      />

      <ErrorBanner error={followUpsQuery.error} fallback="Could not load mentorship follow-ups." />

      <section className="live-metrics tx-metrics mentorship-metrics" aria-label="Mentorship overview">
        <article className="live-metric mentorship-metric mentorship-metric--attention">
          <span className="mentorship-metric-icon"><Activity size={18} aria-hidden="true" /></span>
          <div>
            <p>Needs follow-up</p>
            <strong>{followUpsQuery.isPending ? '—' : pendingCount}</strong>
            <small>Students awaiting their next check-in</small>
          </div>
        </article>
        <article className="live-metric mentorship-metric mentorship-metric--complete">
          <span className="mentorship-metric-icon"><CheckCircle2 size={18} aria-hidden="true" /></span>
          <div>
            <p>Completed</p>
            <strong>{followUpsQuery.isPending ? '—' : completedCount}</strong>
            <small>Milestones closed out</small>
          </div>
        </article>
        <article className="live-metric mentorship-metric mentorship-metric--total">
          <span className="mentorship-metric-icon"><UsersRound size={18} aria-hidden="true" /></span>
          <div>
            <p>Total tracked</p>
            <strong>{followUpsQuery.isPending ? '—' : followUps.length}</strong>
            <small>Mentorship records in view</small>
          </div>
        </article>
      </section>

      <section className="live-panel tx-table-panel mentorship-register" aria-labelledby="mentorship-register-title">
        <div className="mentorship-register-heading">
          <div>
            <p className="mentorship-section-eyebrow">MENTORSHIP WORKSPACE</p>
            <h2 id="mentorship-register-title">Follow-up register</h2>
            <p>Review each student’s next check-in, focus area, and current progress.</p>
          </div>
          <span className="mentorship-record-count">
            <UsersRound size={15} aria-hidden="true" />
            {followUpsQuery.isPending
              ? 'Loading records'
              : filtering
                ? `${visibleFollowUps.length} of ${followUps.length} records`
                : `${followUps.length} ${followUps.length === 1 ? 'record' : 'records'}`}
          </span>
        </div>
        {followUpsQuery.isPending ? (
          <Loading label="Loading follow-ups…" variant="table" />
        ) : (
          <>
          <div className="mentorship-toolbar">
            <label className="mentorship-search">
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search follow-ups"
                placeholder="Search student, mentor, focus or plan"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query && (
                <button type="button" aria-label="Clear follow-up search" onClick={() => setQuery('')}>
                  <X size={15} />
                </button>
              )}
            </label>
            <div className="mentorship-chips" role="group" aria-label="Filter by status">
              {[{ value: 'all', label: 'All' }, ...STATUS_OPTIONS].map((option) => {
                const count = option.value === 'all' ? followUps.length : followUps.filter((item) => item.status === option.value).length;
                return (
                  <button
                    key={option.value}
                    type="button"
                    className={`mentorship-chip${statusFilter === option.value ? ' is-active' : ''}`}
                    data-status={option.value}
                    aria-pressed={statusFilter === option.value}
                    onClick={() => setStatusFilter(option.value)}
                  >
                    {option.label}<b>{count}</b>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="live-table-wrap">
            <table className="live-table mentorship-table" aria-label="Mentorship follow-ups">
              <thead>
                <tr>
                  <th scope="col">STUDENT &amp; PLAN</th>
                  <th scope="col">MENTOR</th>
                  <th scope="col">FOCUS AREA</th>
                  <th scope="col">NEXT CHECK-IN</th>
                  <th scope="col">STATUS</th>
                  <th scope="col">PRIORITY</th>
                  <th scope="col">PROGRESS</th>
                  <th scope="col"><span className="visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {visibleFollowUps.map((item) => {
                  const hint = checkInHint(item.scheduledDate, item.status);
                  return (
                  <tr key={item.id} data-testid={`followup-row-${item.id}`} data-status={item.status.toLowerCase().replaceAll('_', '-')} onClick={() => openFollowUp(item)}>
                    <td data-label="Student & plan">
                      <div className="mentorship-person">
                        <span className={`mentorship-avatar is-${avatarTone(item.mentee)}`} aria-hidden="true">{getInitials(item.mentee)}</span>
                        <span className="mentorship-person-copy">
                          <b className="tx-strong">{item.mentee}</b>
                          <small title={item.title}>{item.title}</small>
                          {(item.programName || item.cohort) && (
                            <small className="tx-muted">
                              {[item.programName, item.cohort].filter(Boolean).join(' · ')}
                            </small>
                          )}
                        </span>
                      </div>
                    </td>
                    <td data-label="Mentor">
                      <span className="mentorship-mentor"><User size={14} aria-hidden="true" />{item.mentor}</span>
                    </td>
                    <td data-label="Focus area"><span className="mentorship-focus">{item.focus}</span></td>
                    <td data-label="Next check-in">
                      <span className="mentorship-checkin">
                        <span className="mentorship-date"><CalendarDays size={14} aria-hidden="true" />{formatDate(item.scheduledDate)}</span>
                        {hint.text && <small className={`mentorship-hint is-${hint.tone}`}>{hint.text}</small>}
                      </span>
                    </td>
                    <td data-label="Status"><span className={`tx-status ${statusTone(item.status)}`}><i aria-hidden="true" />{STATUS_LABEL[item.status]}</span></td>
                    <td data-label="Priority">
                      <span className={`mentorship-prio mentorship-prio--${item.priority.toLowerCase()}`}>
                        <i aria-hidden="true" />{PRIORITY_LABEL[item.priority]}
                      </span>
                    </td>
                    <td data-label="Progress">
                      <span className="mentorship-progress">
                        <span className="mentorship-progress__track" role="progressbar" aria-label={`${item.progressPercent}% progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.progressPercent}>
                          <i style={{ width: `${Math.max(0, Math.min(100, item.progressPercent))}%` }} />
                        </span>
                        <b>{item.progressPercent}%</b>
                      </span>
                    </td>
                    <td data-label="Actions">
                      <button
                        type="button"
                        className="mentorship-open-action"
                        aria-label={`Open follow-up for ${item.mentee}`}
                        title="View follow-up"
                        onClick={(event) => {
                          event.stopPropagation();
                          openFollowUp(item);
                        }}
                      >
                        <ArrowUpRight size={16} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                  );
                })}
                {followUps.length > 0 && visibleFollowUps.length === 0 && (
                  <tr>
                    <td colSpan={8}>
                      <div className="mentorship-empty-state">
                        <span className="mentorship-empty-icon"><Search size={22} aria-hidden="true" /></span>
                        <h3>No matching follow-ups</h3>
                        <p>Try another name, mentor or focus area, or clear the filters.</p>
                        <button type="button" className="btn btn-outline" onClick={() => { setQuery(''); setStatusFilter('all'); }}>
                          Clear filters
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
                {followUps.length === 0 && (
                  <tr>
                    <td colSpan={8}>
                      {followUpsQuery.error ? (
                        <div className="mentorship-empty-state">
                          <span className="mentorship-empty-icon"><Activity size={22} aria-hidden="true" /></span>
                          <h3>Follow-ups could not load</h3>
                          <p>Your mentorship records are safe. Try loading them again.</p>
                          <button
                            type="button"
                            className="btn btn-outline"
                            onClick={() => void followUpsQuery.refetch()}
                            disabled={followUpsQuery.isFetching}
                          >
                            <RefreshCw size={15} aria-hidden="true" />Try again
                          </button>
                        </div>
                      ) : (
                        <div className="mentorship-empty-state">
                          <span className="mentorship-empty-icon"><UsersRound size={22} aria-hidden="true" /></span>
                          <h3>No mentorship follow-ups yet</h3>
                          <p>Create a follow-up to keep a student’s next step clear and on track.</p>
                          <button type="button" className="btn btn-primary" onClick={() => setShowCreateForm(true)}>
                            <Plus size={15} aria-hidden="true" />Add the first follow-up
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      {selected && (() => {
        const hint = checkInHint(selected.scheduledDate, selected.status);
        const percent = Math.max(0, Math.min(100, selected.progressPercent ?? 0));
        const close = () => setSelectedId(null);
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mentorship-detail-title"
            className="mv-overlay"
            onClick={close}
            onKeyDown={(event) => { if (event.key === 'Escape') close(); }}
          >
            <div className="mv-window" onClick={(event) => event.stopPropagation()}>
              <header className="mv-hero" data-status={selected.status.toLowerCase().replaceAll('_', '-')}>
                <span className={`mv-avatar is-${avatarTone(selected.mentee)}`} aria-hidden="true">{getInitials(selected.mentee)}</span>
                <div className="mv-hero__copy">
                  <p>Mentorship follow-up</p>
                  <h3 id="mentorship-detail-title">{selected.title}</h3>
                  <div className="mv-hero__badges">
                    <span className="mv-pill"><i aria-hidden="true" />{STATUS_LABEL[selected.status]}</span>
                    <span className={`mv-pill mv-pill--${selected.priority.toLowerCase()}`}><Flag size={11} aria-hidden="true" />{PRIORITY_LABEL[selected.priority]} priority</span>
                  </div>
                </div>
                <button type="button" onClick={close} className="mv-close" aria-label="Close" autoFocus>
                  <X size={18} />
                </button>
              </header>

              <div className="mv-body">
                <section className="mv-progress" aria-label="Progress">
                  <div className="mv-progress__top">
                    <span>Progress</span>
                    <strong>{percent}%</strong>
                  </div>
                  <div className="mv-progress__track" aria-hidden="true"><i style={{ width: `${percent}%` }} /></div>
                </section>

                <dl className="mv-facts">
                  <div>
                    <dt><GraduationCap size={14} aria-hidden="true" />Mentee</dt>
                    <dd>{selected.mentee}</dd>
                  </div>
                  <div>
                    <dt><User size={14} aria-hidden="true" />Mentor</dt>
                    <dd>{selected.mentor}</dd>
                  </div>
                  <div>
                    <dt><CalendarDays size={14} aria-hidden="true" />Next check-in</dt>
                    <dd>
                      {formatDate(selected.scheduledDate)}
                      {hint.text && <small className={`mentorship-hint is-${hint.tone}`}>{hint.text}</small>}
                    </dd>
                  </div>
                  {(selected.programName || selected.cohort) && (
                    <div>
                      <dt><Activity size={14} aria-hidden="true" />Programme</dt>
                      <dd>{[selected.programName, selected.cohort].filter(Boolean).join(' · ')}</dd>
                    </div>
                  )}
                </dl>

                <section className="mv-card mv-focus" aria-label="Focus area">
                  <div className="mv-card__title"><Target size={14} aria-hidden="true" />Focus area</div>
                  <p>{selected.focus}</p>
                </section>

                <div className="mv-card">
                  <span className="mv-card__title" id="mv-status-label"><CheckCircle2 size={14} aria-hidden="true" />Update status</span>
                  <div className="mv-segments" role="group" aria-labelledby="mv-status-label">
                    {STATUS_OPTIONS.map((option) => (
                      <label key={option.value} className={`mv-segment mv-segment--${option.value.toLowerCase().replaceAll('_', '-')}${selected.status === option.value ? ' is-selected' : ''}`}>
                        <input
                          type="radio"
                          name="follow-up-status"
                          checked={selected.status === option.value}
                          onChange={() => save(option.value)}
                          disabled={updateFollowUp.isPending}
                        />
                        <i aria-hidden="true" />{option.label}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="mv-card">
                  <label className="mv-card__title" htmlFor="follow-up-notes"><FileText size={14} aria-hidden="true" />Notes</label>
                  <textarea
                    id="follow-up-notes"
                    rows={4}
                    placeholder="Add what was discussed, agreed or still open…"
                    value={notesDraft}
                    onChange={(event) => setNotesDraft(event.target.value)}
                  />
                </div>

                {dialogError && <p className="tx-field-error" role="alert">{dialogError}</p>}
              </div>

              <footer className="mv-foot">
                <button type="button" className="mv-danger" onClick={removeFollowUp} disabled={deleteFollowUp.isPending}>
                  <Trash2 size={14} />{deleteFollowUp.isPending ? 'Deleting…' : 'Delete follow-up'}
                </button>
                <button type="button" className="btn btn-outline mv-btn" onClick={close}>Close</button>
                <button type="button" className="btn btn-primary mv-btn" onClick={() => save(selected.status)} disabled={updateFollowUp.isPending}>
                  {updateFollowUp.isPending ? 'Saving…' : 'Save notes'}
                </button>
              </footer>
            </div>
          </div>
        );
      })()}

      {showCreateForm && (
        <div role="dialog" aria-modal="true" aria-labelledby="mentorship-create-title" className="ops-modal-overlay mentorship-modal-overlay" onClick={() => setShowCreateForm(false)}>
          <div className="ops-modal mentorship-dialog mentorship-create-dialog" onClick={(event) => event.stopPropagation()}>
            <div className="ops-modal-head mentorship-create-head">
              <span className="mentorship-create-icon" aria-hidden="true"><UserCheck size={22} /></span>
              <div>
                <span className="ops-modal-eyebrow">STUDENT SUPPORT</span>
                <h3 id="mentorship-create-title">Add a follow-up</h3>
                <p className="mentorship-dialog-intro">Set a clear next step and keep the student’s progress moving.</p>
              </div>
              <button type="button" onClick={() => setShowCreateForm(false)} className="ops-modal-close" aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <form className="tx-form mentorship-create-form" onSubmit={submitNewFollowUp} noValidate>
              <section className="mentorship-create-section mentorship-field--full" aria-labelledby="followup-who-heading">
                <h4 id="followup-who-heading"><span><GraduationCap size={14} aria-hidden="true" /></span>Who is involved</h4>
                <div className="mentorship-create-grid">
                  <div className="tx-field form-field mentorship-field--full">
                    <label className="tx-label" htmlFor="new-followup-title" data-required="true">Title</label>
                    <input id="new-followup-title" autoFocus placeholder="e.g. Pitch deck review" value={newFollowUp.title} onChange={setNewField('title')} aria-invalid={invalidFields.includes('title') || undefined} />
                  </div>
                  <div className="tx-field form-field">
                    <label className="tx-label" htmlFor="new-followup-mentee" data-required="true">Mentee (submitter)</label>
                    <SubmitterPicker
                      id="new-followup-mentee"
                      label="Mentee (submitter)"
                      token={token}
                      value={menteeAccount}
                      invalid={invalidFields.includes('mentee')}
                      onChange={(account) => {
                        setMenteeAccount(account);
                        setNewFollowUp((prev) => ({ ...prev, mentee: account ? submitterLabel(account) : '' }));
                        setInvalidFields((prev) => prev.filter((name) => name !== 'mentee'));
                      }}
                    />
                  </div>
                  <div className="tx-field form-field">
                    <label className="tx-label" htmlFor="new-followup-mentor" data-required="true">Mentor</label>
                    <input id="new-followup-mentor" placeholder="Mentor’s full name" value={newFollowUp.mentor} onChange={setNewField('mentor')} aria-invalid={invalidFields.includes('mentor') || undefined} />
                  </div>
                </div>
              </section>

              <section className="mentorship-create-section mentorship-field--full" aria-labelledby="followup-plan-heading">
                <h4 id="followup-plan-heading"><span><Target size={14} aria-hidden="true" /></span>The plan</h4>
                <div className="mentorship-create-grid">
                  <div className="tx-field form-field">
                    <span className="tx-label" data-required="true">Follow-up date</span>
                    <SubmissionDatePicker
                      id="new-followup-date"
                      label="Follow-up date"
                      value={newFollowUp.scheduledDate}
                      onChange={(value) => {
                        setNewFollowUp((prev) => ({ ...prev, scheduledDate: value }));
                        setInvalidFields((prev) => prev.filter((name) => name !== 'scheduledDate'));
                      }}
                      popoverClassName="mentorship-date-popover"
                    />
                  </div>
                  <div className="tx-field form-field" role="radiogroup" aria-label="Priority">
                    <span className="tx-label"><Flag size={12} aria-hidden="true" /> Priority</span>
                    <div className="mentorship-priority">
                      {Object.entries(PRIORITY_LABEL).map(([value, label]) => (
                        <label key={value} className={`mentorship-priority__option mentorship-priority__option--${value.toLowerCase()}${newFollowUp.priority === value ? ' is-selected' : ''}`} title={PRIORITY_HINT[value]}>
                          <input type="radio" name="new-followup-priority" value={value} checked={newFollowUp.priority === value} onChange={setNewField('priority')} />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="tx-field form-field mentorship-field--full">
                    <label className="tx-label" htmlFor="new-followup-focus" data-required="true">Focus</label>
                    <input id="new-followup-focus" placeholder="e.g. Investor readiness" value={newFollowUp.focus} onChange={setNewField('focus')} aria-invalid={invalidFields.includes('focus') || undefined} />
                  </div>
                  <div className="tx-field form-field mentorship-field--full">
                    <label className="tx-label" htmlFor="new-followup-notes">Notes <small>Optional · capacity building, startup motivation…</small></label>
                    <textarea id="new-followup-notes" rows={3} maxLength={1000} placeholder="Anything the mentor should know before the follow-up" value={newFollowUp.notes} onChange={setNewField('notes')} />
                    <span className="mentorship-char-count">{newFollowUp.notes.length}/1000</span>
                  </div>
                </div>
              </section>

              {createError && (
                <FormAlert className="mentorship-field--full" title={createError.title} items={createError.items} onDismiss={() => setCreateError('')} />
              )}
              <div className="ops-modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => setShowCreateForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={createFollowUp.isPending}>
                  <Plus size={15} aria-hidden="true" />{createFollowUp.isPending ? 'Saving…' : 'Add follow-up'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
