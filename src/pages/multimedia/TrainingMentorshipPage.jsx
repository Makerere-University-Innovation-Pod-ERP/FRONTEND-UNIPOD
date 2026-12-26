import { useEffect, useState } from 'react';
import { Activity, Award, BookOpen, Calendar, CalendarDays, CheckCircle2, ChevronRight, Clock3, GraduationCap, MapPin, Pencil, Plus, ShieldCheck, Sparkles, Trash2, User, Users, Wallet, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useRules } from '@/hooks/useRules';
import { allMustAcceptAccepted, computeAcceptedRulesVersion, RulesAcceptance } from '@/components/RulesAcceptance';
import { AmountInput } from '@/components/AmountInput';
import { FormAlert } from '@/components/FormAlert';
import { SubmissionDatePicker } from '@/components/SubmissionDatePicker';
import { useFacilities } from '@/hooks/useBookings';
import {
  useCreateSession,
  useCreateInstructorAvailability,
  useDeleteInstructorAvailability,
  useDeleteSession,
  useMarkAttendance,
  useMarkPassed,
  useRegisterParticipant,
  useTrainingDepartments,
  useTrainingInstructorAvailability,
  useTrainingOverview,
  useUpdateInstructorAvailability,
  useUpdateSession,
} from '@/hooks/useTraining';
import { SubmitterPicker } from '@/components/SubmitterPicker';
import { submitterLabel } from '@/services/submitters';
import { ErrorBanner, Loading } from './shared';
import { checkAvailability, dayName, formatDay, similarNames } from '@/lib/availability';
import { trainingApi } from '@/services/training';
import { TrainingAssistant } from './TrainingAssistant';
import { checkSession, formatWhen, instructorHours } from '@/lib/session';
import './TrainingMentorshipPage.css';
import './TrainingMentorshipRefresh.css';
import { PageGuide, PageGuideTrigger, usePageGuide } from '@/components/PageGuide';

const GUIDE_KEY = 'training-guide-dismissed';
const GUIDE_STEPS = [
  {
    target: '#training-hero-actions',
    title: 'Plan training',
    description: 'Create a session here. Managers can set the schedule, fees, modules and capacity.',
  },
  {
    target: '.training-kpi-grid',
    title: 'Track capacity',
    description: 'See upcoming sessions and how many seats are filled at a glance.',
  },
  {
    target: '.training-sessions-panel',
    title: 'Open a session',
    description: 'Select a session to see its details, sign participants up, record attendance and mark passes.',
  },
];

const NEW_SESSION_DEFAULTS = {
  title: '', facilitator: '', date: '', endsAt: '', venue: '', capacity: '', departmentId: '',
  facilityId: '', fee: '', studentFee: '', publicFee: '', track: 'OTHER', modules: '', certificateTitle: '', safetyCourse: false,
};
const NEW_PARTICIPANT_DEFAULTS = { name: '', regNumber: '', department: '', contactEmail: '', participantType: 'STUDENT' };
const AVAILABILITY_DEFAULTS = {
  facilitator: '',
  dayOfWeek: 'MONDAY',
  startsAt: '09:00',
  endsAt: '17:00',
  // en-CA prints YYYY-MM-DD in the user's own time zone
  effectiveFrom: new Date().toLocaleDateString('en-CA'),
  effectiveTo: '',
};
const DAYS_OF_WEEK = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
const TRAINING_MANAGER_ROLES = ['ROLE_ADMINISTRATOR', 'ROLE_DEPARTMENT_COORDINATOR', 'ROLE_MULTIMEDIA_OFFICER'];
const TRACK_OPTIONS = [
  ['PHOTOGRAPHY', 'Photography'],
  ['VIDEOGRAPHY', 'Videography'],
  ['CAMERA_OPERATIONS', 'Camera operations'],
  ['PODCAST_PRODUCTION', 'Podcast production'],
  ['CONTENT_CREATION', 'Content creation'],
  ['MARKETING_BRANDING', 'Marketing & branding'],
  ['MUSIC_PRODUCTION', 'Music production'],
  ['SOUND_MIXING', 'Sound mixing'],
  ['BUSINESS_MENTORSHIP', 'Business mentorship'],
  ['OTHER', 'Other'],
];

const ATTENDANCE_OPTIONS = [
  { value: 'UNMARKED', label: 'Unmarked' },
  { value: 'PRESENT', label: 'Present' },
  { value: 'ABSENT', label: 'Absent' },
  { value: 'EXCUSED', label: 'Excused' },
];
const REGISTRATION_LABEL = { PENDING_PAYMENT: 'Pending payment', CONFIRMED: 'Confirmed', CANCELLED: 'Cancelled' };

function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).replace(',', ' ·');
}

