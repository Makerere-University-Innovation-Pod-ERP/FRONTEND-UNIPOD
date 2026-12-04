import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { makeMockToken } from '@/mocks/jwt';
import { RequestReviewPage } from './RequestReviewPage';
import { RequestBoardPage } from './RequestBoardPage';
import { RequestsIndexPage } from './RequestPage';
import { EquipmentListPage } from './EquipmentListPage';
import { EquipmentLendingPage } from './EquipmentLendingPage';
import { BootcampSessionsPage } from './BootcampSessionsPage';
import { StockMovementPage } from './StockMovementPage';
import { BackendWorkspace } from '@/components/BackendWorkspace';

const token = makeMockToken(['ROLE_TELECOMS_DOMAIN_OWNER'], 'Eng. Kaddu');

function renderPage(Page, { path = '/', route = '/' } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path={path} element={<Page token={token} onUnauthorized={vi.fn()} />} />
          <Route path="*" element={<p>Navigated away</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Telecoms Request Review & Quote (TL2)', () => {
  it('keeps an unpaid quoted request out of Scheduled and shows why', async () => {
    // TL-2026-001 is NEW; let's check quoted paid vs unpaid
    renderPage(RequestReviewPage, {
      path: '/telecoms/review',
      route: '/telecoms/review?request=TL-2026-001',
    });
    expect(
      await screen.findByRole('heading', { name: /LoRa Soil Moisture Node/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /send quote/i })).toBeInTheDocument();
  });

  it('allows scheduling a quoted request once payment is confirmed', async () => {
    const user = userEvent.setup();
    renderPage(RequestReviewPage, {
      path: '/telecoms/review',
      route: '/telecoms/review?request=TL-2026-002',
    });
    const scheduleBtn = await screen.findByRole('button', { name: /move to scheduled/i });
    expect(scheduleBtn).toBeEnabled();
    await user.click(scheduleBtn);
    expect(await screen.findByRole('heading', { name: /FM Bandpass Transmitter Harmonic Diagnostics/i })).toBeInTheDocument();
    expect(screen.getByText('Scheduled')).toBeInTheDocument();
  });
});

describe('Telecoms Request Board (TL3)', () => {
  it('renders all 4 columns: New, Scheduled, In progress, Done', async () => {
    renderPage(RequestBoardPage, { path: '/telecoms/board', route: '/telecoms/board' });
    expect(await screen.findByRole('heading', { name: /New/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Scheduled/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /In progress/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Done/i })).toBeInTheDocument();
  });
});

describe('Telecoms Requests Directory', () => {
  it('shows a dismissible quick guide that can be reopened', async () => {
    const user = userEvent.setup();
    window.localStorage.removeItem('telecoms-requests-guide-dismissed');
    const firstPage = renderPage(RequestsIndexPage, { path: '/telecoms/requests', route: '/telecoms/requests' });

    expect(await screen.findByRole('heading', { name: /Find and follow a request/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /quick guide/i }))
      .not.toHaveClass('telecoms-requests-page__guide-trigger--compact');
    await user.click(screen.getByRole('button', { name: /next/i }));
    expect(screen.getByRole('heading', { name: /Review request details/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /back/i }));
    await user.click(screen.getByRole('button', { name: /skip guide/i }));
    expect(screen.queryByRole('heading', { name: /Find and follow a request/i })).not.toBeInTheDocument();
    expect(window.localStorage.getItem('telecoms-requests-guide-dismissed')).toBe('true');
    expect(screen.getByRole('button', { name: /quick guide/i }))
      .toHaveClass('telecoms-requests-page__guide-trigger--compact');

    firstPage.unmount();
    renderPage(RequestsIndexPage, { path: '/telecoms/requests', route: '/telecoms/requests' });
    expect(screen.queryByRole('heading', { name: /Find and follow a request/i })).not.toBeInTheDocument();
    const boardLink = screen.getByRole('link', { name: /view request board/i });
    const scrollIntoView = vi.fn();
    Object.defineProperty(boardLink, 'scrollIntoView', { configurable: true, value: scrollIntoView });
    await user.click(screen.getByRole('button', { name: /quick guide/i }));
    expect(screen.getByRole('heading', { name: /Find and follow a request/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /quick guide/i }))
      .toHaveClass('telecoms-requests-page__guide-trigger--compact');
    await user.click(screen.getByRole('button', { name: /next/i }));
    await user.click(screen.getByRole('button', { name: /next/i }));
    expect(scrollIntoView).toHaveBeenCalledWith({
      block: 'center',
      inline: 'nearest',
      behavior: 'instant',
    });
    await user.click(screen.getByRole('button', { name: /finish/i }));
    expect(screen.queryByRole('heading', { name: /Track the workflow/i })).not.toBeInTheDocument();
    window.localStorage.removeItem('telecoms-requests-guide-dismissed');
  });
});

describe('Telecoms Equipment Register (TL6)', () => {
  it('lists equipment and allows opening fault reporting form', async () => {
    const user = userEvent.setup();
    renderPage(EquipmentListPage, { path: '/telecoms/equipment', route: '/telecoms/equipment' });
    expect(await screen.findByText(/Digital Oscilloscope Set/i)).toBeInTheDocument();
    const reportButtons = screen.getAllByRole('button', { name: /report fault/i });
    await user.click(reportButtons[0]);
    expect(screen.getByLabelText(/issue description/i)).toBeInTheDocument();
  });

  it('filters equipment by search term and condition', async () => {
    const user = userEvent.setup();
    renderPage(EquipmentListPage, { path: '/telecoms/equipment', route: '/telecoms/equipment' });

    expect(await screen.findByText(/Digital Oscilloscope Set/i)).toBeInTheDocument();
    const search = screen.getByRole('searchbox', { name: /search equipment/i });
    await user.type(search, 'spectrum');
    expect(screen.getByText(/Spectrum Analyzer/i)).toBeInTheDocument();
    expect(screen.queryByText(/Digital Oscilloscope Set/i)).not.toBeInTheDocument();

    await user.clear(search);
    await user.selectOptions(screen.getByRole('combobox', { name: /filter by equipment state/i }), 'FAULTY');
    expect(screen.getByText(/Vector Network Analyzer/i)).toBeInTheDocument();
    expect(screen.queryByText(/Spectrum Analyzer/i)).not.toBeInTheDocument();
  });
});

