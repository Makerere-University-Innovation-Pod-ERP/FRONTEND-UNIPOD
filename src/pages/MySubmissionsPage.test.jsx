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
    expect(screen.queryByRole('tablist', { name: 'My submissions sections' })).not.toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Search submissions' }), 'STU-2026-001');

    expect(screen.getByText('Smart Irrigation Monitoring System')).toBeInTheDocument();
    expect(screen.queryByText('Maternal Health Follow-up Platform')).not.toBeInTheDocument();

  });

  it('deletes a draft only after confirmation and removes it from the list', async () => {
    const user = userEvent.setup();
    const deleteDraft = vi.spyOn(backendApi, 'deleteSubmissionDraft').mockResolvedValue(undefined);
    renderPage(
      { message: 'You can manage your briefs.', modules: [] },
      {
        items: [{
          id: 'IH-26040',
          code: null,
          title: 'Solar Cold Storage',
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

    await user.click(await screen.findByRole('button', { name: 'Delete draft: Solar Cold Storage' }));

    expect(screen.getByRole('group', { name: /delete draft solar cold storage/i })).toBeInTheDocument();
    expect(deleteDraft).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Delete' }));

    expect(deleteDraft).toHaveBeenCalledWith('test-token', 'IH-26040');
    expect(await screen.findByRole('status')).toHaveTextContent('Draft "Solar Cold Storage" was deleted.');
    expect(screen.queryByText('Solar Cold Storage')).not.toBeInTheDocument();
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
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Only a draft submission can be deleted.');
    expect(screen.getByText('Draft that moved on')).toBeInTheDocument();
  });
});
