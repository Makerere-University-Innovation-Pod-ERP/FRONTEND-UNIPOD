import { z } from 'zod';
import { request } from './api-client';
import { REVIEW_DECISION_STATUSES, REVIEW_MODES, STAGES } from '@/lib/case-status';

/**
 * Innovation Coordinator decision pipeline.
 * Connected to deployed /coordinator/* backend endpoints. Schemas are tolerant
 * to backend DTO evolution; request bodies are mapped to the backend contract.
 */

const stageSchema = z.enum(STAGES);
const reviewModeSchema = z.preprocess(
  (value) => (typeof value === 'string' ? value.toLowerCase() : value),
  z.enum(REVIEW_MODES),
);
const reviewDecisionStatusSchema = z.preprocess(
  (value) => {
    if (typeof value !== 'string') return value;
    const normalized = value.toLowerCase();
    return normalized === 'submitted' ? 'submitted' : normalized;
  },
  z.enum([...REVIEW_DECISION_STATUSES, 'submitted']),
);

export const coordinatorBriefSummarySchema = z.object({
  id: z.string(),
  code: z.string().nullable(),
  title: z.string(),
  category: z.enum(['student', 'general']),
  stage: stageSchema,
  updatedAt: z.string(),
  pendingAction: z.string(),
});

export const coordinatorBriefListSchema = z.object({
  items: z.array(coordinatorBriefSummarySchema),
});

export const reviewAssignmentSchema = z.object({
  reviewerId: z.string(),
  reviewerName: z.string(),
  mode: reviewModeSchema,
  step: z.number().int().min(1),
  of: z.number().int().min(1),
  decisionStatus: reviewDecisionStatusSchema,
  assignedAt: z.string(),
  dueDate: z.string().nullable(),
});

export const reviewPanelSchema = z.object({
  mode: reviewModeSchema,
  requiredReviews: z.number().int().min(0),
  completedReviews: z.number().int().min(0),
  dueDate: z.string().nullable(),
  assignments: z.array(reviewAssignmentSchema),
});

/**
 * When an improvement has been asked for, the coordinator's request metadata.
 * Null on every brief that is not in refinement.
 */
export const refinementRequestSchema = z.object({
  requestedAt: z.string(),
  dueDate: z.string().nullable(),
  requestedBy: z.string().nullable(),
  /** The specific changes asked for, in the order the coordinator listed them. */
  changes: z.array(z.string()).default([]),
  /** The coordinator's written instructions to the applicant. */
  guidance: z.string().nullable().default(null),
  status: z.enum(['open', 'resolved']).default('open'),
});

export const coordinatorBriefSchema = z.object({
  id: z.string(),
  code: z.string().nullable(),
  title: z.string(),
  category: z.enum(['student', 'general']),
  stage: stageSchema,
  summary: z.string(),
  purpose: z.string(),
  problemAddressed: z.string(),
  /** The applicant. Distinct from responsibleOfficer, who is the coordinator. */
  submitterName: z.string().nullable(),
  refinement: refinementRequestSchema.nullable().default(null),
  responsibleOfficer: z.string().nullable(),
  assignedSector: z.string().nullable(),
  documentCount: z.number().int().min(0),
  versions: z.number().int().min(1),
  submittedAt: z.string(),
  updatedAt: z.string(),
  outcome: z
    .object({
      status: z.string(),
      reason: z.string().nullable(),
      projectCode: z.string().nullable(),
    })
    .nullable(),
  reviewPanel: reviewPanelSchema,
});

/**
 * A recorded review WITH its written comment — served only by the decision
 * endpoint. Page 1 uses reviewAssignmentSchema above, which has no comment
 * field, so reviewer feedback appears on the decision page and nowhere else.
 */
export const reviewerDecisionSchema = z.object({
  reviewerId: z.string(),
  reviewerName: z.string(),
  step: z.number().int().min(1),
  of: z.number().int().min(1),
  decisionStatus: reviewDecisionStatusSchema,
  comment: z.string().nullable(),
  decidedAt: z.string().nullable(),
});

export const decisionViewSchema = z.object({
  brief: coordinatorBriefSchema,
  reviews: z.array(reviewerDecisionSchema),
  canRecordDecision: z.boolean(),
  lockedReason: z.string().nullable(),
});

/** One submitted version of a brief. Versions are appended, never replaced. */
export const briefVersionSchema = z.object({
  version: z.number().int().min(1),
  submittedAt: z.string(),
  submittedBy: z.string().nullable(),
  /** What changed in this version, as recorded when it was received. */
  summaryOfChanges: z.string().nullable(),
  /** Which of the requested changes this version addresses. */
  addressedChanges: z.array(z.string()).default([]),
  title: z.string(),
  summary: z.string(),
  purpose: z.string(),
  problemAddressed: z.string(),
  documents: z.array(z.string()).default([]),
});

