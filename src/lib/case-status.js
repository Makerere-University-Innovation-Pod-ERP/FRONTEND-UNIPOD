/**
 * Shared brief/case status model for the Innovation Coordinator pipeline
 * (Assignment 2) and the Reviewer / department-intake screens (Assignment 5).
 *
 * STAGE NAMES RECONCILED TO THE REAL BACKEND (2026-11-29). This file
 * previously modelled a 9-stage pipeline (RECEIVED, REGISTERED, FACT_FINDING,
 * UNDER_REVIEW, REFINEMENT_REQUESTED, FORWARDED, FURTHER_HANDLING, COMPLETED)
 * that matched an earlier Figma-prototype reference, not the real backend's
 * `Submission.SubmissionStage` enum or the use-case document's own brief
 * status lifecycle table (Section 5). A full-codebase audit found the two
 * diverged on all but 3 names. This file now uses the backend's own stage
 * names throughout, which fixes two real bugs the old model carried:
 *
 *  - The old COORDINATOR_OUTCOMES sent "Confirmed as project" to `FORWARDED`
 *    — but `src/services/fact-finding.js` already uses `FORWARDED` to mean
 *    "reception just forwarded this, fact-finding hasn't started" (an
 *    EARLIER, unrelated point in the pipeline). The same stage string meant
 *    two different things in two files. The backend has a real, distinct
 *    `CONFIRMED_AS_PROJECT` stage for the coordinator's outcome, so that
 *    collision is now resolved by using it instead.
 *  - The old model had no CLOSED stage ("There is no CLOSED stage" was a
 *    deliberate note in a prior version of this file) and encoded "closed
 *    with a reason" as COMPLETED plus an outcome field. The backend has a
 *    real, distinct CLOSED stage, so that workaround is no longer needed.
 *
 * It also adds stages the old model had no slot for at all — a case in one
 * of these would previously have fallen through every switch's default case:
 * AWAITING_INFORMATION, READY_FOR_REVIEW, RESUBMITTED, AWAITING_PAYMENT,
 * IN_PROGRESS. FURTHER_HANDLING is removed: it has no backend equivalent: it
 * was a catch-all bucket in the old Figma-prototype reference, not a real
 * stage the backend will ever send, so a case the switch doesn't recognise
 * now reads as "no coordinator action available" directly (see the default
 * case in `coordinatorNextStep`) rather than through a stage that could
 * never actually arrive.
 */

export const STAGES = [
  'DRAFT',
  'SUBMITTED',
  'AWAITING_INFORMATION',
  'FORWARDED',
  'IN_FACT_FINDING',
  'READY_FOR_REVIEW',
  'IN_REVIEW',
  'IMPROVEMENT_REQUESTED',
  'RESUBMITTED',
  'CONFIRMED_AS_PROJECT',
  'AWAITING_PAYMENT',
  'IN_PROGRESS',
  'COMPLETED',
  'CLOSED',
];

/** Reviewer decision values — identical to Assignment 5's reviewer service. */
export const REVIEW_DECISION_STATUSES = [
  'pending',
  'recommended',
  'changes_needed',
  'not_recommended',
];

export const REVIEW_MODES = ['parallel', 'sequential'];

/** The coordinator's three decision outcomes, in the assignment doc's wording. */
export const COORDINATOR_OUTCOMES = [
  {
    id: 'confirmed',
    label: 'Confirmed as project',
    toStage: 'CONFIRMED_AS_PROJECT',
    outcomeStatus: 'CONFIRMED',
    requiresReason: false,
    generatesProjectCode: true,
  },
  {
    id: 'needs_improvement',
    label: 'Needs more improvement',
    toStage: 'IMPROVEMENT_REQUESTED',
    outcomeStatus: 'IMPROVEMENT_REQUESTED',
    requiresReason: false,
    generatesProjectCode: false,
  },
  {
    id: 'closed',
    label: 'Closed with a reason',
    toStage: 'CLOSED',
    outcomeStatus: 'CLOSED',
    requiresReason: true,
    generatesProjectCode: false,
  },
];

/**
 * Transitions the coordinator may drive from each stage. Stages the coordinator
 * does not own map to an empty list, so the next-step box renders nothing but
 * an explanation.
 */
export const COORDINATOR_TRANSITIONS = {
  DRAFT: [],
  SUBMITTED: [],
  AWAITING_INFORMATION: [],
  FORWARDED: [],
  IN_FACT_FINDING: ['READY_FOR_REVIEW'],
  READY_FOR_REVIEW: ['IN_REVIEW'],
  IN_REVIEW: ['CONFIRMED_AS_PROJECT', 'IMPROVEMENT_REQUESTED', 'CLOSED'],
  IMPROVEMENT_REQUESTED: ['RESUBMITTED'],
  // "Resubmitted -> Fact-finding; Under review" (SRS 8.2) — both are valid
  // next stops. This app routes a resubmission back through fact-finding
  // first (IN_FACT_FINDING), the same re-check every first-time brief gets,
  // rather than assuming the prior review panel still applies unchanged.
  RESUBMITTED: ['IN_FACT_FINDING'],
  CONFIRMED_AS_PROJECT: [],
  AWAITING_PAYMENT: [],
  IN_PROGRESS: [],
  COMPLETED: [],
  CLOSED: [],
};

/** True when every required review has been recorded (none still pending). */
export function areReviewsComplete(panel) {
  if (!panel) return false;
  const required = Number(panel.requiredReviews ?? 0);
  const completed = Number(panel.completedReviews ?? 0);
  return required > 0 && completed >= required;
}

