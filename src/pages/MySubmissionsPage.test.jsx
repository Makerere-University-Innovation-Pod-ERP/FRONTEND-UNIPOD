import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError, backendApi } from '@/services/backend-api';
import { MySubmissionsPage } from './MySubmissionsPage';

afterEach(() => {
  vi.restoreAllMocks();
});

function renderPage(capabilities, result = {
    items: [],
    page: 0,
    size: 25,
    totalElements: 0,
    totalPages: 0,
  }) {
  vi.spyOn(backendApi, 'submitterSubmissions').mockResolvedValue(result);
  vi.spyOn(backendApi, 'submitterCapabilities').mockResolvedValue(capabilities);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <MySubmissionsPage token="test-token" onUnauthorized={vi.fn()} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('MySubmissionsPage account capabilities', () => {
  it('shows backend capabilities in an account-access tooltip', async () => {
    const user = userEvent.setup();
    renderPage({
      message: 'Your account can submit briefs.',
      modules: [
        { key: 'BRIEFS', label: 'Briefs', availability: 'AVAILABLE', reason: null },
        { key: 'SERVICE_REQUESTS', label: 'Service requests', availability: 'NOT_CONFIGURED', reason: 'Not enabled.' },
      ],
    });

    const trigger = await screen.findByRole('button', { name: 'Account access details' });
    await user.hover(trigger);
    const tooltip = await screen.findByRole('tooltip');
    expect(within(tooltip).getByText('ACCOUNT ACCESS')).toBeInTheDocument();
    expect(within(tooltip).getByText('Your account can submit briefs.')).toBeInTheDocument();
    expect(within(tooltip).getByText('Service requests')).toBeInTheDocument();
    expect(within(tooltip).queryByText('Briefs')).not.toBeInTheDocument();
  });

  it('shows an explicit error when the capabilities response is invalid', async () => {
    renderPage({ message: 'Incomplete response' });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The account capabilities response is invalid. Refresh the page or contact support.',
    );
    expect(screen.queryByRole('button', { name: 'Account access details' })).not.toBeInTheDocument();
  });

  it('shows only briefs and filters the table by reference', async () => {
    const user = userEvent.setup();
    renderPage(
      { message: 'You can manage your briefs.', modules: [] },
      {
        items: [
          {
            id: 'IH-26031',
            code: 'STU-2026-001',
            title: 'Smart Irrigation Monitoring System',
            category: 'student',
            stage: 'IN_REVIEW',
            receivedAt: '2026-10-08',
            updatedAt: '2026-10-17',
          },
          {
            id: 'IH-26029',
            code: 'STU-2026-002',
            title: 'Maternal Health Follow-up Platform',
            category: 'student',
            stage: 'IMPROVEMENT_REQUESTED',
            receivedAt: '2026-10-05',
            updatedAt: '2026-10-16',
          },
        ],
        page: 0,
        size: 25,
        totalElements: 2,
        totalPages: 1,
      },
    );

    expect(await screen.findByRole('table', { name: 'Brief submissions' })).toBeInTheDocument();
    expect(screen.getByText('2', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText('briefs in your workspace')).toBeInTheDocument();
    expect(screen.getByText('Maternal Health Follow-up Platform')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View brief: Maternal Health Follow-up Platform' }))
      .toHaveAttribute('href', '/submissions/IH-26029');
    expect(screen.getByRole('link', { name: 'Waiting on you — respond' }))
      .toHaveAttribute('href', '/submissions/IH-26029/respond');
    expect(screen.queryByRole('tablist', { name: 'My submissions sections' })).not.toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Search submissions' }), 'STU-2026-001');

    expect(screen.getByText('Smart Irrigation Monitoring System')).toBeInTheDocument();
    expect(screen.queryByText('Maternal Health Follow-up Platform')).not.toBeInTheDocument();

  });

  it('filters briefs with the status chips and flags the ones waiting on the submitter', async () => {
    const user = userEvent.setup();
    renderPage(
      { message: 'You can manage your briefs.', modules: [] },
      {
        items: [
          { id: 'a', code: 'STU-1', title: 'Reviewed brief', category: 'student', stage: 'IN_REVIEW', receivedAt: '2026-10-08', updatedAt: '2026-10-17' },
          { id: 'b', code: 'GEN-2', title: 'Needs reply brief', category: 'general', stage: 'AWAITING_INFORMATION', receivedAt: '2026-10-05', updatedAt: '2026-10-16' },
        ],
        page: 0, size: 25, totalElements: 2, totalPages: 1,
      },
    );

    const chips = await screen.findByRole('group', { name: 'Filter submissions' });
    expect(within(chips).getByRole('button', { name: /^all/i })).toHaveAttribute('aria-pressed', 'true');
    await user.click(within(chips).getByRole('button', { name: /needs your action/i }));
    expect(screen.getByText('Needs reply brief')).toBeInTheDocument();
    expect(screen.queryByText('Reviewed brief')).not.toBeInTheDocument();
    expect(screen.getByText('Needs reply brief').closest('tr')).toHaveAttribute('data-tone', 'amber');
  });

  it('confirms and deletes an owned draft from the table', async () => {
    const user = userEvent.setup();
    const draft = {
      id: 'draft-1',
      title: 'Unfinished solar dryer',
      category: 'general',
      stage: 'DRAFT',
      receivedAt: null,
      updatedAt: '2026-10-17',
    };
    const deleteDraft = vi.spyOn(backendApi, 'deleteSubmissionDraft').mockResolvedValue(undefined);
    renderPage(
      { message: 'You can manage your briefs.', modules: [] },
      { items: [draft], page: 0, size: 25, totalElements: 1, totalPages: 1 },
    );

    expect(await screen.findByRole('link', { name: 'View brief: Unfinished solar dryer' }))
      .toHaveAttribute('href', '/submissions/draft-1');
    await user.click(screen.getByRole('button', { name: 'Delete draft: Unfinished solar dryer' }));

    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByRole('heading', { name: 'Delete this draft?' })).toBeInTheDocument();
    expect(within(dialog).getByText(/permanently deleted/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/submitted briefs cannot be deleted/i)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Delete draft' }));

    expect(deleteDraft).toHaveBeenCalledWith('test-token', 'draft-1');
    expect(await screen.findByRole('status')).toHaveTextContent('Draft "Unfinished solar dryer" was deleted.');
    expect(await screen.findByText('No submissions yet')).toBeInTheDocument();
    expect(screen.getByText('0', { selector: 'strong' })).toBeInTheDocument();
  });

  it('keeps the draft and shows the backend reason when deletion is refused', async () => {
    const user = userEvent.setup();
    vi.spyOn(backendApi, 'deleteSubmissionDraft').mockRejectedValue(
      new ApiError('Only a draft submission can be deleted.', 409),
    );
    renderPage(
      { message: 'You can manage your briefs.', modules: [] },
      {
        items: [{
          id: 'IH-26041',
          code: null,
          title: 'Draft that moved on',
          category: 'general',
          stage: 'DRAFT',
          receivedAt: null,
          updatedAt: '2026-10-17',
        }],
        page: 0,
        size: 25,
        totalElements: 1,
        totalPages: 1,
      },
    );

    await user.click(await screen.findByRole('button', { name: 'Delete draft: Draft that moved on' }));
    const dialog = screen.getByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete draft' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Only a draft submission can be deleted.');
    // The open modal hides the table from the accessibility tree; the draft row must still be there.
    expect(screen.getByRole('link', { name: 'View brief: Draft that moved on', hidden: true })).toBeInTheDocument();
  });
});
