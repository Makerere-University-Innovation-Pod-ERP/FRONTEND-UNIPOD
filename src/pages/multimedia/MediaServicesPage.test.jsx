import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { mediaApi, mediaRequestSchema } from '@/services/media';
import { http, HttpResponse } from 'msw';
import { API_BASE_URL } from '@/services/api-client';
import { server } from '@/mocks/server';
import { MediaServicesPage } from './MediaServicesPage';

afterEach(() => {
  vi.restoreAllMocks();
});

const requests = [
  {
    id: 'media-req-1',
    title: 'Podcast – Innovation Spotlight Ep.12',
    studio: null,
    assignee: 'Grace Namuli',
    status: 'REQUESTED',
    date: '2026-10-31T11:00:00+03:00',
    description: 'Weekly spotlight conversation covering student and general innovations under review.',
    payment: { status: 'AWAITING_PROOF' },
  },
  {
    id: 'media-req-2',
    title: 'Product photography – Harvesting Kit',
    studio: 'Multimedia Studio A',
    assignee: 'Katia Birungi',
    status: 'SCHEDULED',
    date: '2026-11-02T14:00:00+03:00',
    description: 'High-resolution still photography for refined agricultural harvesting kit prototypes.',
    payment: { status: 'CONFIRMED' },
  },
  {
    id: 'media-req-3',
    title: 'Promo filming – UNIPOD Open Day',
    studio: 'Multimedia Studio B',
    assignee: 'Katia Birungi',
    status: 'IN_PRODUCTION',
    date: '2026-10-30T10:30:00+03:00',
    description: 'B-roll footage and promotional trailers for Makerere UNIPOD annual open day.',
    payment: { status: 'CONFIRMED' },
  },
  {
    id: 'media-req-4',
    title: 'Docuseries – Heritage Project ep.2',
    studio: 'Multimedia Studio B',
    assignee: 'Daniel Kato',
    status: 'IN_PRODUCTION',
    date: '2026-11-01T15:00:00+03:00',
    description: 'Documentary production documenting indigenous innovation archives and cultural heritage.',
    payment: { status: 'CONFIRMED' },
  },
  {
    id: 'media-req-5',
    title: 'Partner MOU signing coverage',
    studio: 'Multimedia Studio A',
    assignee: 'Katia Birungi',
    status: 'DELIVERED',
    date: '2026-10-28T16:00:00+03:00',
    description: 'Official video and photo coverage of multilateral UNDP partnership agreement.',
    payment: { status: 'CONFIRMED' },
  },
];

const REQUEST_SHAPE = {
  id: 'media-request-shape',
  title: 'Media request shape',
  studio: null,
  assignee: '',
  status: 'REQUESTED',
  payment: { status: 'FREE' },
};

function overviewOf(items) {
  return {
    requestedCount: items.filter((item) => item.status === 'REQUESTED').length,
    scheduledCount: items.filter((item) => item.status === 'SCHEDULED').length,
    inProductionCount: items.filter((item) => item.status === 'IN_PRODUCTION').length,
    deliveredCount: items.filter((item) => item.status === 'DELIVERED').length,
    requests: items,
  };
}