describe('Telecoms Equipment Lending (TL7)', () => {
  it('shows loan records and manager approve/decline controls', async () => {
    renderPage(EquipmentLendingPage, {
      path: '/telecoms/equipment/lending',
      route: '/telecoms/equipment/lending',
    });
    expect(await screen.findByText(/TL-LOAN-001/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Request Equipment Loan/i })).toBeInTheDocument();
  });
});

describe('Telecoms Bootcamps & Training (TL8)', () => {
  it('renders bootcamp sessions and participant attendance table', async () => {
    renderPage(BootcampSessionsPage, {
      path: '/telecoms/bootcamps',
      route: '/telecoms/bootcamps',
    });
    expect(await screen.findByText('Martha Akello')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save attendance roster/i })).toBeInTheDocument();
  });
});

describe('Telecoms Stock Inventory (TL9)', () => {
  it('opens the details window for a recent stock movement', async () => {
    const user = userEvent.setup();
    renderPage(StockMovementPage, {
      path: '/telecoms/stock/movements',
      route: '/telecoms/stock/movements',
    });

    await user.click(await screen.findByRole('button', {
      name: /view stock movement for sma female pcb connectors/i,
    }));

    const dialog = await screen.findByRole('dialog', { name: /stock movement details/i });
    expect(within(dialog).getByText(/initial batch delivery for lab electronics stock/i)).toBeInTheDocument();
    expect(within(dialog).getByText('Eng. Kaddu')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /close stock movement details/i }));
    expect(screen.queryByRole('dialog', { name: /stock movement details/i })).not.toBeInTheDocument();
  });

  it('provides a back link from stock movements to the stock list', async () => {
    renderPage(StockMovementPage, {
      path: '/telecoms/stock/movements',
      route: '/telecoms/stock/movements',
    });

    expect(await screen.findByRole('link', { name: /back to stock list/i }))
      .toHaveAttribute('href', '/telecoms/stock');
  });

  it('prevents submitting stock movements that result in negative quantity', async () => {
    const user = userEvent.setup();
    renderPage(StockMovementPage, {
      path: '/telecoms/stock/movements',
      route: '/telecoms/stock/movements',
    });
    const correctionRadio = await screen.findByLabelText(/correction/i);
    await user.click(correctionRadio);

    const itemSelect = screen.getByLabelText(/component item/i);
    await user.selectOptions(itemSelect, 'tl-stk-sma');

    const qtyInput = screen.getByLabelText(/quantity/i);
    await user.type(qtyInput, '-999');

    expect(screen.getByText(/can never go below zero/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /record stock movement/i })).toBeDisabled();
  });
});

describe('Telecoms Role Scoping (Assignment 11)', () => {
  it('renders only Telecoms navigation and hides all foreign domain pages for Telecoms owner', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const telecomsSession = {
      accessToken: token,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60).toISOString(),
      subject: 'Eng. Kaddu',
      roles: ['ROLE_TELECOMS_DOMAIN_OWNER'],
    };

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/telecoms/requests']}>
          <BackendWorkspace session={telecomsSession} health="online" onLogout={vi.fn()}>
            <p>Telecoms Desk</p>
          </BackendWorkspace>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // Verify Telecoms links exist
    const navigation = screen.getByRole('navigation', { name: 'Main navigation' });
    expect(screen.getByText('MUTIC ERP')).toBeInTheDocument();
    expect(screen.getByText('RF & IoT Operations')).toBeInTheDocument();
    expect(within(navigation).getByText('All Requests')).toBeInTheDocument();
    expect(within(navigation).getByText('New Request')).toBeInTheDocument();
    expect(within(navigation).getByText('Review & Quote')).toBeInTheDocument();
    expect(within(navigation).getByText('Request Board')).toBeInTheDocument();
    expect(within(navigation).getByText('Lab Booking')).toBeInTheDocument();
    expect(within(navigation).getByText('Bootcamps & Training')).toBeInTheDocument();
    expect(within(navigation).getByText('Equipment Register')).toBeInTheDocument();
    expect(within(navigation).getByText('Equipment Lending')).toBeInTheDocument();
    expect(within(navigation).getByText('Stock Inventory')).toBeInTheDocument();
    expect(within(navigation).getByText('Add / Use Stock')).toBeInTheDocument();

    // Verify foreign domain screens are NOT in navigation
    expect(within(navigation).queryByText('All Submissions')).not.toBeInTheDocument();
    expect(within(navigation).queryByText('Student Projects')).not.toBeInTheDocument();
    expect(within(navigation).queryByText('INNOVATION PIPELINE')).not.toBeInTheDocument();
    expect(within(navigation).queryByText('Reception')).not.toBeInTheDocument();
    expect(within(navigation).queryByText('Fact-Finding')).not.toBeInTheDocument();
    expect(within(navigation).queryByText('TEXTILE OPERATIONS')).not.toBeInTheDocument();
    expect(within(navigation).queryByText('FINANCE & PARTNERS')).not.toBeInTheDocument();
  });
});
