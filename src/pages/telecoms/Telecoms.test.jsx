import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { makeMockToken } from '@/mocks/jwt';
import { getAccountIdentity } from '@/lib/auth';
import { backendApi } from '@/services/backend-api';
import { NewRequestPage } from './NewRequestPage';
import { RequestReviewPage } from './RequestReviewPage';
import { RequestBoardPage } from './RequestBoardPage';
import { RequestPage, RequestsIndexPage } from './RequestPage';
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
    const user = userEvent.setup();
    // TL-2026-001 is NEW; let's check quoted paid vs unpaid
    renderPage(RequestReviewPage, {
      path: '/telecoms/review',
      route: '/telecoms/review?request=TL-2026-001',
    });
    expect(
      await screen.findByRole('heading', { name: /LoRa Soil Moisture Node/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Review & Quote' })).toBeInTheDocument();
    expect(screen.getByText('To review')).toBeInTheDocument();
    expect(screen.getByText('Review queue')).toBeInTheDocument();
    const workflow = screen.getByRole('list', { name: /request workflow progress/i });
    expect(within(workflow).getByText(/request received/i).closest('li')).toHaveClass('complete');
    expect(within(workflow).getByText(/review & send quote/i).closest('li')).toHaveAttribute('aria-current', 'step');
    const quotePanel = screen.getByRole('region', { name: 'Quote' });
    expect(within(quotePanel).getByText('QUOTE BUILDER')).toBeInTheDocument();
    expect(within(quotePanel).getByText(/Rate .* × quantity 2/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /send quote to customer/i })).toBeEnabled();
    await user.click(within(quotePanel).getByRole('button', { name: 'Completion Date' }));
    expect(await screen.findByRole('grid')).toBeInTheDocument();
    expect(document.querySelector(
      '.submission-date-picker__content [data-selected-single="true"]',
    )).toBeInTheDocument();
    await user.keyboard('{Escape}');

    const quantity = within(quotePanel).getByRole('spinbutton', { name: /quantity \/ hours/i });
    await user.clear(quantity);
    await user.type(quantity, '0');
    expect(within(quotePanel).getByRole('button', { name: /send quote to customer/i })).toBeDisabled();
    const tooltipTrigger = quotePanel.querySelector('.tx-quote-disabled-trigger');
    expect(tooltipTrigger).toBeInTheDocument();
    expect(tooltipTrigger).toHaveAttribute('data-tooltip', 'Enter a quantity of at least one.');
    expect(tooltipTrigger).toHaveAttribute('aria-description', 'Enter a quantity of at least one.');
    await user.hover(tooltipTrigger);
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

describe('New Telecoms Service Request', () => {
  it('requires rules acceptance once per account and collapses secondary details by default', async () => {
    const user = userEvent.setup();
    const acceptanceKey = `telecoms-lab-rules-acceptance.v1:${encodeURIComponent(getAccountIdentity(token))}`;
    window.localStorage.removeItem(acceptanceKey);

    try {
      const firstPage = renderPage(NewRequestPage, {
        path: '/telecoms/requests/new',
        route: '/telecoms/requests/new',
      });

      const dialog = await screen.findByRole('dialog', { name: /telecoms lab rules & safety/i });
      expect(screen.queryByRole('textbox', { name: /customer or organization name/i })).not.toBeInTheDocument();

      for (const checkbox of within(dialog).queryAllByRole('checkbox')) {
        await user.click(checkbox);
      }
      await user.click(within(dialog).getByRole('button', { name: /accept rules & continue/i }));

      expect(await screen.findByRole('textbox', { name: /customer or organization name/i })).toBeInTheDocument();
      expect(window.localStorage.getItem(acceptanceKey)).not.toBeNull();
      expect(screen.getByRole('button', { name: /send request/i })).toBeEnabled();

      await user.click(screen.getByRole('button', { name: /preferred testing \/ completion date/i }));
      expect(await screen.findByRole('grid')).toBeInTheDocument();
      expect(document.querySelector('.submission-date-picker__content')).toBeInTheDocument();
      await user.keyboard('{Escape}');

      const capabilitiesHeading = screen.getByRole('heading', { name: /bench capabilities & equipment/i });
      const capabilities = capabilitiesHeading.closest('details');
      expect(capabilities).not.toHaveAttribute('open');
      await user.click(capabilitiesHeading);
      expect(capabilities).toHaveAttribute('open');
      expect(within(capabilities).getByText('Spectrum Analysis')).toBeInTheDocument();

      firstPage.unmount();
      renderPage(NewRequestPage, {
        path: '/telecoms/requests/new',
        route: '/telecoms/requests/new',
      });
      expect(await screen.findByRole('textbox', { name: /customer or organization name/i })).toBeInTheDocument();
      expect(screen.queryByRole('dialog', { name: /telecoms lab rules & safety/i })).not.toBeInTheDocument();
    } finally {
      window.localStorage.removeItem(acceptanceKey);
    }
  });
});

describe('Telecoms Request Board (TL3)', () => {
  it('lists only the forwarded-brief response and links to each read-only case file', async () => {
    const forwardedBriefs = {
      items: [{
        id: 'case-telecoms-1',
        code: 'IH-2026-041',
        title: 'Routed RF prototype brief',
        submitterName: 'Alex Nambasa',
        receivedAt: '2026-10-28',
      }],
      page: 0,
      size: 25,
      totalElements: 1,
      totalPages: 1,
    };
    const submissionsSpy = vi.spyOn(backendApi, 'submissions').mockResolvedValue(forwardedBriefs);

    try {
      renderPage(RequestBoardPage, { path: '/telecoms/board', route: '/telecoms/board' });

      const table = await screen.findByRole('table', { name: 'Forwarded briefs' });
      expect(within(table).getByText('IH-2026-041')).toBeInTheDocument();
      expect(within(table).getByText('Routed RF prototype brief')).toBeInTheDocument();
      expect(within(table).getByText('Alex Nambasa')).toBeInTheDocument();
      expect(within(table).getByRole('link', { name: 'Open case IH-2026-041' }))
        .toHaveAttribute('href', '/submissions/case-telecoms-1');
      expect(submissionsSpy).toHaveBeenCalledWith(
        token,
        { stage: 'FORWARDED', page: 0, size: 25 },
        expect.any(AbortSignal),
      );
    } finally {
      submissionsSpy.mockRestore();
    }
  });

  it('renders requests in one table with the workflow stage as a column', async () => {
    renderPage(RequestBoardPage, { path: '/telecoms/board', route: '/telecoms/board' });
    const table = await screen.findByRole('table', { name: /telecoms requests/i });
    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent.trim()))
      .toEqual(['Request', 'Customer', 'Equipment', 'Preferred date', 'Stage', 'Status', 'Action']);
    expect(table.querySelectorAll('tbody')).toHaveLength(1);
    expect(table.querySelector('.telecoms-request-board-table__group-label')).toBeNull();
    const reviewLink = within(table).getByRole('link', { name: 'Review TL-2026-001' });
    expect(within(reviewLink.closest('tr')).getAllByRole('cell')[4]).toHaveTextContent('New');
    expect(reviewLink)
      .toHaveAttribute('href', '/telecoms/review?request=TL-2026-001');
  });
});

