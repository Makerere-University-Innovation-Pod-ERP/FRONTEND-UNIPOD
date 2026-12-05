import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeMockToken } from '@/mocks/jwt';
import { submissions } from '@/mocks/fixtures/submissions';
import { backendApi } from './backend-api';
import { reviewerApi } from './reviewer';

const reviewerToken = () => makeMockToken(['ROLE_REVIEWER'], 'Dr. Miriam Nsubuga');

function assignment(overrides = {}) {
  return {
    briefId: 'IH-26031',
    round: 1,
    position: 1,
    department: 'QA',
    status: 'NOT_STARTED',
    assignmentVersion: 4,
    mode: 'PARALLEL',
    dueDate: '2026-12-30',
    decision: null,
    comment: null,
    submittedAt: null,
    ...overrides,
  };
}

function caseFile() {
  return {
    submission: {
      id: 'IH-26031',
      code: 'IH-26031',
      title: 'A brief',
      purpose: 'Purpose',
      problemAddressed: 'Problem',
      stage: 'IN_REVIEW',
    },
    documents: [],
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('reviewer queue', () => {
  it('only returns cases assigned to the authenticated reviewer', async () => {
    const token = makeMockToken(['ROLE_REVIEWER'], 'Dr. Miriam Nsubuga');
    const caseFile = submissions.find((item) => item.id === 'IH-26031');
    const originalReviewer = caseFile.assignedReviewerSubject;
    caseFile.assignedReviewerSubject = 'Another Reviewer';

    try {
      const assigned = await reviewerApi.assigned(token);

      expect(assigned.length).toBeGreaterThan(0);
      expect(assigned.map((item) => item.id)).not.toContain(caseFile.id);
    } finally {
      caseFile.assignedReviewerSubject = originalReviewer;
    }
  });

  it('rejects users without reviewer identity', async () => {
    const token = makeMockToken(['ROLE_SUBMITTER'], 'brian.s', 'submitter@unipod.test');

    await expect(reviewerApi.assigned(token)).rejects.toMatchObject({ status: 401 });
  });
});

describe('reviewer decisions', () => {
  it('sends the assignment version the live endpoint requires', async () => {
    const token = reviewerToken();
    vi.spyOn(backendApi, 'myReview').mockResolvedValue(assignment());
    const submit = vi.spyOn(backendApi, 'submitReview').mockResolvedValue({});
    vi.spyOn(backendApi, 'caseFile').mockResolvedValue(caseFile());

    await reviewerApi.submitDecision(token, 'IH-26031', {
      decision: 'recommended',
      comment: 'Looks good.',
    });

    expect(submit).toHaveBeenCalledWith(token, 'IH-26031', {
      decision: 'RECOMMENDED',
      comment: 'Looks good.',
      assignmentVersion: 4,
    });
  });

  it('sources the decided date from the server submittedAt field', async () => {
    const token = reviewerToken();
    vi.spyOn(backendApi, 'myReview').mockResolvedValue(
      assignment({
        status: 'SUBMITTED',
        decision: 'RECOMMENDED',
        comment: 'Looks good.',
        submittedAt: '2026-12-05T11:00:00Z',
      }),
    );
    vi.spyOn(backendApi, 'caseFile').mockResolvedValue(caseFile());

    const summary = await reviewerApi.caseSummary(token, 'IH-26031');

    expect(summary.comment).toBe('Looks good.');
    expect(summary.decidedAt).toBe('2026-12-05T11:00:00Z');
  });

  it('refuses to submit when the reviewer has no assignment', async () => {
    const token = reviewerToken();
    vi.spyOn(backendApi, 'myReview').mockResolvedValue(null);
    const submit = vi.spyOn(backendApi, 'submitReview').mockResolvedValue({});

    await expect(
      reviewerApi.submitDecision(token, 'IH-26031', {
        decision: 'recommended',
        comment: 'Looks good.',
      }),
    ).rejects.toThrow(/not assigned/i);
    expect(submit).not.toHaveBeenCalled();
  });
});
