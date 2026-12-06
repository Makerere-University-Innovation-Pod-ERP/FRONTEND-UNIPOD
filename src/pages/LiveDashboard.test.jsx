import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { backendApi } from '@/services/backend-api';
import { bookingsApi } from '@/services/bookings';
import { equipmentApi } from '@/services/equipment';
import { LiveDashboard } from './LiveDashboard';

afterEach(() => {
  vi.restoreAllMocks();
});

function mockOperations({
  equipment = [],
  facilities = [],
  bookings = {},
} = {}) {
  vi.spyOn(equipmentApi, 'list').mockResolvedValue(equipment);
  vi.spyOn(bookingsApi, 'facilities').mockResolvedValue(facilities);
  vi.spyOn(bookingsApi, 'list').mockImplementation(({ status }) => Promise.resolve({
    items: [],
    totalElements: bookings[status] ?? 0,
    totalPages: 0,
    page: 0,
    size: 1,
  }));
}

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
    vi.spyOn(backendApi, 'submissions').mockResolvedValue({ items: [], totalElements: 0 });
    mockOperations();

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
    vi.spyOn(backendApi, 'submissions').mockResolvedValue({ items: [], totalElements: 0 });
    mockOperations();

    const { container } = renderDashboard();

    expect(await screen.findByText('Pipeline at a glance')).toBeInTheDocument();
    expect([...container.querySelectorAll('.pipeline-tile b')].map((count) => count.textContent))
      .toEqual(Array(6).fill('0'));
  });

  it('renders pipeline and project type counts from filtered submissions', async () => {
    vi.spyOn(backendApi, 'dashboard').mockResolvedValue({
      totalBriefs: 253,
      waitingForReview: 7,
      needingImprovement: 8,
      needsAttention: [],
    });
    const stageCounts = {
      SUBMITTED: 2,
      IN_FACT_FINDING: 1,
      READY_FOR_REVIEW: 3,
      IN_REVIEW: 1,
      IMPROVEMENT_REQUESTED: 2,
      COMPLETED: 1,
    };
    vi.spyOn(backendApi, 'submissions').mockImplementation((_token, filters) => Promise.resolve({
      items: [],
      totalElements: filters.stage ? stageCounts[filters.stage] : filters.category === 'student' ? 82 : 171,
    }));
    vi.spyOn(equipmentApi, 'list').mockResolvedValue([
      { state: 'FAULTY' },
      { state: 'AVAILABLE' },
      { state: 'UNDER_MAINTENANCE' },
    ]);
    vi.spyOn(bookingsApi, 'facilities').mockResolvedValue([
      { status: 'AVAILABLE' },
      { status: 'BOOKED' },
      { status: 'AVAILABLE' },
    ]);
    vi.spyOn(bookingsApi, 'list').mockImplementation(({ status }) => Promise.resolve({
      items: [],
      totalElements: { PENDING: 1, APPROVED: 2, CHECKED_IN: 1, OUT: 0 }[status],
      totalPages: 1,
      page: 0,
      size: 1,
    }));

    const { container } = renderDashboard();

    expect(await screen.findByText('Pipeline at a glance')).toBeInTheDocument();
    expect([...container.querySelectorAll('.pipeline-tile b')].map((count) => count.textContent))
      .toEqual(['2', '1', '3', '1', '2', '1']);
    expect(await screen.findByText('82 student projects')).toBeInTheDocument();
    expect(screen.getByText('171 general innovations')).toBeInTheDocument();
    expect([...container.querySelectorAll('.overview-metric-card strong')].map((value) => value.textContent))
      .toEqual(['253', '7', '8', '2', '4']);
    expect(screen.getByText('2 facilities free now')).toBeInTheDocument();
  });

  it('renders only the needs-attention items returned by the backend', async () => {
    vi.spyOn(backendApi, 'dashboard').mockResolvedValue({
      needsAttention: [
        { id: 'server-item-1', title: 'Backend submission', reason: 'Awaiting intake review' },
      ],
    });
    vi.spyOn(backendApi, 'submissions').mockResolvedValue({ items: [], totalElements: 0 });
    mockOperations();

    renderDashboard();

    expect(await screen.findByText('Backend submission')).toBeInTheDocument();
    expect(screen.getByText('Awaiting intake review')).toBeInTheDocument();
    expect(screen.getByText('1 item with an open next step')).toBeInTheDocument();
    expect(screen.queryByText('Community Waste-to-Energy Initiative')).not.toBeInTheDocument();
  });

  it('shows an empty state when the backend returns no needs-attention items', async () => {
    vi.spyOn(backendApi, 'dashboard').mockResolvedValue({ needsAttention: [] });
    vi.spyOn(backendApi, 'submissions').mockResolvedValue({ items: [], totalElements: 0 });
    mockOperations();

    renderDashboard();

    expect(await screen.findByText('0 items with an open next step')).toBeInTheDocument();
    expect(screen.getByText('No items currently need attention.')).toBeInTheDocument();
    expect(screen.queryByText('Community Waste-to-Energy Initiative')).not.toBeInTheDocument();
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
