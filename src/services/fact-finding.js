import { z } from 'zod';
import { backendApi } from './backend-api';

export const factFindingQueueItemSchema = z.object({
  id: z.string(),
  code: z.string().nullable(),
  title: z.string(),
  category: z.enum(['student', 'general', 'service_request']),
  stage: z.enum(['FORWARDED', 'IN_FACT_FINDING']),
  receivedAt: z.string().nullable(),
  updatedAt: z.string().nullable(),
  reason: z.string(),
});

const submissionRowSchema = z.object({
  id: z.string(),
  code: z.string().nullable(),
  title: z.string(),
  category: z.enum(['student', 'general', 'service_request']),
  stage: z.enum(['FORWARDED', 'IN_FACT_FINDING']),
  receivedAt: z.string().nullable(),
  updatedAt: z.string().nullable().optional(),
});

const submissionPageSchema = z.object({
  items: z.array(submissionRowSchema),
  totalPages: z.number().int().nonnegative(),
});

function reasonFor(stage) {
  return stage === 'IN_FACT_FINDING'
    ? 'Fact-finding in progress'
    : 'Newly forwarded, fact-finding not started';
}

/**
 * The fact-finding officer's queue is just submissions in one of the two
 * stages they act on — there's no dedicated queue endpoint on the backend.
 */
async function loadStageRows(token, stage, signal) {
  const size = 100;
  const rows = [];
  for (let page = 0; ; page += 1) {
    const response = submissionPageSchema.parse(
      await backendApi.submissions(token, { stage, page, size }, signal),
    );
    rows.push(...response.items);
    if (page + 1 >= response.totalPages || response.items.length === 0) return rows;
  }
}

async function loadQueueRows(token, signal) {
  const [forwarded, inFactFinding] = await Promise.all([
    loadStageRows(token, 'FORWARDED', signal),
    loadStageRows(token, 'IN_FACT_FINDING', signal),
  ]);
  return [...forwarded, ...inFactFinding];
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
      id: row.id,
      code: row.code,
      title: row.title,
      category: row.category,
      stage: row.stage,
      receivedAt: row.receivedAt,
      updatedAt: row.updatedAt ?? row.receivedAt,
      reason: reasonFor(row.stage),
    }));
  },
  caseFile: (token, id, signal) =>
    backendApi.caseFile(token, id, signal),
  /**
   * A newly forwarded case has to be moved into IN_FACT_FINDING before the
   * backend will accept any check answers or improvement requests for it.
   */
  startFactFinding: async (token, id, caseFile) => {
    const submission = caseFile?.submission;
    if (!submission) throw new Error('The case could not be loaded.');
    if (submission.stage !== 'FORWARDED') {
      throw new Error('Only a newly forwarded case can start fact-finding.');
    }
    return backendApi.transition(token, id, {
      to_stage: 'IN_FACT_FINDING',
      version: submission.version,
    });
  },
  completeFactFinding: async (token, id, body) => {
    const check = await saveAnswers(token, id, body.answers);
    await backendApi.completeFactFinding(token, id, { version: check.version });
    return backendApi.caseFile(token, id);
  },
  /**
   * The officer's "needs more information" outcome: save the assessment, then
   * create a refinement request, which moves the case to IMPROVEMENT_REQUESTED
   * in the same call. Only accepted while the case is IN_FACT_FINDING.
   */
  requestImprovement: async (token, id, body) => {
    const caseFile = body.caseFile;
    if (caseFile?.submission?.stage !== 'IN_FACT_FINDING') {
      throw new Error('Start fact-finding before requesting improvement.');
    }
    if (caseFile.submission.version == null) {
      throw new Error('The case is missing its current version.');
    }
    await saveAnswers(token, id, body.answers);
    await backendApi.createRefinementRequest(token, id, {
      guidanceNote: body.guidanceNote,
      dueDate: body.dueDate,
      requestedChanges: body.requestedChanges,
      version: caseFile.submission.version,
    });
    return backendApi.caseFile(token, id);
  },
};