/**
 * A completed round of review, archived against the version it judged. Kept
 * forever: a new version starts a new round rather than resetting this one.
 */
export const reviewRoundSchema = z.object({
  round: z.number().int().min(1),
  version: z.number().int().min(1),
  mode: reviewModeSchema,
  requiredReviews: z.number().int().min(0),
  completedReviews: z.number().int().min(0),
  closedAt: z.string(),
  reviews: z.array(reviewerDecisionSchema),
});

export const versionsViewSchema = z.object({
  brief: coordinatorBriefSchema,
  versions: z.array(briefVersionSchema),
  rounds: z.array(reviewRoundSchema),
  refinement: refinementRequestSchema.nullable(),
  canRecordVersion: z.boolean(),
  blockedReason: z.string().nullable(),
});

/** One row of the "Ideas being improved" queue (page 3). Read-only. */
export const improvementCaseSchema = z.object({
  id: z.string(),
  code: z.string().nullable(),
  title: z.string(),
  submitterName: z.string().nullable(),
  /** Null while the brief is in refinement but the request is not yet written. */
  requestedAt: z.string().nullable(),
  dueDate: z.string().nullable(),
  versions: z.number().int().min(1),
  stage: stageSchema,
});

export const improvementListSchema = z.object({
  items: z.array(improvementCaseSchema),
});

/** One row of the new actionable refinement queue. */
export const refinementQueueRowSchema = z.object({
  briefId: z.string(),
  trackingReference: z.string().nullable(),
  title: z.string(),
  briefType: z.string(),
  stage: stageSchema,
  cycle: z.number().int().nullable().default(null),
  source: z.string().nullable().default(null),
  dueDate: z.string().nullable(),
  state: z.enum(['WAITING_FOR_SUBMITTER', 'READY_TO_ACCEPT', 'NEEDS_REQUEST']),
  overdue: z.boolean(),
  requestedChanges: z.array(z.object({ position: z.number().int(), text: z.string() })).default([]),
  versionsSoFar: z.number().int().min(0),
  latestRevisionId: z.number().int().nullable(),
});

export const refinementQueueSchema = z.object({
  rows: z.object({
    items: z.array(refinementQueueRowSchema),
    page: z.number().int().default(0),
    size: z.number().int().default(0),
    totalElements: z.number().int().default(0),
    totalPages: z.number().int().default(1),
  }),
  waitingForSubmitter: z.number().int().default(0),
  overdue: z.number().int().default(0),
  readyToAccept: z.number().int().default(0),
  needsRequest: z.number().int().default(0),
});

/**
 * Everything the ask-for-changes screen (page 4) needs: the brief, what the
 * reviewers said, the refinement request if one has been written, and the
 * suggested changes offered as a starting checklist.
 */
export const changesViewSchema = z.object({
  brief: coordinatorBriefSchema,
  reviews: z.array(reviewerDecisionSchema),
  refinement: refinementRequestSchema.nullable(),
  suggestedChanges: z.array(z.string()),
  canRequestChanges: z.boolean(),
  blockedReason: z.string().nullable(),
});

export const reviewerOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  department: z.string(),
});

export const reviewerPoolSchema = z.object({
  items: z.array(reviewerOptionSchema),
});

