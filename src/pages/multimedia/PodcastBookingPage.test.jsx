import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { http, HttpResponse } from 'msw';
import { server } from '@/mocks/server';
import { API_BASE_URL } from '@/services/api-client';
import { PodcastBookingPage } from './PodcastBookingPage';

function renderPage(roles) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <PodcastBookingPage token="test-token" roles={roles} />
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

  it('shows the clash the server reports even when the browser check saw none', async () => {
    server.use(http.post(`${API_BASE_URL}/bookings`, () => HttpResponse.json({
      status: 409,
      title: 'Conflict',
      detail: 'The studio is already booked at that time.',
      code: 'BOOKING_CONFLICT',
      conflicts: [{ kind: 'BOOKING', reference: 'BKG-2026-000777', title: 'Podcast: Late addition', startsAt: '2027-01-25T06:00:00Z', endsAt: '2027-01-25T08:00:00Z' }],
    }, { status: 409 })));
    const user = userEvent.setup();
    renderPage();
    await fillSlot(user, { date: '2027-02-08', start: '09:00', end: '10:00' });
    await user.click(screen.getByRole('button', { name: /request booking/i }));

    const dialog = screen.getByRole('dialog', { name: /reserve the studio/i });
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(/the studio is no longer free at this time/i);
    expect(alert).toHaveTextContent('The studio is already booked at that time.');
    expect(alert).toHaveTextContent(/booked: BKG-2026-000777 "Podcast: Late addition"/i);
    expect(screen.queryByText(/waiting for approval/i)).not.toBeInTheDocument();
  });

  it('explains a server clash when rescheduling from the edit dialog', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    server.use(http.post(`${API_BASE_URL}/bookings/:id/reschedule`, () => HttpResponse.json({
      status: 409, detail: 'The studio is already booked at that time.', code: 'BOOKING_CONFLICT',
      conflicts: [{ kind: 'TIMETABLE', reference: null, title: 'Media lab class', startsAt: '2027-06-01T07:00:00Z', endsAt: '2027-06-01T09:00:00Z' }],
    }, { status: 409 })));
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
    fireEvent.change(within(dialog).getByLabelText(/^date/i), { target: { value: '2027-06-01' } });
    await user.click(within(dialog).getByRole('button', { name: /save changes/i }));
    expect(await screen.findByText(/that time clashes with another session/i)).toBeInTheDocument();
    expect(screen.getByText(/class: "media lab class"/i)).toBeInTheDocument();
  });

  it('sends the guests with the booking so no separate link call is needed', async () => {
    let createBody;
    let linkCalls = 0;
    server.events.on('request:start', async ({ request }) => {
      if (request.method === 'POST' && new URL(request.url).pathname.endsWith('/bookings')) createBody = await request.clone().json();
      if (request.method === 'PUT' && request.url.includes('/participants')) linkCalls += 1;
    });
    const user = userEvent.setup();
    renderPage();
    await fillSlot(user, { date: '2027-02-09', start: '09:00', end: '10:00' });
    await user.click(screen.getByRole('button', { name: /request booking/i }));

    expect(await screen.findByText(/waiting for approval/i)).toBeInTheDocument();
    expect(createBody.participantIds).toHaveLength(1);
    expect(linkCalls).toBe(0);
    expect(screen.queryByText(/guests are not linked/i)).not.toBeInTheDocument();
    server.events.removeAllListeners();
  }, 15000);

  it('on an older backend, retries linking and offers a retry when it still fails', async () => {
    let linkAttempts = 0;
    server.use(
      // An older backend ignores participantIds and does not echo them back.
      http.post(`${API_BASE_URL}/bookings`, async ({ request }) => {
        const body = await request.json();
        return HttpResponse.json({
          id: 'bk-old', reference: 'BKG-2026-000901', facilityId: body.facilityId, facilityName: 'Podcast Studio',
          purpose: body.purpose, startsAt: body.startsAt, endsAt: body.endsAt, attendees: body.attendees,
          operator: body.operator, status: 'PENDING', createdAt: new Date().toISOString(),
        }, { status: 201 });
      }),
      http.put(`${API_BASE_URL}/bookings/:id/participants`, () => {
        linkAttempts += 1;
        return linkAttempts <= 2
          ? HttpResponse.json({ status: 503, detail: 'Participants service is busy.' }, { status: 503 })
          : HttpResponse.json([]);
      }),
    );
    const user = userEvent.setup();
    renderPage();
    await fillSlot(user, { date: '2027-02-10', start: '09:00', end: '10:00' });
    await user.click(screen.getByRole('button', { name: /request booking/i }));

    const notice = await screen.findByText(/BKG-2026-000901 was saved, but its guests are not linked yet/i);
    expect(linkAttempts).toBe(2);
    expect(notice.closest('[role="alert"]')).toHaveTextContent(/participants service is busy/i);
    expect(screen.getByText(/ask an approver to reject BKG-2026-000901/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /retry linking guests/i }));
    expect(await screen.findByText(/guests linked to BKG-2026-000901/i)).toBeInTheDocument();
    expect(screen.queryByText(/guests are not linked yet/i)).not.toBeInTheDocument();
  }, 15000);

  it('lets an approver withdraw a booking whose guests could not be linked', async () => {
    let rejectBody;
    server.use(
      http.post(`${API_BASE_URL}/bookings`, async ({ request }) => {
        const body = await request.json();
        return HttpResponse.json({
          id: 'bk-old-2', reference: 'BKG-2026-000902', facilityId: body.facilityId, facilityName: 'Podcast Studio',
          purpose: body.purpose, startsAt: body.startsAt, endsAt: body.endsAt, attendees: body.attendees,
          status: 'PENDING', createdAt: new Date().toISOString(),
        }, { status: 201 });
      }),
      http.put(`${API_BASE_URL}/bookings/:id/participants`, () => HttpResponse.json({ status: 500, detail: 'Down.' }, { status: 500 })),
      http.post(`${API_BASE_URL}/bookings/bk-old-2/reject`, async ({ request }) => {
        rejectBody = await request.json();
        return HttpResponse.json({
          id: 'bk-old-2', reference: 'BKG-2026-000902', facilityId: 'fac-podcast', facilityName: 'Podcast Studio',
          purpose: 'Podcast: Listener Q&A', startsAt: '2027-02-11T06:00:00Z', endsAt: '2027-02-11T07:00:00Z', attendees: 1,
          status: 'REJECTED', createdAt: new Date().toISOString(),
        });
      }),
    );
    const user = userEvent.setup();
    renderPage(['ROLE_ADMINISTRATOR']);
    await fillSlot(user, { date: '2027-02-11', start: '09:00', end: '10:00' });
    await user.click(screen.getByRole('button', { name: /request booking/i }));
    await user.click(await screen.findByRole('button', { name: /withdraw booking/i }));

    expect(await screen.findByText(/BKG-2026-000902 withdrawn/i)).toBeInTheDocument();
    expect(rejectBody.reason).toMatch(/guests could not be linked/i);
  }, 15000);

  it('shows no payment badge until the server says whether payment applies', async () => {
    renderPage();
    await screen.findAllByRole('row', { name: /view details of bkg-/i });
    expect(screen.queryByText(/^(free|paid|requires payment)$/i)).not.toBeInTheDocument();
  });

  it('badges each booking and holds approval until a required payment is confirmed', async () => {
    const base = { facilityId: 'fac-podcast', facilityName: 'Podcast Studio', attendees: 2, status: 'PENDING', createdAt: '2026-11-01T08:00:00Z' };
    server.use(http.get(`${API_BASE_URL}/bookings`, () => HttpResponse.json({
      page: 0, size: 100, totalElements: 2, totalPages: 1,
      items: [
        { ...base, id: 'b-pay', reference: 'BKG-PAY', purpose: 'Podcast: Paid show', startsAt: '2027-03-01T07:00:00Z', endsAt: '2027-03-01T08:00:00Z', paymentRequired: true, paymentStatus: 'AWAITING_PROOF' },
        { ...base, id: 'b-free', reference: 'BKG-FREE', purpose: 'Podcast: Student show', startsAt: '2027-03-02T07:00:00Z', endsAt: '2027-03-02T08:00:00Z', paymentRequired: false },
      ],
    })));
    renderPage(['ROLE_ADMINISTRATOR']);
    const paid = await screen.findByTestId('podcast-booking-b-pay');
    expect(within(paid).getByText('Requires payment')).toBeInTheDocument();
    expect(within(paid).getByRole('button', { name: /^approve$/i })).toBeDisabled();
    const free = screen.getByTestId('podcast-booking-b-free');
    expect(within(free).getByText('Free')).toBeInTheDocument();
    expect(within(free).getByRole('button', { name: /^approve$/i })).toBeEnabled();
  });

  it('captures head count and equipment, and keeps the count within the studio capacity', async () => {
    let createBody;
    server.events.on('request:start', async ({ request }) => {
      if (request.method === 'POST' && new URL(request.url).pathname.endsWith('/bookings')) createBody = await request.clone().json();
    });
    const user = userEvent.setup();
    renderPage();
    await fillSlot(user, { date: '2027-02-12', start: '09:00', end: '10:00' });
    const people = screen.getByLabelText(/people in the studio \(up to 6\)/i);

    await user.type(people, '9');
    expect(screen.getByText('Podcast Studio holds 6 people at most.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /request booking/i })).toBeDisabled();

    await user.clear(people);
    await user.type(people, '4');
    await user.click(screen.getByRole('checkbox', { name: 'Microphones' }));
    await user.click(screen.getByRole('checkbox', { name: 'Cameras' }));
    await user.click(screen.getByRole('button', { name: /request booking/i }));

    expect(await screen.findByText(/waiting for approval/i)).toBeInTheDocument();
    expect(createBody.attendees).toBe(4);
    expect(createBody.equipmentNeeded).toEqual(['MICROPHONES', 'CAMERAS']);
    expect(createBody.purposeDetail).toContain('Equipment: Microphones, Cameras');
    server.events.removeAllListeners();
  }, 15000);
});