/** Date stub and time range for the session window; a same-day session shows its date once. */
function sessionWhen(startValue, endValue) {
  const start = new Date(startValue);
  if (!startValue || Number.isNaN(start.getTime())) return null;
  const clock = (date) => date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const end = endValue ? new Date(endValue) : null;
  const sameDay = end && end.toDateString() === start.toDateString();
  const minutes = end ? Math.round((end - start) / 60000) : 0;
  return {
    month: start.toLocaleDateString('en-GB', { month: 'short' }),
    day: start.getDate(),
    weekday: start.toLocaleDateString('en-GB', { weekday: 'long' }),
    range: !end ? clock(start) : sameDay ? `${clock(start)} – ${clock(end)}` : `${clock(start)} – ${formatDateTime(endValue)}`,
    length: sameDay && minutes > 0 ? [Math.floor(minutes / 60) && `${Math.floor(minutes / 60)} h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ') : '',
  };
}

function toLocalDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function errorMessage(reason, fallback) {
  return reason instanceof Error ? reason.message : fallback;
}

function formatSessionFee(session, safety) {
  if (safety) return session.fee > 0 ? `UGX ${session.fee.toLocaleString()}` : 'Free';
  return `Student ${session.studentFee > 0 ? `UGX ${session.studentFee.toLocaleString()}` : 'free'} · Public ${session.publicFee > 0 ? `UGX ${session.publicFee.toLocaleString()}` : 'free'}`;
}

export function TrainingMentorshipPage({ token, roles = [], variant = 'training', bookingReturn = null }) {
  const safety = variant === 'safety';
  const canManage = roles.some((role) => TRAINING_MANAGER_ROLES.includes(role));
  const overviewQuery = useTrainingOverview(token);
  const departmentsQuery = useTrainingDepartments(token);
  const facilitiesQuery = useFacilities(token);
  const rulesQuery = useRules(token);
  const createSessionMutation = useCreateSession(token);
  const registerMutation = useRegisterParticipant(token);
  const markAttendanceMutation = useMarkAttendance(token);
  const markPassedMutation = useMarkPassed(token);
  const instructorAvailabilityQuery = useTrainingInstructorAvailability(token, canManage && !safety);
  const createInstructorAvailabilityMutation = useCreateInstructorAvailability(token);
  const updateInstructorAvailabilityMutation = useUpdateInstructorAvailability(token);
  const deleteInstructorAvailabilityMutation = useDeleteInstructorAvailability(token);
  const updateSessionMutation = useUpdateSession(token);
  const deleteSessionMutation = useDeleteSession(token);

  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [editSession, setEditSession] = useState(null);
  const [editSessionError, setEditSessionError] = useState('');
  const [sessionActionError, setSessionActionError] = useState('');
  const [editingAvailabilityId, setEditingAvailabilityId] = useState(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showAvailabilityModal, setShowAvailabilityModal] = useState(false);
  const [newSession, setNewSession] = useState(NEW_SESSION_DEFAULTS);
  const [createError, setCreateError] = useState('');
  const [newParticipant, setNewParticipant] = useState(NEW_PARTICIPANT_DEFAULTS);
  const [participantAccount, setParticipantAccount] = useState(null);
  const [rosterError, setRosterError] = useState('');
  const [acceptedRuleIds, setAcceptedRuleIds] = useState([]);
  const [availabilityForm, setAvailabilityForm] = useState(AVAILABILITY_DEFAULTS);
  const [availabilityError, setAvailabilityError] = useState('');
  const [endDateCleared, setEndDateCleared] = useState(false);

  useEffect(() => {
    if (!showCreateForm && !showAvailabilityModal && !editSession) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setShowCreateForm(false);
        setShowAvailabilityModal(false);
        setEditSession(null);
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [showCreateForm, showAvailabilityModal, editSession]);

  const canBookMachine = roles.includes('ROLE_CNC_DOMAIN_OWNER') || roles.includes('ROLE_ADMINISTRATOR');
  const overview = overviewQuery.data;
  const departments = departmentsQuery.data ?? [];
  const facilities = facilitiesQuery.data ?? [];
  const multimediaFacilities = facilities.filter((facility) => facility.department?.toLowerCase() === 'multimedia'
    && facility.status !== 'MAINTENANCE');
  const selectableDepartments = roles.includes('ROLE_MULTIMEDIA_OFFICER')
    ? departments.filter((department) => /multimedia|media/i.test(department.name))
    : departments;
  const cncDepartmentId = departments.find((department) => /cnc|carpentry/i.test(department.name))?.id ?? '';
  const sessions = (overview?.sessions ?? []).filter((session) => !safety || session.safetyCourse);
  const multimediaDepartment = departments.find((department) => /multimedia|media/i.test(department.name));
  const isMultimediaSession = newSession.departmentId === multimediaDepartment?.id;
  const instructorAvailability = instructorAvailabilityQuery.data ?? [];
  const availableFacilitators = [...new Set(instructorAvailability.map((window) => window.facilitator))];
  const availabilityCheck = checkAvailability(availabilityForm, instructorAvailability, editingAvailabilityId);
  const nameSuggestions = similarNames(availabilityForm.facilitator, availableFacilitators);
  const availabilitySaving = createInstructorAvailabilityMutation.isPending || updateInstructorAvailabilityMutation.isPending;
  const needsFacility = roles.includes('ROLE_MULTIMEDIA_OFFICER');
  const sessionFacility = multimediaFacilities.find((facility) => facility.id === newSession.facilityId);
  const sessionCheck = checkSession(newSession, {
    // the server only applies instructor hours to Multimedia sessions
    windows: isMultimediaSession && instructorAvailabilityQuery.data ? instructorAvailability : null,
    sessions: overview?.sessions ?? [],
    facility: sessionFacility,
    needsFacility,
  });
  const passedCount = sessions.reduce((total, session) => total + session.participants.filter((p) => p.passed).length, 0);
  const seatsFilled = sessions.reduce((total, session) => total + session.enrolledCount, 0);
  const totalSeats = sessions.reduce((total, session) => total + session.capacity, 0);
  const upcomingCount = sessions.filter((session) => session.status === 'UPCOMING' || session.status === 'IN_PROGRESS').length;
  const selectedSession = sessions.find((session) => session.id === selectedSessionId) ?? null;
  const applicableRules = (rulesQuery.data ?? []).filter((rule) => (
    rule.published
    && (rule.scope === 'GENERAL' || (rule.scope === 'SECTOR' && rule.scopeId === selectedSession?.departmentId))
  ));
  const requiredRules = applicableRules.filter((rule) => rule.mustAccept);
  const registrationRulesAccepted = rulesQuery.isSuccess
    && allMustAcceptAccepted(requiredRules, acceptedRuleIds);

  function setSessionField(field) {
    return (event) => {
      const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
      setNewSession((prev) => ({ ...prev, [field]: value }));
    };
  }

  function openSession(session) {
    setSelectedSessionId(session.id);
    setNewParticipant(NEW_PARTICIPANT_DEFAULTS);
    setParticipantAccount(null);
    setRosterError('');
    setAcceptedRuleIds([]);
  }

  async function submitNewSession(event) {
    event.preventDefault();
    setCreateError('');
    if (!sessionCheck.valid) return;
    const capacity = Number(newSession.capacity);
    try {
      await createSessionMutation.mutateAsync({
        title: newSession.title.trim(),
        facilitator: newSession.facilitator.trim(),
        date: new Date(newSession.date).toISOString(),
        ...(newSession.endsAt ? { endsAt: new Date(newSession.endsAt).toISOString() } : {}),
        venue: newSession.venue.trim(),
        capacity,
        departmentId: newSession.departmentId,
        ...(roles.includes('ROLE_MULTIMEDIA_OFFICER') ? { facilityId: newSession.facilityId } : {}),
        fee: Number(newSession.fee) || 0,
        studentFee: Number(newSession.studentFee) || 0,
        publicFee: Number(newSession.publicFee) || 0,
        track: newSession.track,
        modules: newSession.modules.trim(),
        ...(newSession.certificateTitle.trim() ? { certificateTitle: newSession.certificateTitle.trim() } : {}),
        safetyCourse: newSession.safetyCourse,
        publish: true,
      });
      setNewSession(NEW_SESSION_DEFAULTS);
      setShowCreateForm(false);
    } catch (reason) {
      setCreateError({ title: 'The session could not be created', items: [errorMessage(reason, 'Something went wrong. Please try again.')] });
    }
  }

  function openEditSession(session) {
    setSessionActionError('');
    setEditSessionError('');
    setEditSession({
      title: session.title,
      facilitator: session.facilitator,
      date: toLocalDateTime(session.date),
      endsAt: toLocalDateTime(session.endsAt),
      venue: session.venue,
      capacity: String(session.capacity),
      description: session.description ?? '',
      fee: String(session.fee ?? 0),
      studentFee: String(session.studentFee ?? 0),
      publicFee: String(session.publicFee ?? 0),
      track: session.track ?? 'OTHER',
      modules: session.modules ?? '',
      certificateTitle: session.certificateTitle ?? '',
      safetyCourse: session.safetyCourse,
    });
  }

  function setEditSessionField(field) {
    return (event) => {
      const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
      setEditSession((prev) => ({ ...prev, [field]: value }));
    };
  }

  async function submitEditSession(event) {
    event.preventDefault();
    if (!selectedSession || !editSession) return;
    setEditSessionError('');
    const capacity = Number(editSession.capacity);
    if (!editSession.title.trim() || !editSession.facilitator.trim() || !editSession.date || !editSession.venue.trim()) {
      setEditSessionError('Title, facilitator, date and venue are required.');
      return;
    }
    if (!Number.isInteger(capacity) || capacity < 1) {
      setEditSessionError('Capacity must be at least 1 seat.');
      return;
    }
    if (editSession.endsAt && new Date(editSession.endsAt) <= new Date(editSession.date)) {
      setEditSessionError('The end time must be after the start time.');
      return;
    }
    try {
      await updateSessionMutation.mutateAsync({
        id: selectedSession.id,
        body: {
          title: editSession.title.trim(),
          facilitator: editSession.facilitator.trim(),
          date: new Date(editSession.date).toISOString(),
          endsAt: editSession.endsAt ? new Date(editSession.endsAt).toISOString() : null,
          capacity,
          venue: editSession.venue.trim(),
          description: editSession.description.trim() || null,
          fee: Number(editSession.fee) || 0,
          studentFee: Number(editSession.studentFee) || 0,
          publicFee: Number(editSession.publicFee) || 0,
          safetyCourse: editSession.safetyCourse,
          track: editSession.track,
          modules: editSession.modules.trim(),
          certificateTitle: editSession.certificateTitle.trim() || null,
          publish: true,
        },
      });
      setEditSession(null);
    } catch (reason) {
      setEditSessionError(errorMessage(reason, 'Could not update the session.'));
    }
  }

  async function removeSession() {
    if (!selectedSession) return;
    if (!window.confirm(`Delete session "${selectedSession.title}"? This cannot be undone.`)) return;
    setSessionActionError('');
    try {
      await deleteSessionMutation.mutateAsync(selectedSession.id);
      setSelectedSessionId(null);
    } catch (reason) {
      setSessionActionError(errorMessage(reason, 'Could not delete the session.'));
    }
  }

  async function runRosterAction(action) {
    setRosterError('');
    try {
      await action();
    } catch (reason) {
      setRosterError(errorMessage(reason, 'The action could not be saved.'));
    }
  }

  function editAvailability(window) {
    setAvailabilityError('');
    setEditingAvailabilityId(window.id);
    setAvailabilityForm({
      facilitator: window.facilitator,
      dayOfWeek: window.dayOfWeek,
      startsAt: window.startsAt,
      endsAt: window.endsAt,
      effectiveFrom: window.effectiveFrom,
      effectiveTo: window.effectiveTo ?? '',
    });
  }

  function cancelAvailabilityEdit() {
    setEditingAvailabilityId(null);
    setAvailabilityForm((current) => ({ ...AVAILABILITY_DEFAULTS, effectiveFrom: current.effectiveFrom }));
  }

  /** Saves one window (create, or update when `id` is given). Used by the form and by Navi. */
  async function persistAvailability(body, id) {
    setAvailabilityError('');
    setEndDateCleared(false);
    try {
      if (id) {
        await updateInstructorAvailabilityMutation.mutateAsync({ id, body });
        setEditingAvailabilityId(null);
      } else {
        await createInstructorAvailabilityMutation.mutateAsync(body);
      }
      setAvailabilityForm((current) => ({ ...AVAILABILITY_DEFAULTS, effectiveFrom: current.effectiveFrom }));
      return { ok: true };
    } catch (reason) {
      const error = errorMessage(reason, 'Could not save instructor availability.');
      setAvailabilityError(error);
      return { ok: false, error };
    }
  }

  async function submitAvailability(event) {
    event.preventDefault();
    if (!availabilityCheck.valid) return;
    await persistAvailability({ ...availabilityForm, effectiveTo: availabilityForm.effectiveTo || null }, editingAvailabilityId);
  }

  async function removeAvailability(id) {
    setAvailabilityError('');
    try {
      await deleteInstructorAvailabilityMutation.mutateAsync(id);
      if (editingAvailabilityId === id) {
        setEditingAvailabilityId(null);
        setAvailabilityForm((current) => ({ ...AVAILABILITY_DEFAULTS, effectiveFrom: current.effectiveFrom }));
      }
      return { ok: true };
    } catch (reason) {
      const error = errorMessage(reason, 'Could not remove instructor availability.');
      setAvailabilityError(error);
      return { ok: false, error };
    }
  }

  // What Navi (the assistant) can do to the availability dialog.
  const freshAvailabilityForm = () => ({ ...AVAILABILITY_DEFAULTS, effectiveFrom: new Date().toLocaleDateString('en-CA') });
  const assistantApi = {
    openForm(editId) {
      setAvailabilityError('');
      setEndDateCleared(false);
      const saved = editId ? instructorAvailability.find((window) => window.id === editId) : null;
      if (saved) {
        editAvailability(saved);
      } else {
        setEditingAvailabilityId(null);
        setAvailabilityForm(freshAvailabilityForm());
      }
      setShowAvailabilityModal(true);
    },
    fill: (patch) => setAvailabilityForm((current) => ({ ...current, ...patch })),
    save: persistAvailability,
    remove: removeAvailability,
    report: (entries) => trainingApi.reportNaviFeedback(entries, token),
    close() {
      setShowAvailabilityModal(false);
      setEditingAvailabilityId(null);
      setAvailabilityForm(freshAvailabilityForm());
    },
  };

  async function submitParticipant(event) {
    event.preventDefault();
    if (!participantAccount) {
      setRosterError('Pick the submitter account to sign up.');
      return;
    }
    if (!newParticipant.name.trim() || !newParticipant.regNumber.trim() || !newParticipant.department.trim()) {
      setRosterError('Name, registration number and department are required to sign someone up.');
      return;
    }
    const fee = newParticipant.participantType === 'STUDENT' ? selectedSession.studentFee : selectedSession.publicFee;
    if (fee > 0 && !newParticipant.contactEmail.trim()) {
      setRosterError('An email address is required so the participant can receive the payment invoice.');
      return;
    }
    if (rulesQuery.isError) {
      setRosterError('Published department rules could not be loaded. Try again before registering.');
      return;
    }
    if (!registrationRulesAccepted) {
      setRosterError('Confirm that the participant has accepted all required published rules.');
      return;
    }
    await runRosterAction(async () => {
      const acceptedRulesVersion = await computeAcceptedRulesVersion(requiredRules);
      await registerMutation.mutateAsync({
        sessionId: selectedSession.id,
        participant: {
          name: newParticipant.name.trim(),
          regNumber: newParticipant.regNumber.trim(),
          department: newParticipant.department.trim(),
          ...(newParticipant.contactEmail.trim() ? { contactEmail: newParticipant.contactEmail.trim() } : {}),
          participantType: newParticipant.participantType,
          submitterId: participantAccount.id,
          ...(acceptedRulesVersion ? { acceptedRulesVersion } : {}),
        },
      });
      setNewParticipant(NEW_PARTICIPANT_DEFAULTS);
      setParticipantAccount(null);
      setAcceptedRuleIds([]);
    });
  }

  const activeParticipants = (selectedSession?.participants ?? []).filter((p) => p.status !== 'CANCELLED');
  const sessionFull = selectedSession ? activeParticipants.length >= selectedSession.capacity : false;
  const when = selectedSession ? sessionWhen(selectedSession.date, selectedSession.endsAt) : null;

  const guide = usePageGuide({ storageKey: safety ? 'safety-course-guide-dismissed' : GUIDE_KEY, steps: GUIDE_STEPS, ready: !overviewQuery.isPending });

  return (
    <div className={`live-page page-enter training-page${safety ? ' cnc-safety-page training-page--safety' : ''}`}>
      <PageGuide guide={guide} steps={GUIDE_STEPS} label='Training' titleId='training-guide' />
      {safety && bookingReturn && (
        <div className="cnc-safety-booking-return" role="status">
          <p>
            This machine booking needs a recorded CNC safety pass. Contact your department coordinator or an administrator to arrange a safety session or verify a pass you already earned. Your booking details are saved.
          </p>
          <Link
            className="btn btn-outline"
            to="/cnc/machines/book"
            state={{ bookingDraft: bookingReturn, returnedFromSafetyCourse: true }}
          >
            Return to machine booking
          </Link>
        </div>
      )}
      <div className={`live-page-heading${safety ? ' cnc-safety-hero' : ''}`}>
        <div>
          <p className="eyebrow">{safety ? 'CNC & CARPENTRY · SAFETY STANDARD' : 'OPERATIONS'}</p>
          <h1>{safety ? 'Safety Course' : 'Training & Mentorship'}</h1>
          <p>{safety
            ? 'View CNC safety sessions and pass status. Authorized staff manage registration and record verified passes.'
            : 'Published sessions, registration capacity and mentorship follow-ups.'}</p>
          {safety && (
            <div className="cnc-safety-hero__assurance">
              <ShieldCheck size={16} aria-hidden="true" />
              A verified pass unlocks eligible machine bookings.
            </div>
          )}
        </div>
        <div className={`heading-actions${safety ? ' cnc-safety-hero__actions' : ''}`} id="training-hero-actions">
          <PageGuideTrigger guide={guide} variant="plain" />
          {safety && canBookMachine && (
            <Link to="/cnc/machines/book" className="btn cnc-safety-hero__book">
              Book a machine <ChevronRight size={15} aria-hidden="true" />
            </Link>
          )}
          {canManage && (
            <button type="button" className="btn btn-primary" onClick={() => {
              setNewSession(safety ? { ...NEW_SESSION_DEFAULTS, safetyCourse: true, departmentId: cncDepartmentId } : NEW_SESSION_DEFAULTS);
              setCreateError('');
              setShowCreateForm(true);
            }}>
              <Plus size={15} />New session
            </button>
          )}
        </div>
        {safety && (
          <div className="cnc-safety-hero__seal" aria-hidden="true">
            <div className="cnc-safety-hero__seal-icon"><ShieldCheck size={32} /></div>
            <span>ACCESS CLEARANCE</span>
            <strong>CN5</strong>
            <small>Safety pass required</small>
          </div>
        )}
      </div>

      <ErrorBanner error={overviewQuery.error} fallback="Could not load training sessions." />
      <section
        className={`live-metrics tx-metrics training-kpi-grid${safety ? ' cnc-safety-metrics' : ''}`}
        aria-label={safety ? 'Safety course metrics' : 'Training KPI metrics'}
      >
        <article className="live-metric training-metric-card training-metric-card--sessions">
          <div className="training-metric-card__top">
            <p>UPCOMING SESSIONS</p>
            <span className="training-metric-card__icon"><GraduationCap size={19} aria-hidden="true" /></span>
          </div>
          <strong>{upcomingCount}</strong>
          <small>{safety ? 'Published safety training' : 'Published and in-progress training'}</small>
        </article>
        <article className="live-metric training-metric-card training-metric-card--seats">
          <div className="training-metric-card__top">
            <p>SEATS FILLED</p>
            <span className="training-metric-card__icon"><User size={18} aria-hidden="true" /></span>
          </div>
          <strong>{seatsFilled}/{totalSeats}</strong>
          <small>{safety ? 'Enrolled across all sessions' : 'Enrolled participants / total capacity'}</small>
          {!safety && (
            <span className="training-metric-meter" aria-hidden="true">
              <i style={{ '--fill': `${totalSeats ? Math.min(100, Math.round((seatsFilled / totalSeats) * 100)) : 0}%` }} />
            </span>
          )}
        </article>
        {safety
          ? (
            <article className="live-metric training-metric-card training-metric-card--passed">
              <div className="training-metric-card__top">
                <p>PASSED</p>
                <span className="training-metric-card__icon"><Activity size={18} aria-hidden="true" /></span>
              </div>
              <strong>{passedCount}</strong>
              <small>Verified course completions</small>
            </article>
          )
          : (
            <article className="live-metric training-metric-card training-metric-card--mentorship">
              <div className="training-metric-card__top">
                <p>MENTORSHIP FOLLOW-UPS</p>
                <span className="training-metric-card__icon"><Activity size={18} aria-hidden="true" /></span>
              </div>
              <strong>{overview?.mentorshipFollowUps ?? 0}</strong>
              <small>Tracked student follow-up records</small>
            </article>
          )}
      </section>
      {canManage && !safety && (
        <section className="training-availability-spotlight" aria-labelledby="availability-launch-title">
          <div className="training-availability-art" aria-hidden="true">
            <span><CalendarDays size={68} /></span>
            <i />
          </div>
          <div className="training-availability-copy">
            <span className="training-availability-kicker">MULTIMEDIA · SCHEDULING</span>
            <h2 id="availability-launch-title">Instructor availability</h2>
            <p>Set recurring teaching hours and keep every training session within your instructors’ schedules.</p>
            <div className="training-availability-points">
              <span><Clock3 size={14} />Weekly time windows</span>
              <span><Calendar size={14} />Effective date ranges</span>
            </div>
            {instructorAvailabilityQuery.data && (
              <ul className="training-week" aria-label="Instructors available on each day">
                {DAYS_OF_WEEK.map((day) => {
                  const count = new Set(instructorAvailability.filter((window) => window.dayOfWeek === day).map((window) => window.facilitator)).size;
                  return (
                    <li key={day} className={count ? 'is-covered' : undefined} title={`${dayName(day)}: ${count} ${count === 1 ? 'instructor' : 'instructors'}`}>
                      <span>{dayName(day).slice(0, 3)}</span>
                      <b>{count || '–'}</b>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <button
            type="button"
            className="training-availability-launch"
            onClick={() => {
              setAvailabilityError('');
              setShowAvailabilityModal(true);
            }}
          >
            Manage availability <ChevronRight size={17} aria-hidden="true" />
          </button>
        </section>
      )}
      {showAvailabilityModal && canManage && !safety && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="training-availability-title"
          className="training-create-overlay"
          onClick={() => setShowAvailabilityModal(false)}
        >
          <div className="training-create-modal training-availability-modal" onClick={(event) => event.stopPropagation()}>
            <div className="training-create-header">
              <div className="training-create-heading">
                <span className="training-create-icon"><CalendarDays size={20} aria-hidden="true" /></span>
                <div>
                  <span className="training-create-eyebrow">MULTIMEDIA · SCHEDULING</span>
                  <h2 id="training-availability-title">Instructor availability</h2>
                  <p>Add weekly hours so training sessions can be scheduled when instructors are available.</p>
                </div>
              </div>
              <button type="button" onClick={() => setShowAvailabilityModal(false)} className="training-create-close" aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="training-create-body training-availability-body">
              <section className="training-form-section" aria-labelledby="availability-form-heading">
                <div className="training-form-section__heading">
                  <span><Clock3 size={16} aria-hidden="true" /></span>
                  <div>
                    <h3 id="availability-form-heading">{editingAvailabilityId ? 'Edit weekly time window' : 'Add a weekly time window'}</h3>
                    <p>Choose an instructor, day and date range for their recurring availability.</p>
                  </div>
                </div>
                <form className="training-availability-form" onSubmit={submitAvailability}>
                  <div className="training-form-grid">
                    <div className="training-form-field">
                      <label htmlFor="availability-facilitator" data-required="true">Instructor</label>
                      <input
                        id="availability-facilitator"
                        required
                        maxLength={200}
                        placeholder="Instructor name"
                        list="availability-names"
                        autoComplete="off"
                        aria-describedby="availability-name-hint"
                        value={availabilityForm.facilitator}
                        onChange={(event) => setAvailabilityForm((current) => ({ ...current, facilitator: event.target.value }))}
                      />
                      <datalist id="availability-names">
                        {availableFacilitators.map((name) => <option key={name} value={name} />)}
                      </datalist>
                      <p className="availability-hint" id="availability-name-hint">
                        {nameSuggestions.length > 0 ? (
                          <>Did you mean {nameSuggestions.map((name) => (
                            <button key={name} type="button" onClick={() => setAvailabilityForm((current) => ({ ...current, facilitator: name }))}>{name}</button>
                          ))}</>
                        ) : 'Pick a saved name if this person already has a schedule.'}
                      </p>
                    </div>
                    <div className="training-form-field">
                      <label htmlFor="availability-day">Day of week</label>
                      <select
                        id="availability-day"
                        value={availabilityForm.dayOfWeek}
                        onChange={(event) => setAvailabilityForm((current) => ({ ...current, dayOfWeek: event.target.value }))}
                      >
                        {DAYS_OF_WEEK.map((day) => <option key={day} value={day}>{dayName(day)}</option>)}
                      </select>
                      {availabilityCheck.firstDate && (
                        <p className="availability-hint">First session day: <b>{formatDay(availabilityCheck.firstDate)}</b></p>
                      )}
                    </div>
                    <div className="training-form-field">
                      <label htmlFor="availability-start" data-required="true">Available from</label>
                      <input
                        id="availability-start"
                        type="time"
                        required
                        value={availabilityForm.startsAt}
                        onChange={(event) => setAvailabilityForm((current) => ({ ...current, startsAt: event.target.value }))}
                      />
                    </div>
                    <div className="training-form-field">
                      <label htmlFor="availability-end" data-required="true">Available until</label>
                      <input
                        id="availability-end"
                        type="time"
                        required
                        value={availabilityForm.endsAt}
                        aria-invalid={Boolean(availabilityCheck.errors.endsAt) || undefined}
                        aria-describedby="availability-end-hint"
                        onChange={(event) => setAvailabilityForm((current) => ({ ...current, endsAt: event.target.value }))}
                      />
                      <p className={`availability-hint${availabilityCheck.errors.endsAt ? ' is-error' : ''}`} id="availability-end-hint" aria-live="polite">
                        {availabilityCheck.errors.endsAt ?? ''}
                      </p>
                    </div>
                    <div className="training-form-field">
                      <label htmlFor="availability-from-date" data-required="true">Effective from</label>
                      <SubmissionDatePicker
                        id="availability-from-date"
                        label="Effective from"
                        value={availabilityForm.effectiveFrom}
                        popoverClassName="training-effective-to-calendar"
                        onChange={(effectiveFrom) => {
                          const stale = Boolean(availabilityForm.effectiveTo) && availabilityForm.effectiveTo < effectiveFrom;
                          setEndDateCleared(stale);
                          setAvailabilityForm((current) => ({ ...current, effectiveFrom, effectiveTo: stale ? '' : current.effectiveTo }));
                        }}
                      />
                    </div>
                    <div className="training-form-field">
                      <label htmlFor="availability-to-date">Effective to <small>Optional</small></label>
                      <div className="training-effective-to-control">
                        <SubmissionDatePicker
                          id="availability-to-date"
                          label="Effective to (optional)"
                          value={availabilityForm.effectiveTo}
                          min={availabilityForm.effectiveFrom}
                          popoverClassName="training-effective-to-calendar"
                          onChange={(effectiveTo) => {
                            setEndDateCleared(false);
                            setAvailabilityForm((current) => ({ ...current, effectiveTo }));
                          }}
                        />
                        {availabilityForm.effectiveTo && (
                          <button
                            type="button"
                            className="training-effective-to-clear"
                            aria-label="Clear effective to date"
                            onClick={() => setAvailabilityForm((current) => ({ ...current, effectiveTo: '' }))}
                          >
                            <X size={14} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      <p className={`availability-hint${availabilityCheck.errors.effectiveTo ? ' is-error' : ''}`} aria-live="polite">
                        {availabilityCheck.errors.effectiveTo
                          ?? (endDateCleared ? 'End date cleared because it was before the new start date.' : 'Leave empty if there is no end date.')}
                      </p>
                    </div>
                  </div>
                  <div aria-live="polite">
                    {availabilityCheck.errors.overlap && <p className="availability-summary is-error">{availabilityCheck.errors.overlap}</p>}
                    {availabilityCheck.valid && (
                      <p className="availability-summary">
                        <b>{availabilityForm.facilitator.trim()}</b> is available every <b>{dayName(availabilityForm.dayOfWeek)}, {availabilityCheck.startsAt}–{availabilityCheck.endsAt}</b> ({availabilityCheck.hours} {availabilityCheck.hours === 1 ? 'hour' : 'hours'}), from <b>{formatDay(availabilityCheck.firstDate)}</b>{' '}
                        {availabilityForm.effectiveTo ? <>until <b>{formatDay(availabilityForm.effectiveTo)}</b>.</> : <>with <b>no end date</b>.</>}
                      </p>
                    )}
                  </div>
                  {availabilityError && <p className="tx-field-error training-create-error" role="alert">{availabilityError}</p>}
                  <div className="training-availability-submit">
                    <p>
                      {availabilityCheck.missing.length > 0
                        ? `Still needed: ${availabilityCheck.missing.join(', ')}.`
                        : availabilityCheck.valid
                          ? 'Availability windows are used to prevent sessions being booked outside an instructor’s schedule.'
                          : 'Fix the highlighted problem to continue.'}
                    </p>
                    {editingAvailabilityId && (
                      <button type="button" className="btn btn-outline" onClick={cancelAvailabilityEdit}>
                        Cancel edit
                      </button>
                    )}
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={availabilitySaving || !availabilityCheck.valid}
                    >
                      {createInstructorAvailabilityMutation.isPending || updateInstructorAvailabilityMutation.isPending
                        ? 'Saving…'
                        : editingAvailabilityId ? 'Save availability' : 'Add availability'}
                      {!createInstructorAvailabilityMutation.isPending && !updateInstructorAvailabilityMutation.isPending && <Plus size={15} aria-hidden="true" />}
                    </button>
                  </div>
                </form>
              </section>

              <section className="training-form-section training-availability-list" aria-labelledby="availability-list-heading">
                <div className="training-form-section__heading">
                  <span><Calendar size={16} aria-hidden="true" /></span>
                  <div>
                    <h3 id="availability-list-heading">Configured schedules</h3>
                    <p>Review and remove existing weekly availability windows.</p>
                  </div>
                  {!instructorAvailabilityQuery.isPending && !instructorAvailabilityQuery.error && (
                    <span className="training-availability-total">{instructorAvailability.length}</span>
                  )}
                </div>
                {instructorAvailabilityQuery.isPending ? (
                  <Loading label="Loading instructor schedules…" variant="table" />
                ) : instructorAvailabilityQuery.error ? (
                  <p className="tx-field-error" role="alert">Could not load availability: {instructorAvailabilityQuery.error.message}</p>
                ) : (
                  <div className="live-table-wrap">
                    <table className="live-table">
                      <thead><tr><th>INSTRUCTOR</th><th>RECURRING WINDOW</th><th>EFFECTIVE</th><th /></tr></thead>
                      <tbody>
                        {instructorAvailability.map((window) => (
                          <tr key={window.id}>
                            <td>{window.facilitator}</td>
                            <td>{window.dayOfWeek} · {window.startsAt}–{window.endsAt}</td>
                            <td>{window.effectiveFrom}–{window.effectiveTo || 'ongoing'}</td>
                            <td>
                              <button
                                type="button"
                                className="btn btn-outline"
                                onClick={() => editAvailability(window)}
                                disabled={deleteInstructorAvailabilityMutation.isPending}
                                aria-label={`Edit ${window.facilitator} ${window.dayOfWeek} availability`}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline"
                                onClick={() => removeAvailability(window.id)}
                                disabled={deleteInstructorAvailabilityMutation.isPending}
                                aria-label={`Remove ${window.facilitator} ${window.dayOfWeek} availability`}
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        ))}
                        {instructorAvailability.length === 0 && (
                          <tr><td colSpan={4} className="live-empty">No weekly availability yet. Add a window above to get started.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
            <div className="training-create-footer">
              <span><ShieldCheck size={14} aria-hidden="true" />Schedules help keep course planning conflict-free.</span>
              <div className="training-create-actions">
                <button type="button" className="btn btn-outline" onClick={() => setShowAvailabilityModal(false)}>Done</button>
              </div>
            </div>
          </div>
        </div>
      )}
      {safety && !canManage && !bookingReturn && (
        <div className="cnc-safety-booking-return" role="note">
          Safety-session registration and pass recording are handled by an administrator or department coordinator. Select a session to view its details.
        </div>
      )}

      <section className={`live-panel tx-table-panel training-sessions-panel${safety ? ' cnc-safety-sessions-panel' : ''}`} aria-labelledby={safety ? undefined : 'training-sessions-title'}>
        {safety && (
          <div className="cnc-safety-sessions-heading">
            <div>
              <p className="eyebrow">LEARN · PRACTISE · GET CLEARED</p>
              <h2>Available safety sessions</h2>
              <p>Select a session to view details and sign up.</p>
            </div>
            <span className="cnc-safety-session-count">{sessions.length} {sessions.length === 1 ? 'session' : 'sessions'}</span>
          </div>
        )}
        {!safety && (
          <div className="training-sessions-heading">
            <div>
              <p className="eyebrow">LEARN · GROW · BUILD</p>
              <h2 id="training-sessions-title">Training sessions</h2>
              <p>Explore upcoming learning opportunities and track registration.</p>
            </div>
            <span className="training-session-count">
              <GraduationCap size={15} aria-hidden="true" />
              {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'}
            </span>
          </div>
        )}
        {overviewQuery.isPending ? (
          <Loading label="Loading training sessions…" variant="table" />
        ) : safety ? (
          <div className="cnc-safety-session-list">
            {sessions.map((session) => (
              <button
                type="button"
                key={session.id}
                className="cnc-safety-session"
                data-testid={`session-row-${session.id}`}
                onClick={() => openSession(session)}
              >
                <span className="cnc-safety-session__icon"><GraduationCap size={20} aria-hidden="true" /></span>
                <span className="cnc-safety-session__main">
                  <span className="cnc-safety-session__tag">CN5 SAFETY SESSION</span>
                  <strong>{session.title}</strong>
                  <span className="cnc-safety-session__facilitator">{session.facilitator}</span>
                </span>
                <span className="cnc-safety-session__details">
                  <span className={`cnc-safety-session__fee${session.fee > 0 ? ' is-paid' : ''}`}>
                    {session.fee > 0 ? `UGX ${session.fee.toLocaleString()}` : 'FREE'}
                  </span>
                  <span><Calendar size={13} aria-hidden="true" />{formatDateTime(session.date)}</span>
                  <span><Users size={13} aria-hidden="true" />{session.enrolledCount}/{session.capacity} enrolled</span>
                </span>
                <ChevronRight className="cnc-safety-session__arrow" size={18} aria-hidden="true" />
              </button>
            ))}
            {sessions.length === 0 && !overviewQuery.error && (
              <div className="cnc-safety-empty">
                <span><ShieldCheck size={24} aria-hidden="true" /></span>
                <h3>No safety sessions published yet</h3>
                <p>Check back soon, or contact the CNC team if you need your existing pass verified.</p>
              </div>
            )}
          </div>
        ) : (
          <div className="live-table-wrap">
            <table className="live-table">
              <thead>
                <tr>
                  <th>SESSION</th>
                  <th>FACILITATOR</th>
                  <th>DATE</th>
                  <th>{safety ? 'FEE' : 'STUDENT / PUBLIC FEE'}</th>
                  <th>ENROLLED</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((session) => (
                  <tr key={session.id} data-testid={`session-row-${session.id}`} onClick={() => openSession(session)}>
                    <td><b className="tx-strong">{session.title}</b></td>
                    <td><span className="training-cell-person">{session.facilitator}</span></td>
                    <td className="tx-mono"><span className="training-cell-date">{formatDateTime(session.date)}</span></td>
                    <td><span className="training-cell-fee">{formatSessionFee(session, safety)}</span></td>
                    <td>
                      <span className="training-cell-enrolled">
                        <span>{session.enrolledCount}/{session.capacity}</span>
                        <i aria-hidden="true" style={{ '--fill': `${session.capacity ? Math.min(100, Math.round((session.enrolledCount / session.capacity) * 100)) : 0}%` }} />
                      </span>
                    </td>
                  </tr>
                ))}
                {sessions.length === 0 && !overviewQuery.error && (
                  <tr><td colSpan={5} className="live-empty">{safety ? 'No safety sessions published yet.' : 'No training sessions published yet.'}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedSession && (
        <div role="dialog" aria-modal="true" aria-labelledby="training-view-title" className="ops-modal-overlay training-view-overlay" onClick={() => setSelectedSessionId(null)}>
          <div className="ops-modal training-view-dialog" onClick={(event) => event.stopPropagation()}>
            <div className="ops-modal-head training-view-head">
              <span className="training-view-icon" aria-hidden="true">{selectedSession.safetyCourse ? <ShieldCheck size={22} /> : <GraduationCap size={22} />}</span>
              <div>
                <span className="ops-modal-eyebrow">{selectedSession.safetyCourse ? 'Safety course' : 'Training session'}</span>
                <h3 id="training-view-title">{selectedSession.title}</h3>
                <div className="training-view-chips">
                  {selectedSession.track && selectedSession.track !== 'OTHER' && <span className="training-view-chip">{TRACK_OPTIONS.find(([value]) => value === selectedSession.track)?.[1] ?? selectedSession.track}</span>}
                  <span className={`training-view-chip ${sessionFull ? 'is-full' : 'is-open'}`}>{sessionFull ? 'Session full' : `${selectedSession.capacity - activeParticipants.length} seats left`}</span>
                  <span className="training-view-chip">{selectedSession.studentFee > 0 || selectedSession.publicFee > 0 || selectedSession.fee > 0 ? 'Paid' : 'Free'}</span>
                </div>
              </div>
              <div className="training-view-seats" style={{ '--fill': `${Math.min(100, Math.round((selectedSession.enrolledCount / Math.max(1, selectedSession.capacity)) * 100))}%` }}>
                <strong>{selectedSession.enrolledCount}<small>/{selectedSession.capacity}</small></strong>
                <span>seats filled</span>
              </div>
              <button type="button" onClick={() => setSelectedSessionId(null)} className="ops-modal-close" aria-label="Close">
                <X size={16} />
              </button>
            </div>

            <div className="training-view-body">
              <div className="training-view-ticket">
                <div className="training-view-date" aria-hidden="true">
                  <span>{when?.month ?? 'Date'}</span>
                  <strong>{when?.day ?? '—'}</strong>
                  <small>{when?.weekday ?? 'To be set'}</small>
                </div>
                <dl className="training-view-details">
                  <div>
                    <dt><Calendar size={14} aria-hidden="true" />Date &amp; time</dt>
                    <dd>{when ? <>{when.day} {when.month} · {when.range}{when.length && <em>{when.length}</em>}</> : '—'}</dd>
                  </div>
                  <div><dt><MapPin size={14} aria-hidden="true" />Venue</dt><dd>{selectedSession.venue}</dd></div>
                  <div><dt><User size={14} aria-hidden="true" />Facilitator</dt><dd>{selectedSession.facilitator}</dd></div>
                </dl>
              </div>

              <dl className="training-view-fees">
                <div><dt><Wallet size={14} aria-hidden="true" />Student fee</dt><dd>{selectedSession.studentFee > 0 ? `UGX ${selectedSession.studentFee.toLocaleString()}` : 'Free'}</dd></div>
                <div><dt><Wallet size={14} aria-hidden="true" />Public fee</dt><dd>{selectedSession.publicFee > 0 ? `UGX ${selectedSession.publicFee.toLocaleString()}` : 'Free'}</dd></div>
              </dl>

              {selectedSession.description && <p className="training-view-desc">{selectedSession.description}</p>}
              {selectedSession.modules && (
                <section className="training-view-modules" aria-label="Course modules">
                  <h4><BookOpen size={14} aria-hidden="true" />Course modules</h4>
                  <ol>{selectedSession.modules.split(/\r?\n/).filter(Boolean).map((module) => <li key={module}>{module}</li>)}</ol>
                </section>
              )}
              {selectedSession.certificateTitle && <p className="training-view-cert"><Award size={16} aria-hidden="true" />Certificate awarded: <strong>{selectedSession.certificateTitle}</strong></p>}

            {canManage && (
              <div className="ops-modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => openEditSession(selectedSession)}>
                  <Pencil size={14} />Edit session
                </button>
                {selectedSession.participants.length === 0 && (
                  <button type="button" className="btn btn-outline" onClick={removeSession} disabled={deleteSessionMutation.isPending}>
                    <Trash2 size={14} />{deleteSessionMutation.isPending ? 'Deleting…' : 'Delete session'}
                  </button>
                )}
              </div>
            )}
            {sessionActionError && <p className="tx-field-error" role="alert">{sessionActionError}</p>}

            {rosterError && <p className="tx-field-error" role="alert">{rosterError}</p>}

            <div>
              <div className="ops-roster-head"><b>Participant Roster</b><span>{activeParticipants.length} signed up</span></div>
              {activeParticipants.length === 0 ? (
                <p className="live-empty training-view-empty"><Users size={20} aria-hidden="true" />Nobody has signed up yet.</p>
              ) : (
                <div className="ops-roster">
                  {activeParticipants.map((participant) => {
                    const confirmed = participant.status === 'CONFIRMED';
                    return (
                      <div key={participant.id} className="ops-roster-row" style={{ gap: 8, flexWrap: 'wrap' }} data-testid={`participant-${participant.id}`}>
                        <div style={{ flex: '1 1 160px', minWidth: 0 }}>
                          <strong>{participant.name}</strong>
                          <small>
                            {participant.regNumber} · {participant.department} · {participant.participantType}
                            {participant.fee > 0 ? ` · UGX ${participant.fee.toLocaleString()}` : ' · Free'}
                          </small>
                        </div>
                        <span className={`partner-status ${confirmed ? 'active' : 'renewal-due'}`} style={{ whiteSpace: 'nowrap' }}>
                          {REGISTRATION_LABEL[participant.status]}
                        </span>
                        {canManage && participant.status === 'PENDING_PAYMENT' && (
                          <span className="partner-status renewal-due" title="The seat is confirmed automatically after Finance verifies the uploaded proof.">
                            Awaiting Finance verification
                          </span>
                        )}
                        {canManage && participant.passed ? (
                          <span
                            className="partner-status active"
                            aria-label={`Attendance for ${participant.name}: Present, locked after pass`}
                            title="Attendance stays Present after a participant passes."
                          >
                            <CheckCircle2 size={13} aria-hidden="true" />Present · locked
                          </span>
                        ) : canManage ? (
                          <select
                            aria-label={`Attendance for ${participant.name}`}
                            value={participant.attendance}
                            disabled={!confirmed || markAttendanceMutation.isPending}
                            title={confirmed ? undefined : 'Attendance can only be recorded once payment is confirmed.'}
                            onChange={(event) => runRosterAction(() => markAttendanceMutation.mutateAsync({
                              sessionId: selectedSession.id, participantId: participant.id, attendance: event.target.value,
                            }))}
                          >
                            {ATTENDANCE_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value} disabled={option.value === 'UNMARKED'}>{option.label}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="partner-status">{ATTENDANCE_OPTIONS.find((option) => option.value === participant.attendance)?.label ?? 'Unmarked'}</span>
                        )}
                        {selectedSession.safetyCourse && (participant.passed ? (
                          <span className="partner-status active">Passed</span>
                        ) : canManage ? (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            disabled={!confirmed || participant.attendance !== 'PRESENT' || markPassedMutation.isPending}
                            title={participant.attendance === 'PRESENT' ? undefined : 'Mark the participant present first.'}
                            onClick={() => runRosterAction(() => markPassedMutation.mutateAsync({
                              sessionId: selectedSession.id, participantId: participant.id,
                            }))}
                          >
                            Mark passed
                          </button>
                        ) : (
                          <span className="partner-status renewal-due">Not passed</span>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {canManage ? <form className={`tx-form roster-form${safety ? ' cnc-safety-roster-form' : ''}`} onSubmit={submitParticipant} aria-label="Sign up a participant">
              <div className="ops-roster-head"><b>Sign up a participant</b><span>{sessionFull ? 'Session full' : `${selectedSession.capacity - activeParticipants.length} seats left`}</span></div>
              <section className="roster-block roster-block--wide" aria-label="Who is joining">
              <h4 className="roster-block__title"><b>1</b>Who is joining</h4>
              <div className="tx-field form-field">
                <label className="tx-label" htmlFor="participant-account">Submitter account</label>
                <SubmitterPicker
                  id="participant-account"
                  label="Submitter account"
                  token={token}
                  value={participantAccount}
                  onChange={(account) => {
                    setParticipantAccount(account);
                    setNewParticipant(account ? {
                      ...newParticipant,
                      name: submitterLabel(account),
                      regNumber: account.studentNumber ?? newParticipant.regNumber,
                      contactEmail: account.email,
                      participantType: account.accountKind ?? newParticipant.participantType,
                    } : NEW_PARTICIPANT_DEFAULTS);
                  }}
                />
              </div>
              <p className="roster-hint">Pick the person’s submitter account. Their details are filled in below and can be corrected.</p>
              </section>
              <section className="roster-block roster-block--grid" aria-label="Participant details">
              <h4 className="roster-block__title roster-block--wide"><b>2</b>Participant details</h4>
              <div className="tx-field form-field">
                <label className="tx-label" htmlFor="participant-name">Full name</label>
                <input id="participant-name" value={newParticipant.name} onChange={(event) => setNewParticipant((prev) => ({ ...prev, name: event.target.value }))} />
              </div>
              <div className="tx-field form-field">
                <label className="tx-label" htmlFor="participant-reg">Registration number</label>
                <input id="participant-reg" value={newParticipant.regNumber} onChange={(event) => setNewParticipant((prev) => ({ ...prev, regNumber: event.target.value }))} />
              </div>
              <div className="tx-field form-field">
                <label className="tx-label" htmlFor="participant-department">Department or course</label>
                <input id="participant-department" value={newParticipant.department} onChange={(event) => setNewParticipant((prev) => ({ ...prev, department: event.target.value }))} />
              </div>
              <div className="tx-field form-field">
                <label className="tx-label" htmlFor="participant-type">Participant type</label>
                <select id="participant-type" value={newParticipant.participantType} onChange={(event) => setNewParticipant((prev) => ({ ...prev, participantType: event.target.value }))}>
                  <option value="STUDENT">Student</option>
                  <option value="PUBLIC">Member of the public</option>
                  <option value="ORGANISATION">Organisation</option>
                </select>
              </div>
              <div className="tx-field form-field">
                <label className="tx-label" htmlFor="participant-email">
                  Email{(newParticipant.participantType === 'STUDENT' ? selectedSession.studentFee : selectedSession.publicFee) > 0 ? '*' : ' (optional)'}
                </label>
                <input id="participant-email" type="email" value={newParticipant.contactEmail} onChange={(event) => setNewParticipant((prev) => ({ ...prev, contactEmail: event.target.value }))} />
              </div>
              </section>
              <p className={`roster-fee${((newParticipant.participantType === 'STUDENT' ? selectedSession.studentFee : selectedSession.publicFee) > 0) ? ' is-paid' : ''}`}>
                {((newParticipant.participantType === 'STUDENT' ? selectedSession.studentFee : selectedSession.publicFee) > 0)
                  ? `UGX ${(newParticipant.participantType === 'STUDENT' ? selectedSession.studentFee : selectedSession.publicFee).toLocaleString()} invoice will be issued. Finance must verify bank-payment proof before the seat is confirmed.`
                  : 'This participant type is free; the seat is confirmed after sign-up.'}
              </p>
              <section className="roster-block roster-block--wide" aria-label="Published department rules">
              <h4 className="roster-block__title">
                <b>3</b>Published department rules
                {rulesQuery.isSuccess && applicableRules.some((rule) => rule.mustAccept) && (() => {
                  const required = applicableRules.filter((rule) => rule.mustAccept);
                  const accepted = required.filter((rule) => acceptedRuleIds.includes(rule.id)).length;
                  return (
                    <span className={`roster-rules-progress${accepted === required.length ? ' is-complete' : ''}`}>
                      {accepted} of {required.length} accepted
                    </span>
                  );
                })()}
              </h4>
              <div className="tx-field form-field roster-rules">
                {rulesQuery.isPending ? (
                  <Loading label="Loading rules…" />
                ) : rulesQuery.error ? (
                  <p className="tx-field-error" role="alert">Could not load current rules: {rulesQuery.error.message}</p>
                ) : (
                  <RulesAcceptance
                    rules={applicableRules}
                    value={acceptedRuleIds}
                    onChange={setAcceptedRuleIds}
                    acceptanceLabel="The participant has read and accepted this rule."
                  />
                )}
              </div>
              </section>
              <div className="ops-modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => setSelectedSessionId(null)}>Done</button>
                <button type="submit" className="btn btn-primary" disabled={sessionFull || registerMutation.isPending || rulesQuery.isLoading || rulesQuery.isError || !registrationRulesAccepted}>
                  {registerMutation.isPending ? 'Signing up…' : 'Sign up'}
                </button>
              </div>
            </form> : (
              <div className="ops-notice amber">
                <div className="ops-notice-head">Registration managed by staff</div>
                <p>Contact your department coordinator or an administrator to register for this session and have your pass recorded after completion.</p>
              </div>
            )}
            </div>
          </div>
        </div>
      )}

      {editSession && selectedSession && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="training-edit-title"
          className="training-create-overlay"
          onClick={() => setEditSession(null)}
        >
          <div className="training-create-modal" onClick={(event) => event.stopPropagation()}>
            <div className="training-create-header">
              <div className="training-create-heading">
                <span className="training-create-icon"><Pencil size={20} aria-hidden="true" /></span>
                <div>
                  <span className="training-create-eyebrow">TRAINING · SESSION</span>
                  <h2 id="training-edit-title">Edit training session</h2>
                  <p>Update the schedule, capacity and programme details.</p>
                </div>
              </div>
              <button type="button" onClick={() => setEditSession(null)} className="training-create-close" aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <form className="training-create-form" onSubmit={submitEditSession}>
              <div className="training-create-body">
                <div className="training-form-grid">
                  <div className="training-form-field training-form-field--wide">
                    <label htmlFor="edit-session-title" data-required="true">Title</label>
                    <input id="edit-session-title" required maxLength={200} value={editSession.title} onChange={setEditSessionField('title')} />
                  </div>
                  <div className="training-form-field">
                    <label htmlFor="edit-session-facilitator" data-required="true">Facilitator</label>
                    <input id="edit-session-facilitator" required maxLength={200} value={editSession.facilitator} onChange={setEditSessionField('facilitator')} />
                  </div>
                  <div className="training-form-field">
                    <label htmlFor="edit-session-capacity" data-required="true">Capacity</label>
                    <input
                      id="edit-session-capacity"
                      type="number"
                      min={Math.max(1, selectedSession.participants.length)}
                      required
                      value={editSession.capacity}
                      onChange={setEditSessionField('capacity')}
                    />
                  </div>
                  <div className="training-form-field">
                    <label htmlFor="edit-session-date" data-required="true">Date & time</label>
                    <input id="edit-session-date" type="datetime-local" required value={editSession.date} onChange={setEditSessionField('date')} />
                  </div>
                  <div className="training-form-field">
                    <label htmlFor="edit-session-ends">Ends <small>Optional</small></label>
                    <input id="edit-session-ends" type="datetime-local" min={editSession.date || undefined} value={editSession.endsAt} onChange={setEditSessionField('endsAt')} />
                  </div>
                  <div className="training-form-field training-form-field--wide">
                    <label htmlFor="edit-session-venue" data-required="true">Venue</label>
                    <input id="edit-session-venue" required maxLength={200} value={editSession.venue} onChange={setEditSessionField('venue')} />
                  </div>
                  <div className="training-form-field training-form-field--wide">
                    <label htmlFor="edit-session-description">Description <small>Optional</small></label>
                    <textarea id="edit-session-description" rows={2} maxLength={2000} value={editSession.description} onChange={setEditSessionField('description')} />
                  </div>
                  <div className="training-form-field">
                    <label htmlFor="edit-session-track">Training track</label>
                    <select id="edit-session-track" value={editSession.track} onChange={setEditSessionField('track')}>
                      {TRACK_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </div>
                  <div className="training-form-field">
                    <label htmlFor="edit-session-student-fee">Student fee <small>UGX · 0 = free</small></label>
                    <AmountInput
                      id="edit-session-student-fee"
                      value={editSession.studentFee}
                      onChange={setEditSessionField('studentFee')}
                      disabled={selectedSession.participants.length > 0}
                    />
                  </div>
                  <div className="training-form-field">
                    <label htmlFor="edit-session-public-fee">Public fee <small>UGX · 0 = free</small></label>
                    <AmountInput
                      id="edit-session-public-fee"
                      value={editSession.publicFee}
                      onChange={setEditSessionField('publicFee')}
                      disabled={selectedSession.participants.length > 0}
                    />
                  </div>
                  <div className="training-form-field">
                    <label htmlFor="edit-session-fee">Standard fee <small>UGX · 0 = free</small></label>
                    <AmountInput
                      id="edit-session-fee"
                      value={editSession.fee}
                      onChange={setEditSessionField('fee')}
                      disabled={selectedSession.participants.length > 0}
                    />
                  </div>
                  <div className="training-form-field training-form-field--wide">
                    <label htmlFor="edit-session-modules">Course modules <small>One per line</small></label>
                    <textarea id="edit-session-modules" rows={3} maxLength={2000} value={editSession.modules} onChange={setEditSessionField('modules')} />
                  </div>
                  <div className="training-form-field training-form-field--wide">
                    <label htmlFor="edit-session-certificate">Certificate title <small>Optional</small></label>
                    <input id="edit-session-certificate" maxLength={200} value={editSession.certificateTitle} onChange={setEditSessionField('certificateTitle')} />
                  </div>
                </div>
                <label className="training-safety-toggle">
                  <input
                    type="checkbox"
                    checked={editSession.safetyCourse}
                    onChange={setEditSessionField('safetyCourse')}
                    disabled={selectedSession.participants.length > 0}
                  />
                  <span className="training-safety-toggle__icon"><ShieldCheck size={16} aria-hidden="true" /></span>
                  <span><strong>Safety course</strong><small>Record a verified safety pass for each attendee.</small></span>
                </label>
                {selectedSession.participants.length > 0 && (
                  <p className="live-note">Fees, safety status and capacity below the current roster cannot be changed once participants have registered.</p>
                )}
                {editSessionError && <p className="tx-field-error training-create-error" role="alert">{editSessionError}</p>}
              </div>
              <div className="training-create-footer">
                <span><Clock3 size={14} aria-hidden="true" />Changes are visible to participants immediately.</span>
                <div className="training-create-actions">
                  <button type="button" className="btn btn-outline" onClick={() => setEditSession(null)}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={updateSessionMutation.isPending}>
                    {updateSessionMutation.isPending ? 'Saving…' : 'Save session'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCreateForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="training-create-title"
          className="training-create-overlay"
          onClick={() => setShowCreateForm(false)}
        >
          <div className="training-create-modal" onClick={(event) => event.stopPropagation()}>
            <div className="training-create-header">
              <div className="training-create-heading">
                <span className="training-create-icon"><Sparkles size={20} aria-hidden="true" /></span>
                <div>
                  <span className="training-create-eyebrow">{safety ? 'CNC & CARPENTRY · SAFETY STANDARD' : 'MULTIMEDIA · LEARNING & DEVELOPMENT'}</span>
                  <h2 id="training-create-title">{safety ? 'Create a safety session' : 'Create a training session'}</h2>
                  <p>Set up the details, schedule and enrolment options for your next session.</p>
                </div>
              </div>
              <button type="button" onClick={() => setShowCreateForm(false)} className="training-create-close" aria-label="Close">
                <X size={16} />
              </button>
            </div>

            <form className={`training-create-form${safety ? ' cnc-safety-create-form' : ''}`} onSubmit={submitNewSession}>
              <div className="training-create-body">
                <section className="training-form-section" aria-labelledby="training-basics-heading">
                  <div className="training-form-section__heading">
                    <span><BookOpen size={16} aria-hidden="true" /></span>
                    <div><h3 id="training-basics-heading">Session details</h3><p>Give your session a clear name and choose its department.</p></div>
                  </div>
                  <div className="training-form-grid">
                    <div className="training-form-field training-form-field--wide">
                      <label htmlFor="new-session-title" data-required="true">Title</label>
                      <input id="new-session-title" autoFocus maxLength={255} placeholder="e.g. Podcast Production Essentials" value={newSession.title} onChange={setSessionField('title')} />
                    </div>
                    {!safety && (
                      <div className="training-form-field">
                        <label htmlFor="new-session-track">Training track</label>
                        <select id="new-session-track" value={newSession.track} onChange={setSessionField('track')}>
                          {TRACK_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                      </div>
                    )}
                    <div className="training-form-field">
                      <label htmlFor="new-session-department" data-required="true">Department</label>
                      <select id="new-session-department" value={newSession.departmentId} onChange={setSessionField('departmentId')} disabled={departmentsQuery.isPending}>
                        <option value="">{departmentsQuery.isPending ? 'Loading departments…' : 'Choose a department'}</option>
                        {selectableDepartments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
                      </select>
                      {departmentsQuery.error && <small className="tx-field-error">Could not load departments: {departmentsQuery.error.message}</small>}
                    </div>
                  </div>
                </section>

                <section className="training-form-section" aria-labelledby="training-schedule-heading">
                  <div className="training-form-section__heading">
                    <span><CalendarDays size={16} aria-hidden="true" /></span>
                    <div><h3 id="training-schedule-heading">Schedule & location</h3><p>Choose when and where the session will take place.</p></div>
                  </div>
                  <div className="training-form-grid">
                    <div className="training-form-field">
                      <label htmlFor="new-session-facilitator" data-required="true">Facilitator</label>
                      {isMultimediaSession ? (
                        <select id="new-session-facilitator" aria-invalid={Boolean(sessionCheck.errors.facilitator) || undefined} value={newSession.facilitator} onChange={setSessionField('facilitator')}>
                          <option value="">Choose an available instructor</option>
                          {availableFacilitators.map((name) => <option key={name} value={name}>{name}</option>)}
                        </select>
                      ) : (
                        <input id="new-session-facilitator" aria-invalid={Boolean(sessionCheck.errors.facilitator) || undefined} maxLength={200} placeholder="Instructor name" value={newSession.facilitator} onChange={setSessionField('facilitator')} />
                      )}
                      {isMultimediaSession && !instructorAvailabilityQuery.isPending && availableFacilitators.length === 0 && (
                        <small className="tx-field-error">Configure recurring availability before creating a Multimedia session.</small>
                      )}
                      <p className={`availability-hint${sessionCheck.errors.facilitator ? ' is-error' : ''}`} aria-live="polite">
                        {sessionCheck.errors.facilitator ?? (isMultimediaSession && newSession.facilitator
                          ? `Available: ${instructorHours(instructorAvailability, newSession.facilitator)}`
                          : '')}
                      </p>
                    </div>
                    <div className="training-form-field">
                      <label htmlFor="new-session-capacity" data-required="true">Capacity</label>
                      <input id="new-session-capacity" aria-invalid={Boolean(sessionCheck.errors.capacity) || undefined} type="number" min="1" placeholder="e.g. 20" value={newSession.capacity} onChange={setSessionField('capacity')} />
                      <p className={`availability-hint${sessionCheck.errors.capacity ? ' is-error' : ''}`} aria-live="polite">
                        {sessionCheck.errors.capacity ?? (sessionFacility ? `${sessionFacility.name} holds up to ${sessionFacility.capacity}.` : '')}
                      </p>
                    </div>
                    <div className="training-form-field">
                      <label htmlFor="new-session-date" data-required="true">Date & time</label>
                      <input id="new-session-date" type="datetime-local" value={newSession.date} onChange={setSessionField('date')} />
                      <p className="availability-hint" aria-live="polite">
                        {sessionCheck.inPast ? <b className="availability-warning">This time has already passed. Check the date.</b> : ''}
                      </p>
                    </div>
                    <div className="training-form-field">
                      <label htmlFor="new-session-ends">Ends <small>Optional</small></label>
                      <input id="new-session-ends" aria-invalid={Boolean(sessionCheck.errors.endsAt) || undefined} type="datetime-local" value={newSession.endsAt} min={newSession.date || undefined} onChange={setSessionField('endsAt')} />
                      <p className={`availability-hint${sessionCheck.errors.endsAt ? ' is-error' : ''}`} aria-live="polite">
                        {sessionCheck.errors.endsAt ?? 'Leave empty for a 2-hour session.'}
                      </p>
                    </div>
                    {roles.includes('ROLE_MULTIMEDIA_OFFICER') ? (
                      <div className="training-form-field training-form-field--wide">
                        <label htmlFor="new-session-facility" data-required="true">Multimedia facility</label>
                        <select
                          id="new-session-facility"
                          value={newSession.facilityId}
                          disabled={facilitiesQuery.isPending || multimediaFacilities.length === 0}
                          onChange={(event) => {
                            const facility = multimediaFacilities.find((item) => item.id === event.target.value);
                            setNewSession((prev) => ({
                              ...prev,
                              facilityId: event.target.value,
                              venue: facility?.name ?? '',
                            }));
                          }}
                        >
                          <option value="">
                            {facilitiesQuery.isPending ? 'Loading facilities…' : 'Choose a Multimedia facility'}
                          </option>
                          {multimediaFacilities.map((facility) => (
                            <option key={facility.id} value={facility.id}>{facility.name}</option>
                          ))}
                        </select>
                        {sessionCheck.errors.facility && <p className="availability-hint is-error" role="status">{sessionCheck.errors.facility}</p>}
                        {facilitiesQuery.error && <small className="tx-field-error">Could not load facilities: {facilitiesQuery.error.message}</small>}
                        {!facilitiesQuery.isPending && !facilitiesQuery.error && multimediaFacilities.length === 0 && (
                          <small className="tx-field-error">No available Multimedia facilities are configured yet.</small>
                        )}
                      </div>
                    ) : (
                      <div className="training-form-field training-form-field--wide">
                        <label htmlFor="new-session-venue" data-required="true">Venue</label>
                        <input id="new-session-venue" maxLength={255} placeholder="Room, studio or online location" value={newSession.venue} onChange={setSessionField('venue')} />
                      </div>
                    )}
                  </div>
                </section>

                {!safety && (
                  <section className="training-form-section" aria-labelledby="training-program-heading">
                    <div className="training-form-section__heading">
                      <span><Users size={16} aria-hidden="true" /></span>
                      <div><h3 id="training-program-heading">Programme & fees</h3><p>Outline the learning plan and set participant fees.</p></div>
                    </div>
                    <div className="training-form-grid">
                      <div className="training-form-field training-form-field--wide">
                        <label htmlFor="new-session-modules">Course modules <small>Optional · one per line</small></label>
                        <textarea id="new-session-modules" maxLength={2000} rows={3} value={newSession.modules} onChange={setSessionField('modules')} placeholder={'Camera basics\nLighting and composition\nEditing and delivery'} />
                      </div>
                      <div className="training-form-field training-form-field--wide">
                        <label htmlFor="new-session-certificate">Certificate title <small>Optional</small></label>
                        <input id="new-session-certificate" maxLength={200} placeholder="e.g. Certificate in Podcast Production" value={newSession.certificateTitle} onChange={setSessionField('certificateTitle')} />
                      </div>
                      <div className="training-form-field">
                        <label htmlFor="new-session-student-fee">Student fee <small>UGX · 0 = free</small></label>
                        <AmountInput id="new-session-student-fee" placeholder="0" value={newSession.studentFee} onChange={setSessionField('studentFee')} />
                      </div>
                      <div className="training-form-field">
                        <label htmlFor="new-session-public-fee">Public fee <small>UGX · 0 = free</small></label>
                        <AmountInput id="new-session-public-fee" placeholder="0" value={newSession.publicFee} onChange={setSessionField('publicFee')} />
                      </div>
                      <div className="training-form-field training-form-field--wide">
                        <label htmlFor="new-session-fee">Standard fee for other departments <small>UGX · 0 = free</small></label>
                        <AmountInput id="new-session-fee" placeholder="0" value={newSession.fee} onChange={setSessionField('fee')} />
                      </div>
                    </div>
                    <div className="training-form-note">
                      <Wallet size={15} aria-hidden="true" />
                      <span>Paid registrations generate an invoice. Seats remain pending until Finance verifies payment.</span>
                    </div>
                  </section>
                )}

                {safety && (
                  <>
                    <section className="training-form-section" aria-labelledby="training-safety-fee-heading">
                      <div className="training-form-section__heading">
                        <span><Wallet size={16} aria-hidden="true" /></span>
                        <div><h3 id="training-safety-fee-heading">Course fee</h3><p>Set the standard course fee, or leave it free.</p></div>
                      </div>
                      <div className="training-form-grid">
                        <div className="training-form-field">
                          <label htmlFor="new-session-fee">Standard fee <small>UGX · 0 = free</small></label>
                          <AmountInput id="new-session-fee" placeholder="0" value={newSession.fee} onChange={setSessionField('fee')} />
                        </div>
                      </div>
                    </section>
                    <section className="training-safety-note">
                      <ShieldCheck size={18} aria-hidden="true" />
                      <span>Participants who attend and pass this course receive a verified safety clearance.</span>
                    </section>
                  </>
                )}
                <label className="training-safety-toggle">
                  <input type="checkbox" checked={newSession.safetyCourse} onChange={setSessionField('safetyCourse')} />
                  <span className="training-safety-toggle__icon"><ShieldCheck size={16} aria-hidden="true" /></span>
                  <span><strong>Safety course</strong><small>Record a verified safety pass for each attendee who completes the course.</small></span>
                </label>
                <div aria-live="polite">
                  {sessionCheck.valid && (
                    <p className="availability-summary">
                      <b>{newSession.title.trim()}</b> runs <b>{formatWhen(sessionCheck.start)}</b> for <b>{sessionCheck.hours} {sessionCheck.hours === 1 ? 'hour' : 'hours'}</b>, taught by <b>{newSession.facilitator}</b> in <b>{newSession.venue}</b>, with <b>{newSession.capacity} {Number(newSession.capacity) === 1 ? 'seat' : 'seats'}</b>.{' '}
                      {safety
                        ? (Number(newSession.fee) ? `Fee: UGX ${Number(newSession.fee).toLocaleString('en-UG')}.` : 'It is free.')
                        : `Students pay ${Number(newSession.studentFee) ? `UGX ${Number(newSession.studentFee).toLocaleString('en-UG')}` : 'nothing'}; the public pay ${Number(newSession.publicFee) ? `UGX ${Number(newSession.publicFee).toLocaleString('en-UG')}` : 'nothing'}.`}
                    </p>
                  )}
                </div>
                {createError && <FormAlert className="training-create-error" title={createError.title} items={createError.items} onDismiss={() => setCreateError('')} />}
              </div>

              <div className="training-create-footer">
                <span><Clock3 size={14} aria-hidden="true" />{sessionCheck.missing.length > 0
                    ? `Still needed: ${sessionCheck.missing.join(', ')}.`
                    : sessionCheck.valid ? 'The session will be published when created.' : 'Fix the highlighted problem to continue.'}</span>
                <div className="training-create-actions">
                  <button type="button" className="btn btn-outline" onClick={() => setShowCreateForm(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={createSessionMutation.isPending || !sessionCheck.valid}>
                    {createSessionMutation.isPending ? 'Creating…' : 'Create session'}
                    {!createSessionMutation.isPending && <ChevronRight size={15} aria-hidden="true" />}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
      {canManage && !safety && !instructorAvailabilityQuery.isPending && (
        <TrainingAssistant windows={instructorAvailability} api={assistantApi} />
      )}
    </div>
  );
}
