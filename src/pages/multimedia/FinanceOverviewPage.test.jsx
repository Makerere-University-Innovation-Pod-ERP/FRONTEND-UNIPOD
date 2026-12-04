import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { API_BASE_URL } from '@/services/api-client';
import { server } from '@/mocks/server';
import { financeOverviewApi } from '@/services/overview';
import { backendApi } from '@/services/backend-api';
import { initialFinanceOverview } from '@/mocks/fixtures/overview';
import { FinanceOverviewPage } from './FinanceOverviewPage';

function renderPage(props = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <FinanceOverviewPage token="mock-token" {...props} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('FinanceOverviewPage', () => {
  beforeEach(() => {
    server.use(
      http.get(`${API_BASE_URL}/finance/overview`, () => HttpResponse.json(initialFinanceOverview)),
    );
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders page eyebrow, greeting, and subtitle matching the design', async () => {
    renderPage();

    expect(await screen.findByText('FINANCE OFFICER')).toBeInTheDocument();
    const heading = screen.getByRole('heading', { level: 1, name: /good morning, daniel\./i });
    expect(heading.closest('.finance-overview-hero')).toBeInTheDocument();
    expect(heading.closest('.finance-overview-hero').querySelector('.finance-overview-hero-art'))
      .toHaveAttribute('aria-hidden', 'true');
    expect(
      screen.getByText(/here's what's moving across the innovation pipeline and unipod operations today\./i),
    ).toBeInTheDocument();
  });

  it('replaces the greeting name with the signed-in account full name from /me', async () => {
    vi.spyOn(backendApi, 'me').mockResolvedValue({
      profile: { fullName: 'Daniel Kato' },
    });
    renderPage();

    expect(
      await screen.findByRole('heading', { level: 1, name: /good morning, daniel kato\./i }),
    ).toBeInTheDocument();
  });

  it('omits an email address from the greeting when no profile name is available', async () => {
    vi.spyOn(backendApi, 'me').mockResolvedValue({});
    vi.spyOn(financeOverviewApi, 'getOverview').mockResolvedValue({
      ...initialFinanceOverview,
      greeting: 'Good afternoon, user@example.test.',
    });
    renderPage();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Good afternoon.' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/@/)).not.toBeInTheDocument();
  });

  it('renders all 5 KPI metric cards with correct values and subtexts', async () => {
    renderPage();

    // Card 1
    expect(await screen.findByText('TOTAL SUBMISSIONS')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('4 student · 6 public')).toBeInTheDocument();

    // Card 2
    expect(screen.getByText('AWAITING REVIEW')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('Fact-finding + forwarded')).toBeInTheDocument();

    // Card 3
    expect(screen.getAllByText('REFINEMENT REQUESTED').length).toBe(2);
    expect(screen.getByText('Constructive next steps open')).toBeInTheDocument();

    // Card 4
    expect(screen.getByText('EQUIPMENT UNDER REPAIR')).toBeInTheDocument();
    expect(screen.getByText('Needs maintenance follow-up')).toBeInTheDocument();

    // Card 5
    expect(screen.getByText('BOOKINGS TODAY')).toBeInTheDocument();
    expect(screen.getByText('3 facilities free now')).toBeInTheDocument();
  });

  it('renders pipeline at a glance and needs attention items', async () => {
    renderPage();

    // Pipeline at a glance
    expect(await screen.findByText('Pipeline at a glance')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /open reports/i })).toBeInTheDocument();
    expect(screen.getByText('SUBMITTED')).toBeInTheDocument();
    expect(screen.getByText('FACT-FINDING')).toBeInTheDocument();
    expect(screen.getByText('UNDER REVIEW')).toBeInTheDocument();
    // Also rendered by the metric card above (Card 3) — same label text, two places on the page.
    expect(screen.getAllByText('REFINEMENT REQUESTED').length).toBe(2);

    // Needs attention
    expect(screen.getByText('Needs attention')).toBeInTheDocument();
    expect(screen.getByText(/5 items with an open next step/i)).toBeInTheDocument();
    expect(screen.getByText('Community Waste-to-Energy Initiative')).toBeInTheDocument();
    expect(screen.getByText('Maternal Health Follow-up Platform')).toBeInTheDocument();
    expect(screen.getAllByText('Solar-Powered Cold Storage').length).toBe(2);
    expect(screen.getByText('Accessible Market Price Bulletin')).toBeInTheDocument();
    expect(screen.getByText('Inclusive Learning Audio Notes')).toBeInTheDocument();
  });

  it('renders income, facilities right now, and recent activities', async () => {
    renderPage();

    // Income
    expect(await screen.findByRole('heading', { level: 2, name: 'Income this month' })).toBeInTheDocument();
    expect(screen.getByText('UGX 1.62M')).toBeInTheDocument();
    expect(screen.getByText('4 invoices verified, 1 awaiting bank evidence')).toBeInTheDocument();

    // Facilities
    expect(screen.getByText('Facilities right now')).toBeInTheDocument();
    expect(screen.getByText('Textile Workshop')).toBeInTheDocument();
    expect(screen.getByText('Telecoms Lab')).toBeInTheDocument();
    expect(screen.getByText('CNC & Carpentry Bay')).toBeInTheDocument();
    expect(screen.getByText('Multimedia Studio A')).toBeInTheDocument();

    // Recent activity
    expect(screen.getByText('Recent activity')).toBeInTheDocument();
    expect(screen.getByText('Dr. Miriam Nsubuga')).toBeInTheDocument();
    expect(screen.getByText('Martha Akello')).toBeInTheDocument();
    expect(screen.getByText('Amina Ssemanda')).toBeInTheDocument();
  });

  it('scales raw income values to keep chart bars within the chart height', async () => {
    vi.spyOn(financeOverviewApi, 'getOverview').mockResolvedValue({
      ...initialFinanceOverview,
      income: {
        ...initialFinanceOverview.income,
        bars: [
          { label: 'W1', value: 0, color: '#1b5e43' },
          { label: 'W4', value: 65000, color: '#1b5e43' },
          { label: 'W5', value: 75000, color: '#1b5e43' },
        ],
      },
    });

    renderPage();

    const firstBar = await screen.findByTitle('W4: 65,000 volume');
    const secondBar = screen.getByTitle('W5: 75,000 volume');
    expect(screen.getByTitle('W1: 0 volume').querySelector('.finance-income-bar'))
      .toHaveClass('finance-income-bar--empty');
    expect(parseFloat(firstBar.querySelector('.finance-income-bar').style.height)).toBeCloseTo(86.67, 1);
    expect(parseFloat(secondBar.querySelector('.finance-income-bar').style.height)).toBe(100);
  });

  it('shows a retry action when the overview request fails', async () => {
    vi.spyOn(financeOverviewApi, 'getOverview').mockRejectedValueOnce(new Error('network down'));
    renderPage();

    expect(await screen.findByRole('button', { name: /retry/i })).toBeInTheDocument();
    expect(screen.getByText('network down')).toBeInTheDocument();
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});