function renderPage(items = requests, { mockApi = true } = {}) {
  if (mockApi) {
    vi.spyOn(mediaApi, 'getOverview').mockResolvedValue(overviewOf(items));
    vi.spyOn(mediaApi, 'updateRequestStatus').mockResolvedValue({});
  }
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <MediaServicesPage token="mock-token" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('MediaServicesPage', () => {
  it('accepts the media board request shape including derived payment status', () => {
    expect(mediaRequestSchema.parse(REQUEST_SHAPE)).toEqual(REQUEST_SHAPE);
  });

  it('keeps the backend slaDueAt field when parsing a board card', () => {
    const parsed = mediaRequestSchema.parse({ ...REQUEST_SHAPE, slaDueAt: '2026-12-21T10:00:00Z' });
    expect(parsed.slaDueAt).toBe('2026-12-21T10:00:00Z');
  });

  it('shows the SLA deadline and overdue state on an open board card', async () => {
    const user = userEvent.setup();
    const overdue = {
      ...requests[1],
      id: 'media-req-sla',
      title: 'Overdue coverage',
      status: 'SCHEDULED',
      slaDueAt: '2020-01-01T10:00:00Z',
    };
    renderPage([overdue]);

    expect(await screen.findByText(/sla .* overdue/i)).toBeInTheDocument();

    await user.click(await screen.findByRole('button', { name: /view media request: overdue coverage/i }));
    expect(await screen.findByText('SLA deadline')).toBeInTheDocument();
  });

  it('renders the creative hero and production pipeline heading', async () => {
    renderPage();

    expect(await screen.findByText(/multimedia · creative production/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /media services/i })).toBeInTheDocument();
    expect(
      screen.getByText(/from the first brief to final delivery/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /production pipeline/i })).toBeInTheDocument();
  });

  it('opens request details from an accessible table action', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: /view media request: product photography/i }));
    expect(await screen.findByRole('dialog', { name: /product photography/i })).toBeInTheDocument();
  });

  it('renders stage filters and request rows in a production table', async () => {
    renderPage();

    expect(await screen.findByRole('button', { name: /all requests 5/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /requested 1/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /scheduled 1/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /in production 2/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /delivered 1/i })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /media services production requests/i })).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(6);
  });

  it('renders media request details from the backend in table rows', async () => {
    renderPage();

    expect(await screen.findByText(/Podcast.*Innovation Spotlight Ep\.12/)).toBeInTheDocument();
    expect(screen.getByText('Grace Namuli')).toBeInTheDocument();

    expect(screen.getByText('Product photography – Harvesting Kit')).toBeInTheDocument();
    expect(screen.getAllByText('Multimedia Studio A').length).toBeGreaterThanOrEqual(1);

    expect(screen.getByText('Promo filming – UNIPOD Open Day')).toBeInTheDocument();
    expect(screen.getByText('Docuseries – Heritage Project ep.2')).toBeInTheDocument();
    expect(screen.getAllByText('Multimedia Studio B').length).toBe(2);
    expect(screen.getByText('Daniel Kato')).toBeInTheDocument();

    expect(screen.getByText('Partner MOU signing coverage')).toBeInTheDocument();
    expect(screen.getAllByText('Katia Birungi').length).toBe(3);
  });

  it('filters table rows by production stage', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: /in production 2/i }));

    expect(screen.getByTestId('media-row-media-req-3')).toBeInTheDocument();
    expect(screen.getByTestId('media-row-media-req-4')).toBeInTheDocument();
    expect(screen.queryByTestId('media-row-media-req-1')).not.toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(3);
  });

  it('opens a request from the keyboard-accessible table button', async () => {
    const user = userEvent.setup();
    renderPage();

    const card = await screen.findByTestId('media-card-media-req-1');
    card.focus();
    await user.keyboard('{Enter}');

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByRole('heading', { name: /podcast.*innovation spotlight ep\.12/i })).toBeInTheDocument();
  });

  it('locks "Move to Scheduled" until Finance confirms payment', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByTestId('media-card-media-req-1'));
    const advance = await screen.findByRole('button', { name: /move to scheduled/i });

    expect(advance).toBeDisabled();
    expect(screen.getByText('A request can only be scheduled once Finance confirms payment.')).toBeInTheDocument();
  });

  it('blocks scheduling when the backend omits payment data', async () => {
    const user = userEvent.setup();
    renderPage([
      ...requests,
      {
        id: 'media-req-6',
        title: 'Studio tour',
        studio: 'Multimedia Studio A',
        assignee: 'Grace Namuli',
        status: 'REQUESTED',
        description: 'Behind-the-scenes tour of the multimedia studio.',
      },
    ]);

    await user.click(await screen.findByTestId('media-card-media-req-6'));
    const advance = await screen.findByRole('button', { name: /move to scheduled/i });

    expect(advance).toBeDisabled();
    expect(screen.getByText('A request can only be scheduled once Finance confirms payment.')).toBeInTheDocument();
  });

  it('allows advancing a request once payment is confirmed', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByTestId('media-card-media-req-2'));
    const advance = await screen.findByRole('button', { name: /start production/i });

    expect(advance).not.toBeDisabled();
    await user.click(advance);

    const dialog = screen.getByRole('dialog');
    await waitFor(() => expect(
      within(dialog).getByText('In production').closest('li'),
    ).toHaveAttribute('aria-current', 'step'));
  });

  it('shows a loading state instead of silently rendering fake data', () => {
    server.use(http.get(`${API_BASE_URL}/operations/media/overview`, async () => {
      await new Promise(() => {}); // never resolves within this test
    }));
    renderPage(undefined, { mockApi: false });

    expect(screen.getByText(/loading media requests/i)).toBeInTheDocument();
    expect(screen.queryByText(/Podcast.*Innovation Spotlight Ep\.12/)).not.toBeInTheDocument();
  });

  it('shows an error banner instead of silently rendering fake data', async () => {
    server.use(http.get(`${API_BASE_URL}/operations/media/overview`, () => new HttpResponse(null, { status: 500 })));
    renderPage(undefined, { mockApi: false });

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText(/Podcast.*Innovation Spotlight Ep\.12/)).not.toBeInTheDocument();
  });

  it('assigns a studio, person and date to an open request', async () => {
    const user = userEvent.setup();
    vi.spyOn(mediaApi, 'getStudios').mockResolvedValue([{ id: 'studio-a', name: 'Multimedia Studio A' }]);
    const save = vi.spyOn(mediaApi, 'updateRequestDetails').mockResolvedValue({
      ...requests[0], studio: 'Multimedia Studio A', assignee: 'Daniel Kato',
    });
    renderPage();

    await user.click(await screen.findByTestId('media-card-media-req-1'));
    await user.click(screen.getByRole('button', { name: /assign studio/i }));
    await screen.findByRole('option', { name: 'Multimedia Studio A' });
    await user.selectOptions(screen.getByLabelText('Studio'), 'studio-a');
    await user.clear(screen.getByLabelText('Assigned to'));
    await user.type(screen.getByLabelText('Assigned to'), 'Daniel Kato');
    await user.click(screen.getByRole('button', { name: 'Save assignment' }));

    await waitFor(() => expect(save).toHaveBeenCalledWith(
      'media-req-1', { assignee: 'Daniel Kato', studioId: 'studio-a' }, 'mock-token',
    ));
    expect(within(screen.getByRole('dialog')).getByText('Multimedia Studio A')).toBeInTheDocument();
  });

  it('lets staff issue a configured zero-rate quote and schedule the explicitly free request', async () => {
    const user = userEvent.setup();
    vi.spyOn(mediaApi, 'getQuoteOptions').mockResolvedValue([
      { id: '00000000-0000-4000-8000-000000000001', service: 'Student photography', unit: 'PER_SESSION', priceUgx: 0, status: 'ACTIVE' },
    ]);
    vi.spyOn(mediaApi, 'quoteRequest').mockResolvedValue({
      request: { quotedPriceUgx: 0, paymentExempt: true },
      invoice: null,
      paymentStatus: 'FREE',
    });
    renderPage();

    await user.click(await screen.findByTestId('media-card-media-req-1'));
    await user.click(screen.getByRole('button', { name: /create quote/i }));
    await user.selectOptions(await screen.findByLabelText(/configured multimedia rate/i), '00000000-0000-4000-8000-000000000001');
    await user.click(screen.getByRole('button', { name: /issue quote/i }));

    expect(await screen.findByText('Free service')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /move to scheduled/i })).toBeEnabled();
  });
});