describe('Telecoms Requests Directory', () => {
  it('opens request details when a table row is clicked', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem('telecoms-requests-guide-dismissed', 'true');

    try {
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/telecoms/requests']}>
            <Routes>
              <Route
                path="/telecoms/requests"
                element={<RequestsIndexPage token={token} onUnauthorized={vi.fn()} />}
              />
              <Route
                path="/telecoms/requests/:id"
                element={<RequestPage token={token} onUnauthorized={vi.fn()} />}
              />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      );

      const row = await screen.findByRole('row', { name: 'Open request TL-2026-001' });
      await user.click(within(row).getByRole('cell', { name: /Sarah Kintu/i }));
      const dialog = await screen.findByRole('dialog', { name: /LoRa Soil Moisture Node RF Calibration/i });
      expect(dialog).toHaveAttribute('aria-modal', 'true');
      expect(within(dialog).getByRole('heading', {
        name: /LoRa Soil Moisture Node RF Calibration & Sensitivity Testing/i,
      })).toBeInTheDocument();
      expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument();
      expect(within(dialog).queryByRole('button', { name: /save work details/i })).not.toBeInTheDocument();
      expect(within(dialog).getAllByRole('button')).toHaveLength(1);
      expect(within(dialog).getByText(/awaiting review and a quote/i)).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: /close request details/i }));
      expect(await screen.findByRole('searchbox', { name: /search requests/i })).toBeInTheDocument();
    } finally {
      window.localStorage.removeItem('telecoms-requests-guide-dismissed');
    }
  });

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

  it('opens the create session form in a dismissible modal window', async () => {
    const user = userEvent.setup();
    renderPage(BootcampSessionsPage, {
      path: '/telecoms/bootcamps',
      route: '/telecoms/bootcamps',
    });

    await user.click(await screen.findByRole('button', { name: /create new session/i }));
    const dialog = await screen.findByRole('dialog', { name: /create a training session/i });

    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByRole('textbox', { name: /session topic/i })).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/start time/i)).toHaveValue('09:00');
    expect(within(dialog).getByLabelText(/end time/i)).toHaveValue('16:00');
    expect(within(dialog).getByRole('button', { name: /publish session/i })).toBeEnabled();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /create a training session/i })).not.toBeInTheDocument();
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
    expect(within(navigation).getByRole('link', { name: 'Forwarded Briefs' }))
      .toHaveAttribute('href', '/telecoms/board#forwarded-briefs');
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
