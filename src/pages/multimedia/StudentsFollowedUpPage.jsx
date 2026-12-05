import { useState } from 'react';
import { Activity, ArrowUpRight, CalendarDays, CheckCircle2, Plus, RefreshCw, Trash2, User, UsersRound, X } from 'lucide-react';
import { PageHeroBanner } from '@/components/PageHeroBanner';
import { useCreateFollowUp, useDeleteMentorshipFollowUp, useMentorshipFollowUps, useUpdateMentorshipFollowUp } from '@/hooks/useTraining';
import { ErrorBanner, Loading } from './shared';
import './StudentsFollowedUpPage.css';

const STATUS_OPTIONS = [
  { value: 'PENDING_FOLLOW_UP', label: 'Pending Follow-up' },
  { value: 'ACTION_REQUIRED', label: 'Action Required' },
  { value: 'SCHEDULED', label: 'Scheduled' },
  { value: 'COMPLETED', label: 'Completed' },
];
const STATUS_LABEL = Object.fromEntries(STATUS_OPTIONS.map((option) => [option.value, option.label]));
const PRIORITY_LABEL = { NORMAL: 'Normal', HIGH: 'High', URGENT: 'Urgent' };
const NEW_FOLLOW_UP_DEFAULTS = { title: '', mentee: '', mentor: '', scheduledDate: '', focus: '', priority: 'NORMAL', notes: '' };

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function getInitials(value) {
  return value.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '—';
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
  const [createError, setCreateError] = useState('');

  const followUps = followUpsQuery.data ?? [];
  const selected = followUps.find((item) => item.id === selectedId) ?? null;
  const pendingCount = followUps.filter((item) => item.status === 'PENDING_FOLLOW_UP' || item.status === 'ACTION_REQUIRED').length;
  const completedCount = followUps.filter((item) => item.status === 'COMPLETED').length;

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
    return (event) => setNewFollowUp((prev) => ({ ...prev, [field]: event.target.value }));
  }

  async function submitNewFollowUp(event) {
    event.preventDefault();
    setCreateError('');
    const { title, mentee, mentor, scheduledDate, focus } = newFollowUp;
    if (![title, mentee, mentor, scheduledDate, focus].every((value) => value.trim())) {
      setCreateError('Title, mentee, mentor, follow-up date and focus are all required.');
      return;
    }
    try {
      await createFollowUp.mutateAsync({
        title: title.trim(),
        mentee: mentee.trim(),
        mentor: mentor.trim(),
        scheduledDate,
        focus: focus.trim(),
        priority: newFollowUp.priority,
        ...(newFollowUp.notes.trim() ? { notes: newFollowUp.notes.trim() } : {}),
      });
      setNewFollowUp(NEW_FOLLOW_UP_DEFAULTS);
      setShowCreateForm(false);
    } catch (reason) {
      setCreateError(reason instanceof Error ? reason.message : 'Could not add the follow-up.');
    }
  }

  return (
    <div className="live-page page-enter students-followed-up-page">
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
          <button type="button" className="btn btn-primary" onClick={() => setShowCreateForm(true)}>
            <Plus size={16} aria-hidden="true" />Add follow-up
          </button>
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
            {followUpsQuery.isPending ? 'Loading records' : `${followUps.length} ${followUps.length === 1 ? 'record' : 'records'}`}
          </span>
        </div>
        {followUpsQuery.isPending ? (
          <Loading label="Loading follow-ups…" variant="table" />
        ) : (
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
                {followUps.map((item) => (
                  <tr key={item.id} data-testid={`followup-row-${item.id}`} onClick={() => openFollowUp(item)}>
                    <td data-label="Student & plan">
                      <div className="mentorship-person">
                        <span className="mentorship-avatar" aria-hidden="true">{getInitials(item.mentee)}</span>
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
                      <span className="mentorship-date"><CalendarDays size={14} aria-hidden="true" />{formatDate(item.scheduledDate)}</span>
                    </td>
                    <td data-label="Status"><span className={`tx-status ${statusTone(item.status)}`}><i aria-hidden="true" />{STATUS_LABEL[item.status]}</span></td>
                    <td data-label="Priority">
                      <span className={`mentorship-priority mentorship-priority--${item.priority.toLowerCase()}`}>
                        <i aria-hidden="true" />{PRIORITY_LABEL[item.priority]}
                      </span>
                    </td>
                    <td data-label="Progress">
                      <progress value={item.progressPercent} max="100" aria-label={`${item.progressPercent}% progress`} />
                      {' '}{item.progressPercent}%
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
                ))}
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
        )}
      </section>

      {selected && (
        <div role="dialog" aria-modal="true" aria-labelledby="mentorship-detail-title" className="ops-modal-overlay mentorship-modal-overlay" onClick={() => setSelectedId(null)}>
          <div className="ops-modal mentorship-dialog" onClick={(event) => event.stopPropagation()}>
            <div className="ops-modal-head">
              <div>
                <span className="ops-modal-eyebrow">MENTORSHIP FOLLOW-UP</span>
                <h3 id="mentorship-detail-title">{selected.title}</h3>
              </div>
              <button type="button" onClick={() => setSelectedId(null)} className="ops-modal-close" aria-label="Close">
                <X size={16} />
              </button>
            </div>

            <div className="ops-modal-facts">
              <div className="ops-modal-fact"><User size={14} color="var(--muted)" /><span><strong>Mentee:</strong> {selected.mentee}</span></div>
              <div className="ops-modal-fact"><User size={14} color="var(--muted)" /><span><strong>Mentor:</strong> {selected.mentor}</span></div>
              <div className="ops-modal-fact"><CalendarDays size={14} color="var(--muted)" /><span><strong>Next follow-up:</strong> {formatDate(selected.scheduledDate)}</span></div>
              {(selected.programName || selected.cohort) && (
                <div className="ops-modal-fact">
                  <Activity size={14} color="var(--muted)" />
                  <span><strong>Programme:</strong> {[selected.programName, selected.cohort].filter(Boolean).join(' · ')}</span>
                </div>
              )}
            </div>

            <div className="mentorship-focus-panel">
              <span>Focus area</span>
              <p>{selected.focus}</p>
            </div>

            <div className="tx-field form-field">
              <span className="tx-label">Status</span>
              <div className="tx-segments">
                {STATUS_OPTIONS.map((option) => (
                  <label key={option.value} className={`tx-segment ${selected.status === option.value ? 'selected' : ''}`}>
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

            <div className="tx-field form-field">
              <label className="tx-label" htmlFor="follow-up-notes">Notes</label>
              <textarea id="follow-up-notes" rows={3} value={notesDraft} onChange={(event) => setNotesDraft(event.target.value)} />
            </div>

            {dialogError && <p className="tx-field-error" role="alert">{dialogError}</p>}

            <div className="ops-modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setSelectedId(null)}>Close</button>
              <button type="button" className="btn btn-outline" onClick={removeFollowUp} disabled={deleteFollowUp.isPending}>
                <Trash2 size={14} />{deleteFollowUp.isPending ? 'Deleting…' : 'Delete follow-up'}
              </button>
              <button type="button" className="btn btn-primary" onClick={() => save(selected.status)} disabled={updateFollowUp.isPending}>
                {updateFollowUp.isPending ? 'Saving…' : 'Save notes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showCreateForm && (
        <div role="dialog" aria-modal="true" aria-labelledby="mentorship-create-title" className="ops-modal-overlay mentorship-modal-overlay" onClick={() => setShowCreateForm(false)}>
          <div className="ops-modal mentorship-dialog mentorship-create-dialog" onClick={(event) => event.stopPropagation()}>
            <div className="ops-modal-head">
              <div>
                <span className="ops-modal-eyebrow">STUDENT SUPPORT</span>
                <h3 id="mentorship-create-title">Add a follow-up</h3>
                <p className="mentorship-dialog-intro">Set a clear next step and keep the student’s progress moving.</p>
              </div>
              <button type="button" onClick={() => setShowCreateForm(false)} className="ops-modal-close" aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <form className="tx-form mentorship-create-form" onSubmit={submitNewFollowUp}>
              <div className="tx-field form-field mentorship-field--full">
                <label className="tx-label" htmlFor="new-followup-title">Title</label>
                <input id="new-followup-title" value={newFollowUp.title} onChange={setNewField('title')} />
              </div>
              <div className="tx-field form-field">
                <label className="tx-label" htmlFor="new-followup-mentee">Mentee (student)</label>
                <input id="new-followup-mentee" value={newFollowUp.mentee} onChange={setNewField('mentee')} />
              </div>
              <div className="tx-field form-field">
                <label className="tx-label" htmlFor="new-followup-mentor">Mentor</label>
                <input id="new-followup-mentor" value={newFollowUp.mentor} onChange={setNewField('mentor')} />
              </div>
              <div className="tx-field form-field">
                <label className="tx-label" htmlFor="new-followup-date">Follow-up date</label>
                <input id="new-followup-date" type="date" value={newFollowUp.scheduledDate} onChange={setNewField('scheduledDate')} />
              </div>
              <div className="tx-field form-field mentorship-field--full">
                <label className="tx-label" htmlFor="new-followup-focus">Focus</label>
                <input id="new-followup-focus" value={newFollowUp.focus} onChange={setNewField('focus')} />
              </div>
              <div className="tx-field form-field">
                <label className="tx-label" htmlFor="new-followup-priority">Priority</label>
                <select id="new-followup-priority" value={newFollowUp.priority} onChange={setNewField('priority')}>
                  {Object.entries(PRIORITY_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              <div className="tx-field form-field mentorship-field--full">
                <label className="tx-label" htmlFor="new-followup-notes">Notes (capacity building, startup motivation…)</label>
                <textarea id="new-followup-notes" rows={3} value={newFollowUp.notes} onChange={setNewField('notes')} />
              </div>
              {createError && <p className="tx-field-error" role="alert">{createError}</p>}
              <div className="ops-modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => setShowCreateForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={createFollowUp.isPending}>
                  {createFollowUp.isPending ? 'Saving…' : 'Add follow-up'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
