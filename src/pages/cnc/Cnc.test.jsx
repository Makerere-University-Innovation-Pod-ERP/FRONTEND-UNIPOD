import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { toast } from 'sonner';
import { API_BASE_URL } from '@/services/api-client';
import { server } from '@/mocks/server';
import { CNC_MOVEMENT_TYPES, evaluateCncMovement } from '@/lib/cnc';
import { computeAcceptedRulesVersion } from '@/components/RulesAcceptance';
import { rulesApi } from '@/services/rules';
import { NewJobPage } from './NewJobPage';
import { DesignCheckPage } from './DesignCheckPage';
import { JobBoardPage } from './JobBoardPage';
import { JobPage } from './JobPage';
import { MachineListPage } from './MachineListPage';
import { MachineBookingPage } from './MachineBookingPage';
import { SafetyCoursePage } from './SafetyCoursePage';
import { StockListPage } from './StockListPage';
import { StockMovementPage } from './StockMovementPage';

afterEach(() => {
  server.resetHandlers();
  vi.restoreAllMocks();
});

afterEach(() => {
  server.resetHandlers();
  vi.restoreAllMocks();
});

function renderAt(path, routes) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          {routes.map(([routePath, Page]) => <Route key={routePath} path={routePath} element={<Page token="test-token" />} />)}
          <Route path="/cnc/jobs/:id" element={<JobPage token="test-token" />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('CNC job board', () => {
  it('places jobs in their backend stage columns', async () => {
    window.localStorage.removeItem('cnc-job-board-guide-dismissed');
    renderAt('/cnc/board', [['/cnc/board', JobBoardPage]]);
    const newColumn = await screen.findByTestId('column-NEW');
    expect(within(newColumn).getByText('Laser-cut display stand')).toBeInTheDocument();
    expect(within(screen.getByTestId('column-PAYMENT_GATE')).getByText('Acrylic name plates')).toBeInTheDocument();
    expect(within(screen.getByTestId('column-IN_PRODUCTION')).getByText('Workshop stool set')).toBeInTheDocument();
  });

  it('shows a first-visit spotlight guide that can be dismissed and reopened', async () => {
    const user = userEvent.setup();
    window.localStorage.removeItem('cnc-job-board-guide-dismissed');
    renderAt('/cnc/board', [['/cnc/board', JobBoardPage]]);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Follow jobs by stage' })).toBeInTheDocument();
    expect(screen.getByText(/Each column groups jobs by their current stage/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Skip guide' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.localStorage.getItem('cnc-job-board-guide-dismissed')).toBe('true');

    await user.click(screen.getByRole('button', { name: 'How to use this board' }));
    expect(await screen.findByRole('heading', { name: 'Follow jobs by stage' })).toBeInTheDocument();
  });

  it('guides users through the highlighted board areas', async () => {
    const user = userEvent.setup();
    window.localStorage.removeItem('cnc-job-board-guide-dismissed');
    renderAt('/cnc/board', [['/cnc/board', JobBoardPage]]);

    await screen.findByRole('dialog');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Open a job card' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Add a job' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Finish' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('prevents native card dragging and explains how to open a job', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem('cnc-job-board-guide-dismissed', 'true');
    renderAt('/cnc/board', [['/cnc/board', JobBoardPage]]);

    const card = await screen.findByRole('link', { name: /Laser-cut display stand/ });
    expect(card).toHaveAttribute('draggable', 'false');
    await user.hover(card);
    expect(await screen.findByText(/Cards can’t be dragged between stages/)).toBeInTheDocument();
  });
});

describe('New job', () => {
  it('fails closed when the rules cannot be loaded', async () => {
    vi.spyOn(rulesApi, 'list').mockRejectedValue(new Error('Rules service unavailable.'));
    renderAt('/cnc/jobs/new', [['/cnc/jobs/new', NewJobPage]]);

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load the cnc rules/i);
    expect(screen.getByRole('button', { name: /send job/i })).toBeDisabled();
  });

  it('opens the date picker and saves the selected date', async () => {
    const user = userEvent.setup();
    renderAt('/cnc/jobs/new', [['/cnc/jobs/new', NewJobPage]]);

    await user.click(screen.getByRole('button', { name: 'Date needed' }));
    const calendar = await screen.findByRole('dialog', { name: 'Choose date needed' });
    const availableDate = within(calendar)
      .getAllByRole('button')
      .find((button) => button.hasAttribute('data-day') && !button.disabled);

    await user.click(availableDate);

    expect(screen.getByRole('button', { name: 'Date needed' })).not.toHaveTextContent('Choose a date');
  });

  it('requires the rules to be accepted, then creates the job and opens it', async () => {
    const user = userEvent.setup();
    renderAt('/cnc/jobs/new', [['/cnc/jobs/new', NewJobPage]]);
    await user.type(screen.getByLabelText(/what is to be made/i), 'Bookshelf');
    await user.type(screen.getByLabelText(/customer name/i), 'Arthur Kanyike');
    await user.selectOptions(screen.getByLabelText(/^material/i), 'MDF');
    await user.type(screen.getByLabelText(/^size/i), '1800 × 900 mm');
    await user.click(screen.getByRole('button', { name: /send job/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/rules must be accepted/i);

    for (const checkbox of await screen.findAllByLabelText(/i have read and accept this rule/i)) {
      await user.click(checkbox);
    }
    await user.click(screen.getByRole('button', { name: /send job/i }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Bookshelf' })).toBeInTheDocument();
  });

  it('sends a rules-version string, not nothing, once the rules are accepted', async () => {
    let sentBody = null;
    server.use(
      http.post(`${API_BASE_URL}/departments/cnc/orders`, async ({ request }) => {
        sentBody = await request.json();
        return HttpResponse.json({
          id: 'cnc-job-rules-check',
          code: 'CNC-2026-999',
          department: 'cnc',
          title: sentBody.title,
          stage: 'NEW',
          quantity: sentBody.quantity,
          specs: sentBody.specs,
          createdAt: new Date().toISOString(),
        }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderAt('/cnc/jobs/new', [['/cnc/jobs/new', NewJobPage]]);
    await user.type(screen.getByLabelText(/what is to be made/i), 'Shelf');
    await user.type(screen.getByLabelText(/customer name/i), 'Arthur Kanyike');
    await user.selectOptions(screen.getByLabelText(/^material/i), 'MDF');
    await user.type(screen.getByLabelText(/^size/i), '900 × 300 mm');
    for (const checkbox of await screen.findAllByLabelText(/i have read and accept this rule/i)) {
      await user.click(checkbox);
    }
    await user.click(screen.getByRole('button', { name: /send job/i }));

    await waitFor(() => expect(sentBody).not.toBeNull());
    expect(sentBody.accepted_rules_version).toMatch(/^[a-f0-9]{32}$/);
  });

  it('versions the complete required ruleset while ignoring optional rules', async () => {
    const rules = [
      { id: 'required-old', mustAccept: true, version: 3 },
      { id: 'optional-new', mustAccept: false, version: 90 },
      { id: 'required-new', mustAccept: true, version: 5 },
    ];
    const version = await computeAcceptedRulesVersion(rules);

    expect(version).toMatch(/^[a-f0-9]{32}$/);
    expect(await computeAcceptedRulesVersion([...rules].reverse())).toBe(version);
    expect(await computeAcceptedRulesVersion([
      rules[0],
      { ...rules[1], version: 91 },
      rules[2],
    ])).toBe(version);
    expect(await computeAcceptedRulesVersion([{ id: 'optional', mustAccept: false, version: 90 }])).toBeNull();
    expect(await computeAcceptedRulesVersion([
      { ...rules[0], version: 4 },
      ...rules.slice(1),
    ])).not.toBe(version);
    expect(await computeAcceptedRulesVersion(rules.filter((rule) => rule.id !== 'required-new')))
      .not.toBe(version);
    expect(await computeAcceptedRulesVersion([...rules, { id: 'required-latest', mustAccept: true, version: 6 }]))
      .not.toBe(version);
  });
});

describe('Design check & quote', () => {
  it('explains when no CNC department is configured for the price list', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(`${API_BASE_URL}/departments`, () => HttpResponse.json([
        { id: 'dept-textile', name: 'Textile' },
      ])),
    );
    renderAt('/cnc/review?job=cnc-1', [['/cnc/review', DesignCheckPage]]);

    const priceList = await screen.findByRole('button', { name: 'Choose CNC price' });
    expect(priceList).toHaveTextContent('No CNC department configured');
    expect(priceList).toBeDisabled();
    await user.hover(screen.getByRole('button', { name: 'Choose CNC price' }));
    expect(await screen.findByRole('tooltip'))
      .toHaveTextContent('Ask an administrator to configure a CNC or Carpentry department');
  });

  it('locks the quote until every design check passes, then sends it', async () => {
    const user = userEvent.setup();
    renderAt('/cnc/review?job=cnc-1', [['/cnc/review', DesignCheckPage]]);
    const form = await screen.findByRole('form', { name: /design check for laser-cut display stand/i });
    await user.click(within(form).getByRole('button', { name: 'Choose CNC price' }));
    await user.click(await screen.findByRole('option', { name: /laser cutting/i }));
    await user.click(within(form).getByRole('button', { name: /send quote/i }));
    expect(await within(form).findByRole('alert')).toHaveTextContent(/every design check/i);

    for (const box of within(form).getAllByRole('checkbox')) await user.click(box);
    await user.click(within(form).getByRole('button', { name: /send quote/i }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Laser-cut display stand' })).toBeInTheDocument();
    expect(screen.getByText('Waiting for proof')).toBeInTheDocument();
  });
});

describe('Job page', () => {
  it('keeps scheduling locked until payment is confirmed', async () => {
    renderAt('/cnc/jobs/cnc-3', []);
    expect(await screen.findByText(/scheduling unlocks once finance confirms/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /schedule job/i })).toBeDisabled();
  });

  it('schedules a paid job', async () => {
    const user = userEvent.setup();
    renderAt('/cnc/jobs/cnc-2', []);
    await user.click(await screen.findByRole('button', { name: /schedule job/i }));
    expect(await screen.findByRole('button', { name: /start production/i })).toBeInTheDocument();
  });

  it('records materials, machine time and the quality check, then collection', async () => {
    const user = userEvent.setup();
    renderAt('/cnc/jobs/cnc-4', []);
    const form = await screen.findByRole('form', { name: /record production/i });
    await user.type(within(form).getByLabelText('Material'), 'Pine plank');
    await user.type(within(form).getByLabelText('Quantity'), '6');
    await user.type(within(form).getByLabelText(/machine time/i), 'CNC router 2 h');
    await user.click(within(form).getByRole('button', { name: /mark checked & ready/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/every quality check/i);

    for (const box of within(form).getAllByRole('checkbox')) await user.click(box);
    await user.click(within(form).getByRole('button', { name: /mark checked & ready/i }));

    const collect = await screen.findByRole('form', { name: /record collection/i });
    await user.type(within(collect).getByLabelText(/collected by/i), 'Daniel Kato');
    await user.click(within(collect).getByRole('button', { name: /record collection/i }));
    expect(await screen.findByText(/this job is complete/i)).toBeInTheDocument();
    expect(screen.getByText(/pine plank × 6 pcs/i)).toBeInTheDocument();
  });
});

describe('Machines', () => {
  it('reports a fault and marks the machine working again', async () => {
    const user = userEvent.setup();
    renderAt('/cnc/machines', [['/cnc/machines', MachineListPage]]);
    const row = await screen.findByTestId('machine-row-fac-laser');
    await user.click(within(row).getByRole('button', { name: /report fault/i }));
    await user.click(within(row).getByRole('button', { name: /confirm fault/i }));
    expect(await within(row).findByText('Fault reported')).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: /mark working/i }));
    expect(await within(row).findByText('Working')).toBeInTheDocument();
  });

  it('only lists CNC & Carpentry machines for booking', async () => {
    const { container } = renderAt('/cnc/machines/book', [['/cnc/machines/book', MachineBookingPage]]);
    expect(await screen.findByLabelText(/^machine/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(container.querySelector('select[aria-hidden="true"]')?.options.length).toBeGreaterThan(1);
    });
    const nativeSelect = container.querySelector('select[aria-hidden="true"]');
    const options = Array.from(nativeSelect.options, (option) => option.textContent);
    expect(options.some((option) => /laser cutter/i.test(option))).toBe(true);
    expect(options.some((option) => /podcast/i.test(option))).toBe(false);
  });

  it('opens the machine booking calendar', async () => {
    const user = userEvent.setup();
    renderAt('/cnc/machines/book', [['/cnc/machines/book', MachineBookingPage]]);
    await user.click(await screen.findByRole('button', { name: 'Date*' }));
    expect(await screen.findByRole('dialog', { name: 'Choose booking date' })).toBeInTheDocument();
  });

  it('redirects to safety courses on a missing pass and restores the booking draft on return', async () => {
    const user = userEvent.setup();
    const toastError = vi.spyOn(toast, 'error').mockImplementation(() => {});
    server.use(
      http.get(`${API_BASE_URL}/facilities`, () => HttpResponse.json([{
        id: 'cnc-safety-required',
        name: 'CNC router',
        location: 'Workshop',
        capacity: 4,
        status: 'AVAILABLE',
        department: 'CNC',
        requiresSafetyPass: true,
      }])),
      http.get(`${API_BASE_URL}/bookings`, () => HttpResponse.json({
        items: [],
        page: 0,
        size: 100,
        totalElements: 0,
        totalPages: 0,
      })),
      http.get(`${API_BASE_URL}/timetable/blocks`, () => HttpResponse.json([])),
      http.post(`${API_BASE_URL}/bookings`, () => HttpResponse.json({
        status: 409,
        detail: 'Safety training pass (CN5) required before booking this machine.',
      }, { status: 409 })),
    );

    renderAt('/cnc/machines/book', [
      ['/cnc/machines/book', MachineBookingPage],
      ['/cnc/safety', SafetyCoursePage],
    ]);
    await user.type(await screen.findByLabelText('Purpose*'), 'Test CNC booking');
    await user.type(screen.getByLabelText('Operator*'), 'Test operator');
    await user.click(screen.getByRole('button', { name: /request booking/i }));

    expect(await screen.findByRole('heading', { level: 1, name: /safety course/i })).toBeInTheDocument();
    expect(await screen.findByRole('status')).toHaveTextContent(/booking details are saved/i);
    expect(toastError).toHaveBeenCalledWith(
      'CNC safety pass required',
      expect.objectContaining({ description: expect.stringMatching(/complete the course/i) }),
    );

    await user.click(screen.getByRole('link', { name: /return to machine booking/i }));
    expect(await screen.findByLabelText('Purpose*')).toHaveValue('Test CNC booking');
    expect(screen.getByLabelText('Operator*')).toHaveValue('Test operator');
    expect(screen.getByRole('status')).toHaveTextContent(/booking details have been restored/i);
  });
});

describe('Safety course', () => {
  it('shows only safety courses', async () => {
    renderAt('/cnc/safety', [['/cnc/safety', SafetyCoursePage]]);
    expect(await screen.findByRole('heading', { level: 1, name: /safety course/i })).toBeInTheDocument();
    expect(await screen.findByText('Intro to CNC Safety')).toBeInTheDocument();
    expect(screen.queryByText('Media Production Fundamentals')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /new session/i })).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByTestId('session-row-ts-1'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/registration managed by staff/i)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /^sign up$/i })).not.toBeInTheDocument();
  });

  it('gives CNC-only users staff guidance and keeps their booking return available', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[{
          pathname: '/cnc/safety',
          state: { returnToMachineBooking: true, bookingDraft: { purpose: 'Saved booking' } },
        }]}>
          <Routes>
            <Route
              path="/cnc/safety"
              element={<SafetyCoursePage token="test-token" roles={['ROLE_CNC_DOMAIN_OWNER']} canReadTraining={false} />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByRole('status')).toHaveTextContent(/your current role cannot view training records/i);
    expect(screen.getByRole('link', { name: /return to machine booking/i })).toHaveAttribute('href', '/cnc/machines/book');
    expect(screen.queryByText(/loading training sessions/i)).not.toBeInTheDocument();
  });
});

describe('CNC stock', () => {
  it('rejects a negative raw balance even when display rounding would show zero', () => {
    const result = evaluateCncMovement(
      { id: 'stock', name: 'Plywood', unit: 'sheets', quantity: 1, minimum: 0 },
      { type: CNC_MOVEMENT_TYPES.CORRECTION, quantity: -1.004, note: 'Count correction' },
    );

    expect(result.error).toMatch(/quantity can never go below zero/i);
  });

  it('shows a non-401 stock movement failure explicitly', async () => {
    server.use(
      http.post(`${API_BASE_URL}/cnc/stock/movements`, () =>
        HttpResponse.json({ detail: 'Stock service unavailable.' }, { status: 503 })),
    );
    const user = userEvent.setup();
    renderAt('/cnc/stock/movements', [['/cnc/stock/movements', StockMovementPage]]);
    await user.selectOptions(await screen.findByLabelText('Item*'), 'cnc-stk-mdf');
    await user.type(screen.getByLabelText('Quantity*'), '1');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/stock service unavailable/i);
  });

  it('shows a non-401 audit-trail load failure instead of an empty state', async () => {
    server.use(
      http.get(`${API_BASE_URL}/cnc/stock/movements`, () =>
        HttpResponse.json({ detail: 'Movement history unavailable.' }, { status: 503 })),
    );
    renderAt('/cnc/stock/movements', [['/cnc/stock/movements', StockMovementPage]]);

    expect(await screen.findByRole('alert')).toHaveTextContent(/movement history unavailable/i);
  });

  it('lists stock with low-stock flags and the job linked to a movement', async () => {
    renderAt('/cnc/stock', [['/cnc/stock', StockListPage]]);
    expect(await screen.findByRole('heading', { level: 1, name: 'Stock List' })).toBeInTheDocument();
    expect((await screen.findAllByText('18 mm plywood sheets')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Low stock').length).toBeGreaterThan(0);
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'ORD-CNC-2026-000002' })).toHaveAttribute('href', '/cnc/jobs/cnc-2');
    });
  });

  it('records use of stock against an active job', async () => {
    const user = userEvent.setup();
    renderAt('/cnc/stock/movements?type=USED_ON_ORDER&job=cnc-2', [['/cnc/stock/movements', StockMovementPage]]);
    await user.selectOptions(await screen.findByLabelText('Item*'), 'cnc-stk-mdf');
    await user.type(screen.getByLabelText('Quantity*'), '4');
    expect(screen.getByLabelText('Job*')).toHaveValue('cnc-2');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('status')).toHaveTextContent(/Saved: Used on job 4 sheets of MDF sheets/);
  });

  it('registers a new stock item with its opening movement', async () => {
    const user = userEvent.setup();
    renderAt('/cnc/stock/movements', [['/cnc/stock/movements', StockMovementPage]]);
    await user.type(await screen.findByLabelText('Item name*'), 'Acrylic offcuts');
    await user.type(screen.getByLabelText('Unit*'), 'kg');
    await user.type(screen.getByLabelText('Opening quantity'), '7');
    await user.click(screen.getByRole('button', { name: 'Register item' }));
    expect(await screen.findByRole('status')).toHaveTextContent(/Added Acrylic offcuts to the stock list/);
    expect((await screen.findAllByText('Acrylic offcuts')).length).toBeGreaterThan(1);
  });

  it('rejects unknown jobs but accepts jobs created in the shared mock store', async () => {
    const headers = { 'Content-Type': 'application/json' };
    const invalidMovement = await fetch(`${API_BASE_URL}/cnc/stock/movements`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        itemId: 'cnc-stk-mdf',
        type: CNC_MOVEMENT_TYPES.USED_ON_ORDER,
        quantity: 1,
        jobId: 'missing-job',
      }),
    });
    expect(invalidMovement.status).toBe(400);

    const createJob = await fetch(`${API_BASE_URL}/departments/cnc/orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ title: 'Shared mock job', quantity: 1, specs: { whatIsMade: 'Shared mock job' } }),
    });
    const job = await createJob.json();
    const validMovement = await fetch(`${API_BASE_URL}/cnc/stock/movements`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        itemId: 'cnc-stk-mdf',
        type: CNC_MOVEMENT_TYPES.USED_ON_ORDER,
        quantity: 1,
        jobId: job.id,
      }),
    });

    expect(createJob.status).toBe(201);
    expect(validMovement.status).toBe(201);
  });
});
