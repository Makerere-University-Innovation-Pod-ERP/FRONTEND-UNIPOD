import { describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { API_BASE_URL } from '@/services/api-client';
import { server } from '@/mocks/server';
import { MediaServicesPage } from './MediaServicesPage';

function renderPage() {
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
  it('uses the shared editorial hero and exposes a direct action for each request', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: /media services/i })).toBeInTheDocument();
    expect(await screen.findByText(/\d+ requests in the pipeline/)).toBeInTheDocument();

    await user.click(await screen.findByRole('button', {
      name: 'View media request: Product photography — Harvesting Kit',
    }));
    expect(await screen.findByRole('dialog', { name: /product photography — harvesting kit/i })).toBeInTheDocument();
  });

  it('renders page heading, eyebrow and subtitle matching the design', async () => {
    renderPage();

    expect(await screen.findByText('OPERATIONS')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /media services/i })).toBeInTheDocument();
    expect(
      screen.getByText(/podcast, photography, filming and production requests from intake to delivery/i),
    ).toBeInTheDocument();
  });

  it('renders the 4 status columns with correct labels', async () => {
    renderPage();

    expect(await screen.findByText('REQUESTED')).toBeInTheDocument();
    expect(screen.getByText('SCHEDULED')).toBeInTheDocument();
    expect(screen.getByText('IN PRODUCTION')).toBeInTheDocument();
    expect(screen.getByText('DELIVERED')).toBeInTheDocument();
  });

  it('renders all media request cards exactly matching the screenshot', async () => {
    renderPage();

    // Column 1: REQUESTED
    expect(await screen.findByText('Podcast — Innovation Spotlight Ep.12')).toBeInTheDocument();
    expect(screen.getAllByText('Grace Namuli').length).toBe(2);

    // Column 2: SCHEDULED
    expect(screen.getByText('Product photography — Harvesting Kit')).toBeInTheDocument();
    expect(screen.getAllByText('Multimedia Studio A').length).toBeGreaterThanOrEqual(1);

    // Column 3: IN PRODUCTION
    expect(screen.getByText('Promo filming — UNIPOD Open Day')).toBeInTheDocument();
    expect(screen.getByText('Docuseries — Heritage Project ep.2')).toBeInTheDocument();
    expect(screen.getAllByText('Multimedia Studio B').length).toBe(2);
    expect(screen.getByText('Daniel Kato')).toBeInTheDocument();

    // Column 4: DELIVERED
    expect(screen.getByText('Partner MOU signing coverage')).toBeInTheDocument();
    expect(screen.getAllByText('Katia Birungi').length).toBe(3);
  });

  it('locks "Move to Scheduled" until Finance confirms payment', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByTestId('media-card-media-req-1'));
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
    await waitFor(() => expect(within(dialog).getByText(/in production/i)).toBeInTheDocument());
  });

  it('shows a loading state instead of silently rendering fake data', () => {
    server.use(http.get(`${API_BASE_URL}/operations/media/overview`, async () => {
      await new Promise(() => {}); // never resolves within this test
    }));
    renderPage();

    expect(screen.getByText(/loading media requests/i)).toBeInTheDocument();
    expect(screen.queryByText('Podcast — Innovation Spotlight Ep.12')).not.toBeInTheDocument();
  });

  it('shows an error banner instead of silently rendering fake data', async () => {
    server.use(http.get(`${API_BASE_URL}/operations/media/overview`, () => new HttpResponse(null, { status: 500 })));
    renderPage();

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('Podcast — Innovation Spotlight Ep.12')).not.toBeInTheDocument();
  });
});

