import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import {
  documentsBySubmission,
  missingItemsBySubmission,
  openRefinementRequestsBySubmission,
  submissions,
  versionHistoryBySubmission,
} from '@/mocks/fixtures/submissions';
import { RespondToRequestPage } from './RespondToRequestPage';

const IMPROVEMENT_ID = 'IH-26029';
const improvementCase = submissions.find((item) => item.id === IMPROVEMENT_ID);
const originalImprovement = {
  title: 'Maternal Health Follow-up Platform',
  purpose: 'Improve continuity of postnatal care.',
  problemAddressed: 'Follow-up visits can be missed when records are fragmented.',
  expectedResult: 'Fewer missed postnatal follow-up visits.',
};
const informationCaseId = 'test-information-request';

function renderPage(id) {
  return render(
    <MemoryRouter initialEntries={[`/submissions/${id}/respond`]}>
      <Routes>
        <Route path="/submissions/:id/respond" element={<RespondToRequestPage token="test-token" onUnauthorized={vi.fn()} />} />
        <Route path="/submissions/:id" element={<div>back on the case page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  Object.assign(improvementCase, originalImprovement, { stage: 'IMPROVEMENT_REQUESTED', version: 2 });
  openRefinementRequestsBySubmission[IMPROVEMENT_ID] = {
    id: 1,
    briefId: IMPROVEMENT_ID,
    cycle: 1,
    source: 'COORDINATOR',
    guidanceNote: 'Clarify how the follow-up system will detect missed visits.',
    dueDate: '2026-12-10',
    status: 'OPEN',
    requestedBy: 'Innovation Coordinator',
    requestedAt: '2026-12-01T10:00:00.000Z',
    respondedAt: null,
    requestedChanges: ['Explain how a missed visit is identified.'],
  };
  delete versionHistoryBySubmission[IMPROVEMENT_ID];
  delete missingItemsBySubmission[informationCaseId];
});

afterEach(() => {
  const index = submissions.findIndex((item) => item.id === informationCaseId);
  if (index >= 0) submissions.splice(index, 1);
  delete missingItemsBySubmission[informationCaseId];
  delete documentsBySubmission[informationCaseId];
  vi.restoreAllMocks();
});

describe('RespondToRequestPage', () => {
  it('shows improvement guidance and appends a revised version without changing the prior version', async () => {
    const user = userEvent.setup();
    const originalPurpose = improvementCase.purpose;
    renderPage(IMPROVEMENT_ID);

    expect(await screen.findByText('Clarify how the follow-up system will detect missed visits.')).toBeInTheDocument();
    expect(screen.getByText('Explain how a missed visit is identified.')).toBeInTheDocument();
    expect(screen.getByText(/Due/)).toBeInTheDocument();
    expect(screen.getByText(originalPurpose, { selector: 'p' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /send back/i }));
    expect(await screen.findByText(/describe what you changed/i)).toBeInTheDocument();

    const purposeField = screen.getByLabelText('Purpose');
    await user.clear(purposeField);
    await user.type(purposeField, 'Identify missed visits and notify a community health worker.');
    await user.type(
      screen.getByPlaceholderText(/explain how this revision addresses/i),
      'Added missed-visit detection and a follow-up notification.',
    );
    await user.click(screen.getByRole('button', { name: /send back/i }));

    await screen.findByText('back on the case page');
    expect(improvementCase.stage).toBe('RESUBMITTED');
    expect(improvementCase.version).toBe(3);
    expect(versionHistoryBySubmission[IMPROVEMENT_ID]).toHaveLength(2);
    expect(versionHistoryBySubmission[IMPROVEMENT_ID][0].purpose).toBe(originalPurpose);
    expect(versionHistoryBySubmission[IMPROVEMENT_ID][1].purpose).toBe('Identify missed visits and notify a community health worker.');
    expect(versionHistoryBySubmission[IMPROVEMENT_ID][1].changeNote).toBe('Added missed-visit detection and a follow-up notification.');
  });

  it('shows missing-item reasons and due dates, uploads documents, and sends information back to Reception', async () => {
    const user = userEvent.setup();
    const infoCase = {
      id: informationCaseId,
      code: 'GEN-2026-101',
      category: 'general',
      title: 'Accessible audio notes',
      purpose: 'Make notes easier to access.',
      problemAddressed: 'Printed notes exclude some learners.',
      expectedResult: 'Accessible audio notes for students.',
      stage: 'AWAITING_INFORMATION',
      version: 1,
    };
    const informationRequest = {
      id: 'e2000000-0000-4000-8000-000000000011',
      kind: 'INFORMATION',
      label: 'Pilot locations',
      reason: 'Reception needs to understand the rollout.',
      message: 'Name the first locations.',
      dueAt: '2026-12-10T17:00:00.000Z',
      documentType: null,
      status: 'OPEN',
      requestedBy: 'Reception',
      requestedAt: '2026-12-01T10:00:00.000Z',
      resolvedBy: null,
      resolvedAt: null,
      resolutionNote: null,
    };
    const documentRequest = {
      ...informationRequest,
      id: 'e2000000-0000-4000-8000-000000000012',
      kind: 'DOCUMENT',
      label: 'Supporting evidence',
      reason: 'Attach a sample showing the proposed format.',
      message: 'Upload a sample audio note.',
      documentType: 'SUPPORTING_EVIDENCE',
    };
    submissions.push(infoCase);
    missingItemsBySubmission[informationCaseId] = [informationRequest, documentRequest];
    renderPage(informationCaseId);

    expect(await screen.findByText('Reception needs to understand the rollout.')).toBeInTheDocument();
    expect(screen.getByText('Name the first locations.')).toBeInTheDocument();
    expect(screen.getAllByText(/Due:/)).toHaveLength(2);

    const sample = new File(['sample audio'], 'sample-audio.txt', { type: 'text/plain' });
    await user.upload(screen.getByLabelText('File for Supporting evidence'), sample);
    await user.click(screen.getByRole('button', { name: /send back/i }));
    expect(await screen.findByText(/provide the information requested/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Your response'), 'The first trial will run at Makerere University.');
    await user.click(screen.getByRole('button', { name: /send back/i }));
    await screen.findByText('back on the case page');

    expect(infoCase.stage).toBe('SUBMITTED');
    expect(informationRequest.status).toBe('RESOLVED');
    expect(documentRequest.status).toBe('RESOLVED');
    expect(documentsBySubmission[informationCaseId][0].originalFilename).toBe('sample-audio.txt');
  });

  it('does not allow a response when there is no open improvement request', async () => {
    renderPage('IH-26031');

    expect(await screen.findByText('No improvement request is open on this brief right now.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /submit response/i })).toBeDisabled();
  });

  it('lets a submitter answer an awaiting-information request', async () => {
    const user = userEvent.setup();
    const informationCase = submissions.find((item) => item.stage === 'AWAITING_INFORMATION');
    const versionBefore = informationCase.version;
    renderPage(informationCase.id);

    expect(await screen.findByText('INFORMATION REQUEST')).toBeInTheDocument();
    expect(screen.getByText(/receiving team has asked for additional information/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Your reply/), 'I have added the missing project details.');
    await user.click(screen.getByRole('button', { name: /send reply to reception/i }));

    await screen.findByText('back on the case page');
    expect(informationCase.stage).toBe('SUBMITTED');
    expect(informationCase.lastReplyNote).toBe('I have added the missing project details.');
    expect(informationCase.version).toBe(versionBefore + 1);
  });
});
