import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { http, HttpResponse } from 'msw';
import { server } from '@/mocks/server';
import { API_BASE_URL } from '@/services/api-client';
import { initialBookings } from '@/mocks/fixtures/bookings';
import { PodcastBookingPage } from './PodcastBookingPage';

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <PodcastBookingPage token="test-token" />
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function local(isoUtc) {
  const d = new Date(isoUtc);
  const pad = (n) => String(n).padStart(2, '0');
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

async function fillSlot(user, { date, start, end }) {
  await user.click(await screen.findByRole('button', { name: /new studio booking/i }));
  const dialog = await screen.findByRole('dialog', { name: /reserve the studio/i });
  await within(dialog).findByRole('option', { name: 'Podcast Studio' });
  await user.selectOptions(within(dialog).getByLabelText(/^studio/i), 'fac-podcast');
  fireEvent.change(within(dialog).getByLabelText(/^date/i), { target: { value: date } });
  fireEvent.change(within(dialog).getByLabelText(/start time/i), { target: { value: start } });
  fireEvent.change(within(dialog).getByLabelText(/end time/i), { target: { value: end } });
  await user.type(within(dialog).getByLabelText(/show name/i), 'Listener Q&A');
  await user.type(within(dialog).getByRole('combobox', { name: /add a guest/i }), 'joan');
  await user.click(await within(dialog).findByRole('button', { name: /joan nakazzi/i }));
  await user.type(within(dialog).getByLabelText(/producer/i), 'Katia Birungi');
}

describe('PodcastBookingPage', () => {
  it('lists upcoming studio bookings', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: /book a podcast slot/i })).toBeInTheDocument();
    expect(await screen.findByText(/Innovation Spotlight Ep\.13/i)).toBeInTheDocument();
  });

  it('badges each booking as free, payment required or paid', async () => {
    const row = (id, extra) => ({ ...initialBookings[0], id, reference: `BKG-${id}`, purpose: `Show ${id}`, status: 'APPROVED', ...extra });
    server.use(http.get(`${API_BASE_URL}/bookings`, () => HttpResponse.json({
      items: [
        row('a', { paymentRequired: false, paymentStatus: 'NOT_REQUIRED' }),
        row('b', { paymentRequired: true, paymentStatus: 'AWAITING_PAYMENT' }),
        row('c', { paymentRequired: true, paymentStatus: 'PAID' }),
      ],
      page: 0, size: 100, totalElements: 3, totalPages: 1,
    })));
    renderPage();
    expect(await within(await screen.findByTestId('podcast-booking-a')).findByText('Free')).toBeInTheDocument();
    expect(within(screen.getByTestId('podcast-booking-b')).getByText('Payment required')).toBeInTheDocument();
    expect(within(screen.getByTestId('podcast-booking-c')).getByText('Paid')).toBeInTheDocument();
  });

  it('opens the studio booking form in a dialog and closes it with Escape', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: /new studio booking/i }));
    expect(screen.getByRole('dialog', { name: /reserve the studio/i })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /reserve the studio/i })).not.toBeInTheDocument();
  });

  it('warns about a clash with an existing booking and blocks the request', async () => {
    const user = userEvent.setup();
    renderPage();
    const start = local('2027-01-20T07:30:00Z');
    const end = local('2027-01-20T08:30:00Z');
    await fillSlot(user, { date: start.date, start: start.time, end: end.time });
    expect(await screen.findByText(/clashes with BKG-2026-000101/i)).toBeInTheDocument();
    expect(screen.getByText('Schedule conflict')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /request booking/i })).toBeDisabled();
  });

  it('warns when a class is scheduled in the studio', async () => {
    const user = userEvent.setup();
    renderPage();
    const start = local('2027-01-21T07:30:00Z');
    const end = local('2027-01-21T08:30:00Z');
    await fillSlot(user, { date: start.date, start: start.time, end: end.time });
    expect(await screen.findByText(/a class is scheduled/i)).toBeInTheDocument();
  });

  it('requests a slot that does not clash', async () => {
    const user = userEvent.setup();
    renderPage();
    await fillSlot(user, { date: '2027-01-25', start: '09:00', end: '10:00' });
    await user.click(screen.getByRole('button', { name: /request booking/i }));
    expect(await screen.findByText(/waiting for approval/i)).toBeInTheDocument();
  });

  it('sends the guests and equipment with the booking in one request', async () => {
    let sent;
    server.use(http.post(`${API_BASE_URL}/bookings`, async ({ request }) => {
      sent = await request.json();
      return HttpResponse.json({ status: 400, detail: 'stop here' }, { status: 400 }); // enough to capture the payload
    }));
    const user = userEvent.setup();
    renderPage();
    await fillSlot(user, { date: '2027-02-02', start: '09:00', end: '10:00' });
    await user.type(screen.getByLabelText(/equipment needed/i), '2 microphones');
    await user.click(screen.getByRole('button', { name: /request booking/i }));
    await screen.findByText(/stop here/);
    expect(sent.guestIds).toHaveLength(1);
    expect(sent.purposeDetail).toMatch(/Equipment needed: 2 microphones/);
  });

  it('shows the server\'s conflict message when the booking is refused', async () => {
    server.use(http.post(`${API_BASE_URL}/bookings`, () =>
      HttpResponse.json({ status: 409, detail: 'The facility is already booked for that time.' }, { status: 409 })));
    const user = userEvent.setup();
    renderPage();
    await fillSlot(user, { date: '2027-02-03', start: '09:00', end: '10:00' });
    await user.click(screen.getByRole('button', { name: /request booking/i }));
    expect(await screen.findByText(/already booked for that time/i)).toBeInTheDocument();
  });

  it('lets an administrator approve a pending studio booking and hides the decision for the officer', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <PodcastBookingPage token="test-token" roles={['ROLE_ADMINISTRATOR']} />
          <Toaster />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const approve = (await screen.findAllByRole('button', { name: /^approve$/i }))[0];
    await user.click(approve);
    expect(await screen.findByText(/approved$/i, { selector: '[data-title]' })).toBeInTheDocument();
  });

  it('does not show approve controls to the multimedia officer', async () => {
    renderPage();
    await screen.findByText(/upcoming studio bookings/i);
    expect(screen.queryByRole('button', { name: /^approve$/i })).not.toBeInTheDocument();
  });

  it('lets an administrator reschedule a studio booking from the edit dialog', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <PodcastBookingPage token="test-token" roles={['ROLE_ADMINISTRATOR']} />
          <Toaster />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await user.click((await screen.findAllByRole('button', { name: /^edit bkg-/i }))[0]);
    const dialog = await screen.findByRole('dialog', { name: /edit studio booking/i });
    expect(within(dialog).getByRole('button', { name: /save changes/i })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText(/^date/i), { target: { value: '2027-06-01' } });
    await user.click(within(dialog).getByRole('button', { name: /save changes/i }));
    expect(await screen.findByText(/updated$/i)).toBeInTheDocument();
  });

  it('opens a details window when a booking row is tapped', async () => {
    const user = userEvent.setup();
    renderPage();
    const row = (await screen.findAllByRole('row', { name: /view details of bkg-/i }))[0];
    await user.click(row);
    const dialog = await screen.findByRole('dialog', { name: /.+/ });
    expect(within(dialog).getByText(/^BKG-/)).toBeInTheDocument();
    expect(within(dialog).getByText('Studio')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: /close details/i })).not.toBeInTheDocument();
  });
});
