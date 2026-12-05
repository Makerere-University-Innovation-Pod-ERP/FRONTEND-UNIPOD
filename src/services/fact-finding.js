import { z } from 'zod';
import { backendApi } from './backend-api';

export const factFindingQueueItemSchema = z.object({
  id: z.string(),
  code: z.string().nullable(),
  title: z.string(),
  category: z.enum(['student', 'general']),
  stage: z.string(),
  receivedAt: z.string().nullable(),
  updatedAt: z.string().nullable(),
  reason: z.string(),
});

const factFindingQueuePageSchema = z.object({
  rows: z.object({
    items: z.array(z.object({
      briefId: z.string(),
      title: z.string(),
      trackingReference: z.string().nullable(),
      briefType: z.string(),
      stage: z.string(),
      forwardedAt: z.string().nullable(),
      checkState: z.enum(['NOT_STARTED', 'DRAFT']),
    })),
    totalPages: z.number().int().nonnegative(),
  }),
});

function reasonFor(row) {
  if (row.checkState === 'DRAFT' || row.stage === 'IN_FACT_FINDING') {
    return 'Fact-finding in progress';
  }
  return 'Newly forwarded, fact-finding not started';
}

async function loadQueueRows(token, signal) {
  const size = 100;
  const rows = [];
  for (let page = 0; ; page += 1) {
    const response = factFindingQueuePageSchema.parse(
      await backendApi.factFindingQueue(token, page, size, signal),
    );
    const pageOfRows = response.rows.items;
    rows.push(...pageOfRows);
    if (page + 1 >= response.rows.totalPages) return rows;
    if (!pageOfRows.length) {
      throw new Error('Fact-finding queue returned an empty page before the final page.');
    }
  }
}

async function saveAnswers(token, id, answers) {
  const current = await backendApi.factFinding(token, id);
  return backendApi.saveFactFinding(token, id, {
    ...answers,
    version: current.version ?? undefined,
  });
}

export const factFindingApi = {
  queue: async (token, signal) => {
    const rows = await loadQueueRows(token, signal);
    return rows.map((row) => factFindingQueueItemSchema.parse({
      id: row.briefId,
      code: row.trackingReference,
      title: row.title,
      category: String(row.briefType ?? 'general').toLowerCase(),
      stage: row.stage,
      receivedAt: row.forwardedAt,
      updatedAt: row.forwardedAt,
      reason: reasonFor(row),
    }));
  },
  caseFile: (token, id, signal) =>
    backendApi.caseFile(token, id, signal),
  completeFactFinding: async (token, id, body) => {
    const check = await saveAnswers(token, id, body.answers);
    await backendApi.completeFactFinding(token, id, { version: check.version });
    return backendApi.caseFile(token, id);
  },
  /**
   * The officer's "needs more information" outcome. Saving the answers starts
   * the check, and the combined endpoint records the result and the refinement
   * request in one transaction. A case still FORWARDED must first be moved into
   * IN_FACT_FINDING, which the backend requires before it can be sent back.
   */
  requestImprovement: async (token, id, body) => {
    let caseFile = body.caseFile;
    if (caseFile?.submission?.stage === 'FORWARDED') {
      caseFile = await backendApi.transition(token, id, {
        to_stage: 'IN_FACT_FINDING',
        version: caseFile.submission.version,
      });
    }
    if (caseFile?.submission?.stage !== 'IN_FACT_FINDING') {
      throw new Error('This case must be in fact-finding before requesting improvement.');
    }
    const check = await saveAnswers(token, id, body.answers);
    if (check.version == null || caseFile.submission.version == null) {
      throw new Error('The saved assessment or case is missing its current version.');
    }
    await backendApi.needsInformation(token, id, {
      version: check.version,
      caseVersion: caseFile.submission.version,
      guidanceNote: body.guidanceNote,
      dueDate: body.dueDate,
      requestedChanges: body.requestedChanges,
    });
    return backendApi.caseFile(token, id);
  },
};
