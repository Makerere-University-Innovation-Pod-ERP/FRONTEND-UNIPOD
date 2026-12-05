import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { reportsApi } from '@/services/reports';
import { ReportsAnalyticsPage } from './ReportsAnalyticsPage';

afterEach(() => {
  vi.restoreAllMocks();
});

function renderPage(data) {
  vi.spyOn(reportsApi, 'getOverview').mockResolvedValue(data);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ReportsAnalyticsPage token="test-token" />
    </QueryClientProvider>,
  );
}

const populatedReports = {
  stages: {
    total: 10,
    drafts: 0,
    byStage: {
      SUBMITTED: 1,
      AWAITING_INFORMATION: 2,
      READY_FOR_REVIEW: 1,
      IN_REVIEW: 1,
      IMPROVEMENT_REQUESTED: 1,
      CONFIRMED_AS_PROJECT: 3,
      COMPLETED: 1,
    },
  },
  split: { student: 4, general: 5, serviceRequests: 1, total: 10 },
  completion: {
    submitted: 10,
    completed: 1,
    closed: 1,
    completionRate: 0.1,
    closedRate: 0.1,
  },
  income: {
    weeks: 12,
    totalUgx: 250000,
    series: Array.from({ length: 12 }, (_, index) => ({
      weekStart: `2026-11-${String(index + 1).padStart(2, '0')}`,
      incomeUgx: index === 11 ? 250000 : 0,
    })),
  },
  workload: {
    departments: [{
      departmentId: '11111111-1111-1111-1111-111111111111',
      departmentName: 'Telecoms',
      openCases: 2,
      openInvoices: 1,
    }],
  },
};

const emptyReports = {
  stages: { total: 0, drafts: 0, byStage: {} },
  split: { student: 0, general: 0, serviceRequests: 0, total: 0 },
  completion: {
    submitted: 0,
    completed: 0,
    closed: 0,
    completionRate: 0,
    closedRate: 0,
  },
  income: {
    weeks: 12,
    totalUgx: 0,
    series: Array.from({ length: 12 }, (_, index) => ({
      weekStart: `2026-11-${String(index + 1).padStart(2, '0')}`,
      incomeUgx: 0,
    })),
  },
  workload: { departments: [] },
};

describe('ReportsAnalyticsPage', () => {
  it('renders report stage, category, completion, income, and workload data', async () => {
    renderPage(populatedReports);

    expect(await screen.findByRole('heading', { name: 'Reports & Analytics' })).toBeInTheDocument();
    const metrics = screen.getByRole('region', { name: 'Submission metrics' });
    expect(within(metrics).getByText('Active submissions')).toBeInTheDocument();
    expect(within(metrics).getByText('9')).toBeInTheDocument();
    expect(within(metrics).getByText('Awaiting action')).toBeInTheDocument();
    expect(within(metrics).getByText('3')).toBeInTheDocument();
    expect(within(metrics).getByText('Awaiting review')).toBeInTheDocument();
    expect(within(metrics).getByText('2')).toBeInTheDocument();
    expect(within(metrics).getByText('Improvement requested')).toBeInTheDocument();
    expect(within(metrics).getByText('1')).toBeInTheDocument();

    const stages = screen.getByRole('region', { name: 'Submissions by stage' });
    expect(within(stages).getByText('Submitted')).toBeInTheDocument();
    expect(within(stages).getByText('Awaiting Information')).toBeInTheDocument();
    expect(within(stages).getByText('Completed')).toBeInTheDocument();
    expect(within(stages).getByText('Confirmed As Project')).toBeInTheDocument();

    expect(screen.getByRole('img', {
      name: /4 student projects, 5 general innovations, 1 service request/i,
    })).toBeInTheDocument();
    expect(screen.getByText('10%')).toBeInTheDocument();
    expect(screen.getByText(/1 of 10 submissions completed/)).toBeInTheDocument();
    expect(screen.getByText('UGX 250,000')).toBeInTheDocument();
    expect(screen.getByRole('img', {
      name: /Confirmed income for the last 12 weeks: UGX 250,000/i,
    })).toBeInTheDocument();
    expect(screen.getByText('Telecoms')).toBeInTheDocument();
    expect(screen.getByText('2 open cases')).toBeInTheDocument();
    expect(screen.getByText('1 open invoice')).toBeInTheDocument();
  });

  it('shows empty report states when there is no submission or payment data', async () => {
    renderPage(emptyReports);

    expect(await screen.findByText('No submissions have been recorded yet.')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Completion rate' })).getByText('0%')).toBeInTheDocument();
    expect(screen.getByText('No confirmed payments in the last 12 weeks.')).toBeInTheDocument();
    expect(screen.getByText('No active departments have open work.')).toBeInTheDocument();
  });
});
