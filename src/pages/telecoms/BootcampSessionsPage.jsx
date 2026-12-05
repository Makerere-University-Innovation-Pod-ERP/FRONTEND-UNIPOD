import { useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  GraduationCap,
  LoaderCircle,
  MapPin,
  Plus,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { formatUgx, todayIso } from '@/lib/telecoms';
import { formatDate } from '@/lib/presentation';
import {
  useCreateBootcampSession,
  useEnrollBootcamp,
  useSaveBootcampAttendance,
  useTelecomsBootcamps,
} from '@/hooks/useTelecoms';
import { useTrainingDepartments } from '@/hooks/useTraining';
import { useRules } from '@/hooks/useRules';
import { allMustAcceptAccepted, computeAcceptedRulesVersion, RulesAcceptance } from '@/components/RulesAcceptance';
import { ErrorBanner, Loading, PageHeading, PaymentStatus } from './shared';
import { useUnauthorizedRedirect } from './helpers';

const EMPTY_SESSION_FORM = {
  topic: '',
  instructor: 'Eng. Kaddu',
  date: '',
  start: '09:00',
  end: '16:00',
  capacity: 25,
  fee: 60000,
};

const EMPTY_ENROLL_FORM = {
  name: '',
  email: '',
  studentNumber: '',
};

export function BootcampSessionsPage({ token, onUnauthorized }) {
  const bootcampsQuery = useTelecomsBootcamps(token);
  const createSession = useCreateBootcampSession(token);
  const enrollParticipant = useEnrollBootcamp(token);
  const saveAttendance = useSaveBootcampAttendance(token);

  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [sessionForm, setSessionForm] = useState(EMPTY_SESSION_FORM);
  const [showCreateSession, setShowCreateSession] = useState(false);
  const [enrollForm, setEnrollForm] = useState(EMPTY_ENROLL_FORM);
  const [showEnroll, setShowEnroll] = useState(false);
  const [attendanceState, setAttendanceState] = useState({});
  const [notice, setNotice] = useState('');
  const [acceptedRuleIds, setAcceptedRuleIds] = useState([]);
  const rulesQuery = useRules(token);
  const departmentsQuery = useTrainingDepartments(token);

  useUnauthorizedRedirect(
    onUnauthorized,
    bootcampsQuery.error,
    createSession.error,
    enrollParticipant.error,
    saveAttendance.error,
  );

  const sessions = bootcampsQuery.data ?? [];
  const activeSessionId = selectedSessionId || sessions[0]?.id;
  const currentSession = sessions.find((s) => s.id === activeSessionId);
  const telecomsDepartmentId = (departmentsQuery.data ?? []).find((department) => /telecom/i.test(department.name))?.id ?? null;
  const applicableRules = (rulesQuery.data ?? []).filter((rule) => (
    rule.published
    && (rule.scope === 'GENERAL' || (rule.scope === 'SECTOR' && rule.scopeId === telecomsDepartmentId))
  ));
  const requiredRules = applicableRules.filter((rule) => rule.mustAccept);
  const rulesAccepted = requiredRules.length === 0 || allMustAcceptAccepted(requiredRules, acceptedRuleIds);

  // Initialize attendance map when session changes
  const currentAttendance = currentSession?.attendance ?? [];
  const currentEnrolled = currentSession?.enrolled ?? [];

  const handleAttendanceToggle = (participantId, status) => {
    setAttendanceState((prev) => ({
      ...prev,
      [participantId]: status,
    }));
  };

  const getParticipantAttendance = (participantId) => {
    if (attendanceState[participantId]) return attendanceState[participantId];
    const record = currentAttendance.find((a) => a.participantId === participantId);
    return record?.status || 'ABSENT';
  };

  const onSaveAttendance = async () => {
    if (!currentSession) return;
    const finalAttendance = currentEnrolled.map((p) => ({
      participantId: p.id,
      status: getParticipantAttendance(p.id),
    }));
    try {
      await saveAttendance.mutateAsync({
        sessionId: currentSession.id,
        attendance: finalAttendance,
      });
      setNotice('Attendance roster saved.');
    } catch {
      // Error handled below
    }
  };

  const onSubmitCreateSession = async (e) => {
    e.preventDefault();
    try {
      const created = await createSession.mutateAsync(sessionForm);
      setNotice(`Bootcamp "${created.topic}" published.`);
      setShowCreateSession(false);
      setSessionForm(EMPTY_SESSION_FORM);
      setSelectedSessionId(created.id);
    } catch {
      // Error handled
    }
  };

  const onSubmitEnroll = async (e) => {
    e.preventDefault();
    if (!currentSession) return;
    if (rulesQuery.isError) {
      setNotice('Could not load the department rules. Try again before registering.');
      return;
    }
    if (!rulesAccepted) {
      setNotice('Accept the required department rules before registering.');
      return;
    }
    try {
      const acceptedRulesVersion = await computeAcceptedRulesVersion(requiredRules);
      await enrollParticipant.mutateAsync({
        sessionId: currentSession.id,
        participant: enrollForm,
        acceptedRulesVersion,
      });
      setNotice(`Participant ${enrollForm.name} registered.`);
      setShowEnroll(false);
      setEnrollForm(EMPTY_ENROLL_FORM);
      setAcceptedRuleIds([]);
    } catch {
      // Error handled
    }
  };

  return (
    <DialogPrimitive.Root
      open={showCreateSession}
      onOpenChange={(open) => {
        if (!open && createSession.isPending) return;
        setShowCreateSession(open);
      }}
    >
      <div className="live-page page-enter telecoms-bootcamps-page">
        <PageHeading
          eyebrow="TELECOMS · WORKFLOW 6.4"
          title="Telecoms Bootcamps & Training"
          intro="Technical skilling sessions in IoT prototyping, wireless transmission, antenna tuning and soldering."
        >
          <DialogPrimitive.Trigger asChild>
            <button type="button" className="btn btn-primary">
              <Plus size={15} />Create New Session
            </button>
          </DialogPrimitive.Trigger>
        </PageHeading>

        <ErrorBanner
          error={
            bootcampsQuery.error ||
            enrollParticipant.error ||
            saveAttendance.error
          }
          fallback="Could not complete bootcamp action."
        />

        {notice && <p className="tx-success">{notice}</p>}

      {bootcampsQuery.isLoading ? (
        <Loading label="Loading bootcamp sessions…" variant="split" />
      ) : (
        <div className="queue-grid telecoms-bootcamps-page__workspace">
          {/* Left Column: Sessions List */}
          <nav className="queue-list" aria-label="Available Bootcamps">
            {sessions.map((sess) => {
              const enrolledCount = sess.enrolled.length;
              const isFull = enrolledCount >= sess.capacity;
              const percentFilled = Math.min(100, Math.round((enrolledCount / sess.capacity) * 100));
              return (
                <button
                  key={sess.id}
                  type="button"
                  className={`queue-row ${sess.id === activeSessionId ? 'active' : ''}`}
                  onClick={() => { setSelectedSessionId(sess.id); setNotice(''); setShowEnroll(false); setAcceptedRuleIds([]); }}
                >
                  <div className="queue-row-header">
                    <span className="queue-code-badge">{sess.id}</span>
                    <span className={`seat-badge ${isFull ? 'full' : 'open'}`}>
                      {isFull ? 'Full' : `${sess.capacity - enrolledCount} seats left`}
                    </span>
                  </div>

                  <b className="queue-row-title">{sess.topic}</b>

                  <div className="bootcamp-row-schedule">
                    <span className="schedule-pill">
                      <Calendar size={12} /> {formatDate(sess.date)}
                    </span>
                    <span className="schedule-pill">
                      <Clock size={12} /> {sess.start}–{sess.end}
                    </span>
                  </div>

                  <div className="bootcamp-row-meta">
                    <span><User size={12} /> {sess.instructor}</span>
                    <span className="bootcamp-fee-pill">{formatUgx(sess.fee)}</span>
                  </div>

                  <div className="seat-meter">
                    <div className="seat-meter-bar">
                      <div
                        className={`seat-meter-fill ${isFull ? 'full' : percentFilled > 75 ? 'warn' : 'good'}`}
                        style={{ width: `${percentFilled}%` }}
                      />
                    </div>
                    <div className="seat-meter-label">
                      <span><b>{enrolledCount}</b> of {sess.capacity} seats booked</span>
                      <span>{percentFilled}%</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>

          {/* Right Column: Active Session Participants & Attendance */}
          {currentSession ? (
            <section className="live-panel telecoms-bootcamps-page__session-panel">
              <div className="live-panel-heading">
                <div>
                  <p className="eyebrow">{currentSession.id}</p>
                  <h2 className="tx-panel-title">{currentSession.topic}</h2>
                </div>
                <div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={currentSession.enrolled.length >= currentSession.capacity}
                    onClick={() => { setShowEnroll((prev) => !prev); setAcceptedRuleIds([]); setNotice(''); }}
                  >
                    <UserPlus size={14} />Register Participant
                  </button>
                </div>
              </div>

              {/* Session Overview Stats & Date Clarity */}
              <div className="bootcamp-overview-grid telecoms-bootcamps-page__stats">
                <div className="bootcamp-stat-card">
                  <span className="stat-label">Training Date & Schedule</span>
                  <span className="stat-value" style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--green)' }}>
                    <Calendar size={16} /> {formatDate(currentSession.date)}
                  </span>
                  <span className="stat-sub">{currentSession.start} – {currentSession.end} ({currentSession.instructor})</span>
                </div>

                <div className="bootcamp-stat-card">
                  <span className="stat-label">Capacity & Booking</span>
                  <span className="stat-value" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Users size={16} color="#0b3426" /> {currentSession.enrolled.length} / {currentSession.capacity}
                  </span>
                  <span className="stat-sub">
                    {currentSession.capacity - currentSession.enrolled.length > 0
                      ? `${currentSession.capacity - currentSession.enrolled.length} seats available`
                      : 'Fully booked'}
                  </span>
                </div>

                <div className="bootcamp-stat-card">
                  <span className="stat-label">Registration Fee</span>
                  <span className="stat-value" style={{ color: 'var(--green)' }}>{formatUgx(currentSession.fee)}</span>
                  <span className="stat-sub">Per participant · Certificate included</span>
                </div>

                <div className="bootcamp-stat-card">
                  <span className="stat-label">Lab Venue</span>
                  <span className="stat-value" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <MapPin size={16} color="#0b3426" /> UniPod TL8
                  </span>
                  <span className="stat-sub">Telecoms & Embedded Systems Lab</span>
                </div>
              </div>

              {showEnroll && (
                <div className="telecoms-bootcamps-page__enroll-panel" style={{ background: 'var(--surface-raised)', border: '1.5px solid color-mix(in srgb, var(--green) 25%, var(--border))', padding: 18, borderRadius: 16, marginBottom: 18 }}>
                  <h4 style={{ margin: '0 0 6px', fontSize: 14, fontWeight: 700, color: 'var(--green)' }}>
                    Register Participant: {currentSession.topic}
                  </h4>
                  <p style={{ margin: '0 0 14px', fontSize: 12.5, color: 'var(--ink-soft)' }}>
                    Scheduled training on <b>{formatDate(currentSession.date)}</b> from <b>{currentSession.start} to {currentSession.end}</b>.
                  </p>
                  <form className="tx-form" onSubmit={onSubmitEnroll}>
                    <div className="form-field">
                      <label htmlFor="en-name">Full Name *</label>
                      <input
                        id="en-name"
                        required
                        type="text"
                        value={enrollForm.name}
                        onChange={(e) => setEnrollForm({ ...enrollForm, name: e.target.value })}
                      />
                    </div>
                    <div className="tx-quote-row">
                      <div className="form-field">
                        <label htmlFor="en-email">Email Address *</label>
                        <input
                          id="en-email"
                          required
                          type="email"
                          value={enrollForm.email}
                          onChange={(e) => setEnrollForm({ ...enrollForm, email: e.target.value })}
                        />
                      </div>
                      <div className="form-field">
                        <label htmlFor="en-num">Student Number (if Makerere)</label>
                        <input
                          id="en-num"
                          type="text"
                          placeholder="e.g. S24/1048"
                          value={enrollForm.studentNumber}
                          onChange={(e) => setEnrollForm({ ...enrollForm, studentNumber: e.target.value })}
                        />
                      </div>
                    </div>
                    {(rulesQuery.isLoading || rulesQuery.isError || applicableRules.length > 0) && (
                      <div className="form-field">
                        <span className="tx-label">Department rules</span>
                        {rulesQuery.isLoading && <p className="field-note">Loading rules…</p>}
                        {rulesQuery.isError && <p className="tx-field-error" role="alert">Could not load the department rules. Try again before registering.</p>}
                        {rulesQuery.isSuccess && <RulesAcceptance rules={applicableRules} value={acceptedRuleIds} onChange={setAcceptedRuleIds} />}
                      </div>
                    )}
                    <div className="tx-actions">
                      <button type="submit" className="btn btn-primary btn-sm" disabled={enrollParticipant.isPending || rulesQuery.isLoading || rulesQuery.isError || !rulesAccepted}>
                        Confirm Enrollment
                      </button>
                      <button type="button" className="btn btn-sm" onClick={() => { setShowEnroll(false); setAcceptedRuleIds([]); }}>Cancel</button>
                    </div>
                  </form>
                </div>
              )}

              <h3 className="tx-subhead">
                Enrolled Participants & Attendance Sheet (MM9 / TL8)
              </h3>
              {currentEnrolled.length === 0 ? (
                <p className="live-empty">No participants registered yet for this bootcamp session.</p>
              ) : (
                <>
                  <div className="live-table-wrap telecoms-bootcamps-page__attendance-table" style={{ marginBottom: 16 }}>
                    <table className="live-table">
                      <thead>
                        <tr>
                          <th>Participant</th>
                          <th>Email / Student No</th>
                          <th>Payment Status</th>
                          <th>Attendance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {currentEnrolled.map((p) => {
                          const status = getParticipantAttendance(p.id);
                          return (
                            <tr key={p.id}>
                              <td><b>{p.name}</b></td>
                              <td>
                                {p.email}
                                {p.studentNumber && <small className="tx-muted"> · {p.studentNumber}</small>}
                              </td>
                              <td><PaymentStatus status={p.paymentStatus} /></td>
                              <td>
                                <div className="tx-actions">
                                  <button
                                    type="button"
                                    className={`btn btn-sm ${status === 'PRESENT' ? 'btn-primary' : 'btn-outline'}`}
                                    onClick={() => handleAttendanceToggle(p.id, 'PRESENT')}
                                  >
                                    <Check size={12} />Present
                                  </button>
                                  <button
                                    type="button"
                                    className={`btn btn-sm ${status === 'ABSENT' ? 'btn-danger' : 'btn-outline'}`}
                                    onClick={() => handleAttendanceToggle(p.id, 'ABSENT')}
                                  >
                                    <X size={12} />Absent
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={saveAttendance.isPending}
                    onClick={onSaveAttendance}
                  >
                    {saveAttendance.isPending ? <LoaderCircle className="spin" size={14} /> : <CheckCircle2 size={14} />}
                    Save Attendance Roster
                  </button>
                </>
              )}
            </section>
          ) : (
            <section className="live-panel"><p className="live-empty">Select a session.</p></section>
          )}
        </div>
      )}
      </div>

      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="telecoms-bootcamp-create-dialog__overlay" />
        <DialogPrimitive.Content
          className="telecoms-bootcamp-create-dialog"
          aria-modal="true"
        >
          <header className="telecoms-bootcamp-create-dialog__header">
            <span className="telecoms-bootcamp-create-dialog__icon" aria-hidden="true">
              <GraduationCap size={20} />
            </span>
            <div className="telecoms-bootcamp-create-dialog__heading">
              <p className="telecoms-bootcamp-create-dialog__eyebrow">TELECOMS · TRAINING SETUP</p>
              <DialogPrimitive.Title className="telecoms-bootcamp-create-dialog__title">
                Create a training session
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="telecoms-bootcamp-create-dialog__description">
                Set the session topic, schedule and capacity before publishing it to the Telecoms training list.
              </DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close
              type="button"
              className="telecoms-bootcamp-create-dialog__close"
              aria-label="Close create session window"
              disabled={createSession.isPending}
            >
              <X size={18} />
            </DialogPrimitive.Close>
          </header>

          <div className="telecoms-bootcamp-create-dialog__body">
            <ErrorBanner error={createSession.error} fallback="Could not publish bootcamp session." />
            <form className="telecoms-bootcamp-create-dialog__form" onSubmit={onSubmitCreateSession}>
              <div className="telecoms-bootcamp-create-dialog__section-heading">
                <div>
                  <h3>Session details</h3>
                  <p>Fields marked with * are required.</p>
                </div>
                <span>MM7 / TL8</span>
              </div>

              <div className="form-field telecoms-bootcamp-create-dialog__topic">
                <label htmlFor="bc-topic">Session topic *</label>
                <input
                  id="bc-topic"
                  type="text"
                  required
                  placeholder="e.g. 5G IoT Embedded Systems Hands-On Bootcamp"
                  value={sessionForm.topic}
                  onChange={(e) => setSessionForm({ ...sessionForm, topic: e.target.value })}
                />
              </div>

              <div className="telecoms-bootcamp-create-dialog__grid">
                <div className="form-field">
                  <label htmlFor="bc-inst">Instructor *</label>
                  <input
                    id="bc-inst"
                    type="text"
                    required
                    value={sessionForm.instructor}
                    onChange={(e) => setSessionForm({ ...sessionForm, instructor: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="bc-date">Date *</label>
                  <input
                    id="bc-date"
                    type="date"
                    required
                    min={todayIso()}
                    value={sessionForm.date}
                    onChange={(e) => setSessionForm({ ...sessionForm, date: e.target.value })}
                  />
                </div>
              </div>

              <div className="telecoms-bootcamp-create-dialog__schedule-grid">
                <div className="form-field">
                  <label htmlFor="bc-start">Start time *</label>
                  <input
                    id="bc-start"
                    type="time"
                    required
                    value={sessionForm.start}
                    onChange={(e) => setSessionForm({ ...sessionForm, start: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="bc-end">End time *</label>
                  <input
                    id="bc-end"
                    type="time"
                    required
                    value={sessionForm.end}
                    onChange={(e) => setSessionForm({ ...sessionForm, end: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="bc-cap">Capacity (seats) *</label>
                  <input
                    id="bc-cap"
                    type="number"
                    min="5"
                    max="50"
                    required
                    value={sessionForm.capacity}
                    onChange={(e) => setSessionForm({ ...sessionForm, capacity: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="telecoms-bootcamp-create-dialog__bottom-grid">
                <div className="form-field">
                  <label htmlFor="bc-fee">Registration fee (UGX)</label>
                  <input
                    id="bc-fee"
                    type="number"
                    min="0"
                    step="5000"
                    value={sessionForm.fee}
                    onChange={(e) => setSessionForm({ ...sessionForm, fee: Number(e.target.value) })}
                  />
                </div>
                <div className="telecoms-bootcamp-create-dialog__venue">
                  <MapPin size={16} aria-hidden="true" />
                  <span>
                    <b>Training venue</b>
                    <small>Telecoms & Embedded Systems Lab · TL8</small>
                  </span>
                </div>
              </div>

              <footer className="telecoms-bootcamp-create-dialog__footer">
                <span>Review the schedule before publishing.</span>
                <div className="telecoms-bootcamp-create-dialog__actions">
                  <DialogPrimitive.Close asChild>
                    <button type="button" className="btn btn-outline" disabled={createSession.isPending}>
                      Cancel
                    </button>
                  </DialogPrimitive.Close>
                  <button className="btn btn-primary" type="submit" disabled={createSession.isPending}>
                    {createSession.isPending
                      ? <LoaderCircle className="spin" size={15} />
                      : <Check size={15} />}
                    Publish session
                  </button>
                </div>
              </footer>
            </form>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