/** "1 of 2 reviews done" — the coordinator's progress line. */
export function reviewProgressLabel(panel) {
  // Deliberately distinct wording from the "Reviewer assignments" section's
  // own empty-state copy ("No reviewers assigned yet.") — this is a status
  // line, not a list, and the two shouldn't read as the same message twice.
  if (!panel || !panel.requiredReviews) return 'Awaiting reviewer assignment.';
  const required = Number(panel.requiredReviews);
  const completed = Number(panel.completedReviews ?? 0);
  return `${completed} of ${required} ${required === 1 ? 'review' : 'reviews'} done`;
}

/**
 * Project-code prefix by submission category.
 *
 * ASSUMPTION — pending Innovation Coordinator confirmation (assignment doc,
 * Section 9 item 5). Assumed format PREFIX-YYYY-NNN, e.g. STU-2026-001. The
 * code itself is generated server-side (mocked in coordinator-handlers.js);
 * the frontend only displays what the API returns.
 */
export function projectCodePrefix(category) {
  return category === 'student' ? 'STU' : 'GEN';
}

/**
 * Whole calendar days from today until `dueDate` (negative when overdue).
 *
 * Deliberately NOT a millisecond subtraction: `new Date('2026-11-20')` parses
 * as UTC midnight, so in any timezone behind UTC a naive diff is off by one,
 * and a 24h-based diff drifts across a daylight-saving boundary. Both dates
 * are reduced to their local calendar Y/M/D first, then compared as UTC
 * midnights, so 13 Nov → 20 Nov is exactly 7 everywhere.
 *
 * `dueDate` is an ISO date string (YYYY-MM-DD). Returns null if absent or
 * malformed.
 */
export function calendarDaysUntil(dueDate, today = new Date()) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dueDate ?? ''));
  if (!match) return null;
  const due = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((due - now) / 86_400_000);
}

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * The deadline chip for a refinement case.
 * tone: 'overdue' | 'attention' | 'neutral' | 'none' — paired with an icon and
 * text at the call site so the state is never signalled by colour alone.
 */
export function deadlineLabel(dueDate, today = new Date()) {
  const days = calendarDaysUntil(dueDate, today);
  if (days === null) return { tone: 'none', days: null, label: 'No due date set' };
  if (days < 0) return { tone: 'overdue', days, label: `Overdue by ${plural(-days, 'day')}` };
  if (days === 0) return { tone: 'attention', days, label: 'Due today' };
  if (days === 1) return { tone: 'attention', days, label: 'Due tomorrow' };
  return {
    tone: days <= 2 ? 'attention' : 'neutral',
    days,
    label: `Due in ${plural(days, 'day')}`,
  };
}

/** Looks up one of the three coordinator outcomes by id. */
export function findOutcome(outcomeId) {
  return COORDINATOR_OUTCOMES.find((outcome) => outcome.id === outcomeId) ?? null;
}

/** The reason shown on the disabled decision controls. */
export function decisionLockedReason(panel) {
  const required = Number(panel?.requiredReviews ?? 0);
  const completed = Number(panel?.completedReviews ?? 0);
  if (required === 0) return 'Assign reviewers before a decision can be recorded.';
  return `Save decision is locked until all ${required} required ${
    required === 1 ? 'review is' : 'reviews are'
  } in (${completed} recorded).`;
}

/**
 * Describes the next-step box for a stage. Returns a descriptor rather than
 * JSX so the Reviewer/department screens can reuse the same rules.
 *
 * kind: 'none' | 'assign' | 'decision' | 'receive-version' | 'terminal'
 */
export function coordinatorNextStep(stage, panel) {
  switch (stage) {
    case 'DRAFT':
    case 'SUBMITTED':
    case 'AWAITING_INFORMATION':
    case 'FORWARDED':
      return { kind: 'none', note: "This brief hasn't reached the coordinator yet." };
    case 'IN_FACT_FINDING':
      return {
        kind: 'none',
        note: 'Fact-finding is checking this brief for completeness and relevance.',
      };
    case 'READY_FOR_REVIEW':
      return {
        kind: 'assign',
        note: 'Assign reviewers to move this brief into review.',
        toStage: 'IN_REVIEW',
      };
    case 'IN_REVIEW': {
      // A brief sits at IN_REVIEW with an empty panel in two cases: it has
      // just been moved here, or an improved version was received and the
      // previous round was archived. Either way the outstanding action is
      // assignment, not a decision — showing three disabled decision buttons
      // would misread as "nearly done".
      if (!panel || Number(panel.requiredReviews ?? 0) === 0) {
        return {
          kind: 'assign',
          note: 'This version is awaiting reviewer assignment.',
          toStage: 'IN_REVIEW',
        };
      }
      const unlocked = areReviewsComplete(panel);
      return {
        kind: 'decision',
        unlocked,
        lockedReason: unlocked ? null : decisionLockedReason(panel),
        outcomes: COORDINATOR_OUTCOMES,
      };
    }
    case 'IMPROVEMENT_REQUESTED':
      return {
        kind: 'receive-version',
        note: 'Waiting on an improved version from the submitter.',
        toStage: 'RESUBMITTED',
      };
    case 'RESUBMITTED':
      return {
        kind: 'none',
        note: 'An improved version has been received; fact-finding is checking it again.',
      };
    case 'CONFIRMED_AS_PROJECT':
      return { kind: 'none', note: 'This brief has moved on to the responsible department.' };
    case 'AWAITING_PAYMENT':
      return { kind: 'none', note: 'Awaiting payment confirmation before the department starts work.' };
    case 'IN_PROGRESS':
      return { kind: 'none', note: 'The responsible department is working on this project.' };
    case 'COMPLETED':
      return { kind: 'terminal', note: 'This brief is complete. No further steps are available.' };
    case 'CLOSED':
      return { kind: 'terminal', note: 'This brief is closed. No further steps are available.' };
    default:
      return { kind: 'none', note: 'No coordinator action is available for this status.' };
  }
}
