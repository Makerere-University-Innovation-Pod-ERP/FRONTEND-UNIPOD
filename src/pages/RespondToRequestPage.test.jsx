import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { RespondToRequestPage } from './RespondToRequestPage';
import { submissions } from '@/mocks/fixtures/submissions';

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

describe('RespondToRequestPage', () => {
  it('shows the before/after comparison and bumps the version on submit', async () => {
    const user = userEvent.setup();
    const refinementCase = submissions.find((item) => item.stage === 'IMPROVEMENT_REQUESTED');
    const versionBefore = refinementCase.version;
    renderPage(refinementCase.id);

    const beforeHeading = await screen.findByText('BEFORE');
    const beforeSection = within(beforeHeading.closest('div'));
    expect(beforeSection.getByText(refinementCase.previousVersionSnapshot.purpose)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /submit response/i }));
    expect(await screen.findByText(/describe what you changed/i)).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText(/summarize how you addressed/i), 'Clarified the follow-up detection method.');
    await user.click(screen.getByRole('button', { name: /submit response/i }));

    await screen.findByText('back on the case page');
    expect(refinementCase.stage).toBe('RESUBMITTED');
    expect(refinementCase.version).toBe(versionBefore + 1);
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
