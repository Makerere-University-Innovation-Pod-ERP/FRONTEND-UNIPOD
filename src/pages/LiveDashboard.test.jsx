import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { backendApi } from '@/services/backend-api';
import { bookingsApi } from '@/services/bookings';
import { reportsApi } from '@/services/reports';
import { LiveDashboard } from './LiveDashboard';

afterEach(() => {
  vi.restoreAllMocks();
});

const dashboardOverview = {
  totalBriefs: 12,
  waitingForReview: 4,
  needingImprovement: 2,
  completedThisMonth: 3,
  pipeline: {
    INTAKE: 3,
    FORWARDED: 2,
    UNDER_REVIEW: 4,
    REFINEMENT_REQUESTED: 2,
    FURTHER_HANDLING: 1,
    COMPLETED: 0,
  },
  needsAttention: [{
    id: '11111111-1111-1111-1111-111111111111',
    code: 'BRI-2026-0012',
    title: 'Community Water Sensor',
    stage: 'IN_REVIEW',
    reason: 'Review in progress',
    updatedAt: '2026-11-10T09:00:00Z',
  }],
  overdueEquipmentReturns: {
    availability: 'AVAILABLE',
    reason: null,
    overdueCount: 1,
  },
  recentActivity: {
    availability: 'AVAILABLE',
    reason: null,
    items: [{
      occurredAt: '2026-11-27T16:40:00Z',
      actor: 'Grace Namuli',
      action: 'recorded a review for',
      summary: 'Solar Storage',
    }],
  },
};

const incomeTrend = {
  weeks: 12,
  totalUgx: 250000,
  series: Array.from({ length: 12 }, (_, index) => ({
    weekStart: `2026-11-${String(index + 1).padStart(2, '0')}`,
    incomeUgx: index === 11 ? 250000 : 0,
  })),
};

const facilities = [
  {
    id: 'facility-a',
    name: 'Multimedia Studio A',
    location: 'Block B',
    capacity: 20,
    status: 'AVAILABLE',
    department: null,
    requiresSafetyPass: false,
  },
  {
    id: 'facility-b',
    name: 'Telecoms Lab',
    location: 'Block C',
    capacity: 25,
    status: 'AVAILABLE',
    department: null,
    requiresSafetyPass: false,
  },
];

const bookingsPage = {
  items: [{
    id: 'booking-a',
    reference: 'BKG-001',
    facilityId: 'facility-a',
    facilityName: 'Multimedia Studio A',
    purpose: 'Podcast recording',
    startsAt: '2026-11-27T10:00:00Z',
    endsAt: '2026-11-27T12:00:00Z',
    attendees: 4,
    status: 'APPROVED',
    createdAt: '2026-11-20T10:00:00Z',
  }],
  page: 0,
  size: 100,
  totalElements: 1,
  totalPages: 1,
};

