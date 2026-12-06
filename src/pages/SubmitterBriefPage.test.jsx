import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { getBrief, saveBrief } from '@/lib/brief';
import { backendApi } from '@/services/backend-api';
import { SubmitterBriefPage } from './SubmitterBriefPage';

const SESSION = { accessToken: 'test-token', subject: 'Student One', roles: ['ROLE_SUBMITTER'] };

function localBrief(overrides = {}) {
  return {
    submissionId: 'local-brief-2',
    type: 'student',
    title: 'Smart irrigation',
    purpose: 'Improve water efficiency',
    problemAddressed: 'Manual schedules waste water',
    departmentId: null,
    departmentName: null,
    documents: [],
    rules: {
      general: true,
      departmentId: null,
      departmentName: null,
      departmentRules: false,
      acceptedAt: new Date().toISOString(),
    },
    infoRequests: [{
      id: 'info-1',
      requestedBy: 'Reception',
      requestedAt: new Date().toISOString(),
      message: 'Please clarify the intended users.',
      items: [{ id: 'item-1', label: 'Name the user group', done: false }],
      status: 'OPEN',
      response: null,
      respondedAt: null,
      respondedBy: null,
    }],
    submittedAt: new Date().toISOString(),
    trackingReference: null,
    localOnly: true,
    ...overrides,
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/submissions/local-brief-2']}>
      <Routes>
        <Route
          path="/submissions/:id"
          element={<SubmitterBriefPage session={SESSION} onUnauthorized={vi.fn()} />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
});

describe('SubmitterBriefPage', () => {
  it('answers a local information request and stores the reply', async () => {
    const user = userEvent.setup();
    saveBrief(localBrief());
    renderPage();

    expect(screen.getByText(/stored in this browser only/i)).toBeInTheDocument();
    expect(screen.getByText('Please clarify the intended users.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Your reply'), 'Smallholder farmers in Wakiso.');
    await user.click(screen.getByRole('button', { name: /send reply/i }));

    expect(screen.getByText(/Smallholder farmers in Wakiso/)).toBeInTheDocument();
    expect(getBrief('local-brief-2')?.infoRequests[0].status).toBe('ANSWERED');
  });

  it('loads backend request details and links to the response form', async () => {
    vi.spyOn(backendApi, 'caseFile').mockResolvedValue({
      submission: {
        id: 'IH-26029',
        code: 'IH-26029',
        stage: 'AWAITING_INFORMATION',
        title: 'Campus solar map',
        category: 'student',
        purpose: 'Map solar potential',
        problemAddressed: 'No shared map exists',
        responsibleSectorName: null,
        studentNumber: null,
        programme: null,
        supervisor: null,
        receivedAt: null,
        updatedAt: null,
      },
      openRequests: [{
        id: 'request-1',
        kind: 'INFORMATION',
        label: 'Pilot locations',
        reason: 'Reception needs to understand the rollout.',
        message: 'Name the first locations.',
        dueAt: '2026-12-10T17:00:00.000Z',
        requestedBy: 'Martha Akello',
        status: 'OPEN',
      }],
      openRefinementRequest: null,
      documents: [],
    });

    render(
      <MemoryRouter initialEntries={['/submissions/IH-26029']}>
        <Routes>
          <Route
            path="/submissions/:id"
            element={<SubmitterBriefPage session={SESSION} onUnauthorized={vi.fn()} />}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Campus solar map')).toBeInTheDocument();
    expect(await screen.findByText('Reception needs to understand the rollout.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /respond and send back/i })).toHaveAttribute('href', '/submissions/IH-26029/respond');
    expect(backendApi.caseFile).toHaveBeenCalledWith('test-token', 'IH-26029', expect.any(AbortSignal));
  });

  it('shows project code, prior versions, safe activity, and downloadable documents', async () => {
    const user = userEvent.setup();
    const downloadDocument = vi.spyOn(backendApi, 'downloadDocument').mockResolvedValue(new Blob(['brief']));
    vi.spyOn(backendApi, 'caseFile').mockResolvedValue({
      reference: 'STU-2026-000001',
      submission: {
        id: 'IH-26030',
        code: 'STU-2026-000001',
        projectCode: 'PRJ-2026-004',
        briefVersion: 2,
        stage: 'CONFIRMED_AS_PROJECT',
        title: 'Campus solar map',
        category: 'student',
        purpose: 'Map solar potential',
        problemAddressed: 'No shared map exists',
        expectedResult: 'A public solar map',
        responsibleSectorName: null,
        studentNumber: null,
        programme: null,
        supervisor: null,
        receivedAt: '2026-11-01T10:00:00.000Z',
        updatedAt: '2026-11-05T10:00:00.000Z',
      },
      openRequests: [],
      openRefinementRequest: null,
      documents: [{
        id: 'document-1',
        name: 'Project brief',
        status: 'SUBMITTED',
        fileReference: 'stored-file-1',
        originalFilename: 'project-brief.pdf',
        version: 1,
        createdAt: '2026-11-01T10:00:00.000Z',
      }],
      versions: [{
        version: 1,
        title: 'Original solar map',
        purpose: 'Map solar sites',
        problemAddressed: 'No shared map exists',
        expectedResult: 'A map',
        changeNote: 'Initial submission',
        changedAt: '2026-10-30T10:00:00.000Z',
      }],
      activity: {
        availability: 'AVAILABLE',
        items: [{
          occurredAt: '2026-11-05T10:00:00.000Z',
          actor: 'Innovation Coordinator',
          action: 'PROJECT_CONFIRMED',
          summary: 'The brief was confirmed as a project.',
        }],
      },
      stageHistory: [{
        id: 'history-1',
        toStage: 'CONFIRMED_AS_PROJECT',
        changedBy: 'Innovation Coordinator',
        changedAt: '2026-11-05T10:00:00.000Z',
        note: 'Internal reviewer comment must not be shown.',
      }],
    });
    const createObjectURL = vi.fn(() => 'blob:project-brief');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(
      <MemoryRouter initialEntries={['/submissions/IH-26030']}>
        <Routes>
          <Route
            path="/submissions/:id"
            element={<SubmitterBriefPage session={SESSION} onUnauthorized={vi.fn()} />}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('PRJ-2026-004')).toBeInTheDocument();
    expect(screen.getByText('Original solar map')).toBeInTheDocument();
    expect(screen.getByText('The brief was confirmed as a project.')).toBeInTheDocument();
    expect(screen.queryByText('Internal reviewer comment must not be shown.')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Download project-brief.pdf' }));

    await waitFor(() => expect(downloadDocument).toHaveBeenCalledWith('test-token', 'IH-26030', 'document-1'));
    expect(createObjectURL).toHaveBeenCalled();
  });

  it('shows and submits a backend information-request reply on the brief page', async () => {
    const user = userEvent.setup();
    vi.spyOn(backendApi, 'submitterSubmissionDetail').mockResolvedValue({
      submission: {
        id: 'IH-26040',
        code: 'GEN-2026-014',
        stage: 'AWAITING_INFORMATION',
        title: 'Campus solar map',
        category: 'general',
        purpose: 'Map solar potential',
        problemAddressed: 'No shared map exists',
        informationRequestedNote: 'Please clarify which campus buildings are included.',
        responsibleSectorName: null,
        studentNumber: null,
        programme: null,
        supervisor: null,
        receivedAt: '2026-12-01',
        updatedAt: '2026-12-02',
      },
      documents: [],
    });
    const replySubmission = vi.spyOn(backendApi, 'replySubmission').mockResolvedValue({
      id: 'IH-26040',
      stage: 'SUBMITTED',
      informationRequestedNote: null,
      updatedAt: '2026-12-06',
    });

    render(
      <MemoryRouter initialEntries={['/submissions/IH-26040']}>
        <Routes>
          <Route
            path="/submissions/:id"
            element={<SubmitterBriefPage session={SESSION} onUnauthorized={vi.fn()} />}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Reply to this information request' })).toBeInTheDocument();
    expect(screen.getByText('Please clarify which campus buildings are included.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Your reply/), 'Include the main and satellite campuses.');
    await user.click(screen.getByRole('button', { name: /send reply to reception/i }));

    expect(replySubmission).toHaveBeenCalledWith('test-token', 'IH-26040', {
      note: 'Include the main and satellite campuses.',
    });
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Your reply was sent to reception. Your brief is back in the queue.',
    );
  });

  it('shows resubmitted briefs as awaiting coordinator review', async () => {
    vi.spyOn(backendApi, 'submitterSubmissionDetail').mockResolvedValue({
      submission: {
        id: 'IH-26030',
        code: 'IH-26030',
        stage: 'RESUBMITTED',
        title: 'Campus solar map',
        category: 'student',
        purpose: 'Map solar potential',
        problemAddressed: 'No shared map exists',
        responsibleSectorName: null,
        studentNumber: null,
        programme: null,
        supervisor: null,
        receivedAt: null,
        updatedAt: null,
      },
      documents: [],
    });

    render(
      <MemoryRouter initialEntries={['/submissions/IH-26030']}>
        <Routes>
          <Route
            path="/submissions/:id"
            element={<SubmitterBriefPage session={SESSION} onUnauthorized={vi.fn()} />}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Campus solar map')).toBeInTheDocument();
    expect(screen.getByText('Resubmitted', { selector: '.stage-pill' })).toBeInTheDocument();
    expect(screen.getByText('Awaiting coordinator')).toBeInTheDocument();
    expect(screen.getByText(/resubmitted brief is waiting for the Innovation Coordinator/i)).toBeInTheDocument();
    expect(screen.queryByText(/No action is needed right now/)).not.toBeInTheDocument();
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