export const coordinatorApi = {
  briefs: async (token, signal) => {
    const payload = await request('/coordinator/briefs', { token, signal });
    return coordinatorBriefListSchema.parse(payload).items;
  },
  brief: async (token, id, signal) => {
    const payload = await request(`/coordinator/briefs/${encodeURIComponent(id)}`, { token, signal });
    return coordinatorBriefSchema.parse(payload);
  },
  reviewerPool: async (token, signal) => {
    const payload = await request('/coordinator/reviewers', { token, signal });
    return reviewerPoolSchema.parse(payload).items;
  },
  /**
   * body: { reviewerIds: string[], mode, requiredReviews: number, dueDate: string }
   * reviewerIds order is meaningful for sequential reviews (step 1, step 2, …).
   */
  assignReviewers: async (token, id, body) => {
    const payload = await request(`/coordinator/briefs/${encodeURIComponent(id)}/reviewers`, {
      token,
      body,
      method: 'POST',
    });
    return coordinatorBriefSchema.parse(payload);
  },
  improvements: async (token, signal) => {
    const payload = await request('/coordinator/improvements', { token, signal });
    return improvementListSchema.parse(payload).items;
  },
  /**
   * The actionable refinement queue: unlike the read-only improvements list it
   * knows which rows are ready to accept and carries the latest revision id,
   * so the coordinator can accept without opening the version history.
   */
  refinementQueue: async (token, signal) => {
    const size = 100;
    const items = [];
    let totals = { totalPages: 1, totalElements: 0 };
    let counters = { waitingForSubmitter: 0, overdue: 0, readyToAccept: 0, needsRequest: 0 };
    for (let page = 0; ; page += 1) {
      const payload = await request(`/queues/refinement?page=${page}&size=${size}`, {
        token,
        signal,
      });
      const parsed = refinementQueueSchema.parse(payload);
      items.push(...parsed.rows.items);
      counters = {
        waitingForSubmitter: parsed.waitingForSubmitter,
        overdue: parsed.overdue,
        readyToAccept: parsed.readyToAccept,
        needsRequest: parsed.needsRequest,
      };
      totals = { totalPages: parsed.rows.totalPages, totalElements: parsed.rows.totalElements };
      if (page + 1 >= parsed.rows.totalPages || parsed.rows.items.length === 0) break;
    }
    const mapped = items
      .map((row) => ({
        id: row.briefId,
        code: row.trackingReference,
        title: row.title,
        category: String(row.briefType ?? 'general').toLowerCase(),
        stage: row.stage,
        cycle: row.cycle,
        source: row.source,
        dueDate: row.dueDate,
        state: row.state,
        overdue: row.overdue,
        requestedChanges: row.requestedChanges,
        versions: row.versionsSoFar,
        latestRevisionId: row.latestRevisionId,
      }))
      .sort((a, b) => {
        if (a.dueDate === b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate < b.dueDate ? -1 : 1;
      });
    return { items: mapped, counters, ...totals };
  },
  /**
   * Accepts the submitter's resubmission, moving the case back into review
   * without repeating fact-finding. There's no dedicated "accept" endpoint —
   * this is just the generic case transition to IN_REVIEW.
   */
  acceptRevision: async (token, id, revisionId, caseVersion) => {
    let version = caseVersion;
    if (version == null) {
      try {
        const caseFile = await request(`/cases/${encodeURIComponent(id)}`, { token });
        version = caseFile?.submission?.version;
      } catch {
        // Let the transition call itself surface a missing case or stale version.
      }
    }
    return request(
      `/cases/${encodeURIComponent(id)}/transitions`,
      { token, body: { to_stage: 'IN_REVIEW', version }, method: 'POST' },
    );
  },
  reviewersPanel: (token, id, signal) =>
    request(`/cases/${encodeURIComponent(id)}/reviewers`, { token, signal }),
  /** body: { mode, reviewsNeeded, dueDate, settingsVersion } */
  startReviewRound: (token, id, { settingsVersion, ...body }) =>
    request(`/cases/${encodeURIComponent(id)}/review-settings`, {
      token,
      body: { ...body, version: settingsVersion },
      method: 'PUT',
    }),
  versionsView: async (token, id, signal) => {
    const payload = await request(`/coordinator/briefs/${encodeURIComponent(id)}/versions`, {
      token,
      signal,
    });
    return versionsViewSchema.parse(payload);
  },
  /**
   * Records an improved version. Backend accepts {summaryOfChanges,addressedChanges}
   * and returns Brief; refetch versions view for UI.
   */
  recordVersion: async (token, id, body) => {
    await request(`/coordinator/briefs/${encodeURIComponent(id)}/versions`, {
      token,
      body: {
        summaryOfChanges: body?.summaryOfChanges ?? '',
        addressedChanges: Array.isArray(body?.addressedChanges) ? body.addressedChanges : [],
      },
      method: 'POST',
    });
    return coordinatorApi.versionsView(token, id);
  },
  changesView: async (token, id, signal) => {
    const payload = await request(`/coordinator/briefs/${encodeURIComponent(id)}/changes`, {
      token,
      signal,
    });
    return changesViewSchema.parse(payload);
  },
  /** Maps UI change request to backend contract and refetches view. */
  saveChangeRequest: async (token, id, body) => {
    await request(`/coordinator/briefs/${encodeURIComponent(id)}/changes`, {
      token,
      body: {
        requestedChanges: Array.isArray(body?.changes) ? body.changes : [],
        note: body?.guidance ?? '',
        dueDate: body?.dueDate ?? null,
      },
      method: 'POST',
    });
    return coordinatorApi.changesView(token, id);
  },
  decisionView: async (token, id, signal) => {
    const payload = await request(`/coordinator/briefs/${encodeURIComponent(id)}/decision`, {
      token,
      signal,
    });
    return decisionViewSchema.parse(payload);
  },
  /**
   * Maps UI decision payload to backend contract {outcome, note, sectorId?}.
   */
  recordDecision: async (token, id, body) => {
    const payload = await request(`/coordinator/briefs/${encodeURIComponent(id)}/decision`, {
      token,
      body: {
        outcome: body?.outcome,
        note: body?.reason ?? body?.note ?? '',
        sectorId: body?.sectorId ?? undefined,
      },
      method: 'POST',
    });
    return coordinatorBriefSchema.parse(payload);
  },
};
