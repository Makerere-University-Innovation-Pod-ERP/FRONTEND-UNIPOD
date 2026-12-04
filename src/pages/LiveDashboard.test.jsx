import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { backendApi } from '@/services/backend-api';
import { LiveDashboard } from './LiveDashboard';

afterEach(() => {
  vi.restoreAllMocks();
});

function renderDashboard(props = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <LiveDashboard token="test-token" roles={[]} onUnauthorized={vi.fn()} {...props} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('LiveDashboard', () => {
  it('renders dashboard skeletons while the initial data is pending', async () => {
    let resolveDashboard;
    vi.spyOn(backendApi, 'dashboard').mockImplementation(() => new Promise((resolve) => {
      resolveDashboard = resolve;
    }));
    vi.spyOn(backendApi, 'submissions').mockResolvedValue({ items: [] });

    const { container } = renderDashboard();

    expect(screen.getByRole('status', { name: 'Loading dashboard' })).toBeInTheDocument();
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(20);
    expect(container.querySelector('.live-loading')).not.toBeInTheDocument();

    await act(async () => {
      resolveDashboard({
        totalSubmissions: 0,
        studentSubmissions: 0,
        generalSubmissions: 0,
        needsAttention: [],
      });
    });

    expect(screen.queryByRole('status', { name: 'Loading dashboard' })).not.toBeInTheDocument();
  });

  it('renders zero pipeline counts when the overview omits the stage breakdown', async () => {
    vi.spyOn(backendApi, 'dashboard').mockResolvedValue({
      totalSubmissions: 0,
      studentSubmissions: 0,
      generalSubmissions: 0,
      awaitingActionCount: 0,
      forwardedCount: 0,
      completedCount: 0,
      recentlyUpdatedCount: 0,
      awaitingReviewCount: 0,
      needsAttention: [],
    });
    vi.spyOn(backendApi, 'submissions').mockResolvedValue({ items: [] });

    const { container } = renderDashboard();

    expect(await screen.findByText('Pipeline at a glance')).toBeInTheDocument();
    expect([...container.querySelectorAll('.pipeline-tile b')].map((count) => count.textContent))
      .toEqual(Array(6).fill('0'));
  });

  it('uses the signed-in account full name from /me in the greeting', async () => {
    vi.spyOn(backendApi, 'me').mockResolvedValue({
      profile: { fullName: 'Daniel Kato' },
    });
    vi.spyOn(backendApi, 'dashboard').mockResolvedValue({
      totalSubmissions: 0,
      studentSubmissions: 0,
      generalSubmissions: 0,
      needsAttention: [],
    });
    vi.spyOn(backendApi, 'submissions').mockResolvedValue({ items: [] });

    renderDashboard({ subject: 'daniel.kato@unipod.test' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Good morning, Daniel Kato.' }))
      .toBeInTheDocument();
  });
});
