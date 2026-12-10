import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CoordinatorImprovementsPage } from './CoordinatorImprovementsPage';
import { coordinatorBriefs } from '@/mocks/fixtures/coordinator';
import { coordinatorApi } from '@/services/coordinator';

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/coordinator/improvements']}>
        <CoordinatorImprovementsPage token="test-token" onUnauthorized={vi.fn()} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('CoordinatorImprovementsPage', () => {
  beforeEach(() => {
    window.localStorage.setItem('coordinator-improvements-guide-dismissed', 'true');
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 10, 13, 9, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('lists refinement cases with state, cycle and deadline', async () => {
    renderPage();
    expect(screen.getByRole('region', { name: /ideas being improved/i })).toHaveClass('inbox-hero', 'coordinator-hero');
    expect(await screen.findByText('Maternal Health Follow-up Platform')).toBeInTheDocument();
    expect(screen.getByText('Inclusive Learning Audio Notes')).toBeInTheDocument();
    expect(screen.getAllByText('Waiting for submitter')).toHaveLength(2);
    expect(screen.getAllByText('Refinement cycle')).toHaveLength(2);
    expect(screen.getByText('IH-26029 · STU-2026-002')).toBeInTheDocument();
    expect(screen.getByText(/Oct\s+30,?\s+2026|30\s+Oct\s+2026/)).toBeInTheDocument();
    expect(screen.getByText('v2')).toBeInTheDocument();
  });

  it('shows overdue and within-deadline chips against the local calendar', async () => {
    renderPage();
    expect(await screen.findByText('Overdue by 14 days')).toBeInTheDocument();
    expect(screen.getByText('Due in 7 days')).toBeInTheDocument();
  });

  it('counts the queue, overdue and due-soon metrics', async () => {
    renderPage();
    expect(await screen.findByText('In this queue')).toBeInTheDocument();
    expect(screen.getByText('2 of 2 cases')).toBeInTheDocument();
  });

  it('filters to overdue cases only', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await screen.findByText('Maternal Health Follow-up Platform');
    await user.click(screen.getByRole('button', { name: 'Overdue' }));
    expect(screen.getByText('Maternal Health Follow-up Platform')).toBeInTheDocument();
    expect(screen.queryByText('Inclusive Learning Audio Notes')).not.toBeInTheDocument();
    expect(screen.getByText('1 of 2 cases')).toBeInTheDocument();
  });

  it('filters to cases within deadline only', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await screen.findByText('Maternal Health Follow-up Platform');
    await user.click(screen.getByRole('button', { name: 'Within deadline' }));
    expect(screen.getByText('Inclusive Learning Audio Notes')).toBeInTheDocument();
    expect(screen.queryByText('Maternal Health Follow-up Platform')).not.toBeInTheDocument();
  });

  it('uses the displayed deadline filter for the overdue metric, not the API counter', async () => {
    const queue = vi.spyOn(coordinatorApi, 'refinementQueue').mockResolvedValueOnce({
      items: [{
        id: 'ready-overdue',
        code: 'GEN-2026-099',
        title: 'Ready revision past its deadline',
        dueDate: '2026-11-12',
        state: 'READY_TO_ACCEPT',
        overdue: true,
        cycle: 1,
        versions: 2,
        latestRevisionId: 2,
      }],
      counters: { overdue: 0, readyToAccept: 1 },
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    try {
      renderPage();
      await screen.findByText('Ready revision past its deadline');
      expect(screen.getByText('1 ready to accept · 1 overdue')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Overdue' }));
      expect(screen.getByText('1 of 1 case')).toBeInTheDocument();
    } finally {
      queue.mockRestore();
    }
  });

  it('searches by title and by reference', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    const box = await screen.findByLabelText('Search by title or reference');
    await user.type(box, 'audio');
    expect(screen.getByText('Inclusive Learning Audio Notes')).toBeInTheDocument();
    expect(screen.queryByText('Maternal Health Follow-up Platform')).not.toBeInTheDocument();
    await user.clear(box);
    await user.type(box, 'STU-2026-002');
    expect(screen.getByText('Maternal Health Follow-up Platform')).toBeInTheDocument();
  });

  it('offers a way out of an empty search result', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    const box = await screen.findByLabelText('Search by title or reference');
    await user.type(box, 'zzzz');
    expect(screen.getByText('No cases match this search or filter.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /clear search and filters/i }));
    expect(screen.getByText('Maternal Health Follow-up Platform')).toBeInTheDocument();
  });

  it('links each case to its refinement request', async () => {
    renderPage();
    const links = await screen.findAllByRole('link', { name: /open request/i });
    expect(links[0]).toHaveAttribute('href', expect.stringContaining('/coordinator/briefs/'));
    expect(links).toHaveLength(2);
  });

  it('accepts a submitted revision from the queue', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const brief = coordinatorBriefs['IH-26029'];
    const previousStage = brief.stage;
    brief.stage = 'RESUBMITTED';
    try {
      renderPage();
      await screen.findByText('Maternal Health Follow-up Platform');
      await user.click(screen.getByRole('button', { name: /accept revision/i }));
      expect(await screen.findByText('Inclusive Learning Audio Notes')).toBeInTheDocument();
      expect(screen.queryByText('Maternal Health Follow-up Platform')).not.toBeInTheDocument();
    } finally {
      brief.stage = previousStage;
    }
  });

  it('is read-only — no form controls beyond search and filters', async () => {
    renderPage();
    await screen.findByText('Maternal Health Follow-up Platform');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument();
  });
});