function mockSupportingData() {
  vi.spyOn(backendApi, 'me').mockResolvedValue({
    profile: { fullName: 'Alice Johnson' },
  });
  vi.spyOn(reportsApi, 'studentVsPublic').mockResolvedValue({
    student: 7,
    general: 5,
    serviceRequests: 0,
    total: 12,
  });
  vi.spyOn(reportsApi, 'incomeTrend').mockResolvedValue(incomeTrend);
  vi.spyOn(bookingsApi, 'facilities').mockResolvedValue(facilities);
  vi.spyOn(bookingsApi, 'list').mockResolvedValue(bookingsPage);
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
        <LiveDashboard token="test-token" subject="Alice" roles={[]} onUnauthorized={vi.fn()} {...props} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function metricCard(label) {
  const metrics = screen.getByRole('region', { name: 'Key Performance Indicators' });
  return within(metrics).getByText(label).closest('article');
}

describe('LiveDashboard', () => {
  it('renders the full dashboard layout while the initial data is pending', async () => {
    let resolveDashboard;
    vi.spyOn(backendApi, 'dashboard').mockImplementation(() => new Promise((resolve) => {
      resolveDashboard = resolve;
    }));
    mockSupportingData();

    const { container } = renderDashboard();

    expect(screen.getByRole('status', { name: 'Loading dashboard' })).toBeInTheDocument();
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(20);

    await act(async () => {
      resolveDashboard(dashboardOverview);
    });

    await waitFor(() => {
      expect(screen.queryByRole('status', { name: 'Loading dashboard' })).not.toBeInTheDocument();
    });
  });

  it('renders zero pipeline counts when the overview omits the stage breakdown', async () => {
    vi.spyOn(backendApi, 'dashboard').mockResolvedValue({
      totalBriefs: 0,
      waitingForReview: 0,
      needingImprovement: 0,
      completedThisMonth: 0,
      pipeline: {},
      needsAttention: [],
      overdueEquipmentReturns: {
        availability: 'NOT_CONFIGURED',
        reason: 'Fidel equipment returns integration is not configured.',
        overdueCount: null,
      },
      recentActivity: {
        availability: 'NOT_CONFIGURED',
        reason: 'David audit integration is not configured.',
        items: [],
      },
    });
    mockSupportingData();

    const { container } = renderDashboard();

    expect(await screen.findByText('Pipeline at a glance')).toBeInTheDocument();
    await waitFor(() => {
      expect([...container.querySelectorAll('.pipeline-tile b')].map((count) => count.textContent))
        .toEqual(Array(6).fill('0'));
    });
  });

  it('renders live backend dashboard, report, finance, facility and activity data', async () => {
    vi.spyOn(backendApi, 'dashboard').mockResolvedValue(dashboardOverview);
    mockSupportingData();

    const { container } = renderDashboard();

    expect(await screen.findByRole('heading', { name: /good morning, alice/i })).toBeInTheDocument();
    expect(within(metricCard('Total submissions')).getByText('12')).toBeInTheDocument();
    expect(within(metricCard('Awaiting review')).getByText('4')).toBeInTheDocument();
    expect(within(metricCard('Improvement requested')).getByText('2')).toBeInTheDocument();
    expect(within(metricCard('Completed this month')).getByText('3')).toBeInTheDocument();
    expect(within(metricCard('Bookings today')).getByText('1')).toBeInTheDocument();

    expect([...container.querySelectorAll('.pipeline-tile b')].map((count) => count.textContent))
      .toEqual(['3', '2', '4', '2', '1', '0']);
    expect(screen.getByText('7 student projects')).toBeInTheDocument();
    expect(screen.getByText('5 general innovations')).toBeInTheDocument();

    expect(screen.getByText('Community Water Sensor')).toBeInTheDocument();
    expect(screen.getByText('Review in progress')).toBeInTheDocument();

    expect(screen.getByText('UGX 250,000')).toBeInTheDocument();
    expect(screen.getByText('12 weeks of verified payments')).toBeInTheDocument();
    expect(screen.getByRole('img', {
      name: 'Confirmed income for the last 12 weeks: UGX 250,000',
    }).querySelectorAll('.overview-income-bar')).toHaveLength(12);

    expect(screen.getByText('Multimedia Studio A')).toBeInTheDocument();
    expect(screen.getByText('1 booking')).toBeInTheDocument();
    expect(screen.getByText('Telecoms Lab')).toBeInTheDocument();

    expect(screen.getByText('Grace Namuli')).toBeInTheDocument();
    expect(screen.getByText('recorded a review for')).toBeInTheDocument();
    expect(screen.getByText('Solar Storage')).toBeInTheDocument();

    const equipmentRow = screen.getByText('Overdue equipment returns').parentElement;
    expect(within(equipmentRow).getByText('1')).toBeInTheDocument();
  });

  it('uses the signed-in account full name from /me in the greeting', async () => {
    mockSupportingData();
    vi.spyOn(backendApi, 'me').mockResolvedValue({
      profile: { fullName: 'Daniel Kato' },
    });
    vi.spyOn(backendApi, 'dashboard').mockResolvedValue({
      ...dashboardOverview,
      needsAttention: [],
    });

    renderDashboard({ subject: 'daniel.kato@unipod.test' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Good morning, Daniel Kato.' }))
      .toBeInTheDocument();
  });
});
