import { describe, expect, it } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { TrainingMentorshipPage } from './TrainingMentorshipPage';

function renderPage(roles = ['ROLE_ADMINISTRATOR'], variant = 'training') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <TrainingMentorshipPage token="test-token" roles={roles} variant={variant} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('TrainingMentorshipPage', () => {
  it('renders the heading and the 3 KPI cards', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: /training & mentorship/i })).toBeInTheDocument();
    expect(screen.getByText('UPCOMING SESSIONS')).toBeInTheDocument();
    expect(screen.getByText('SEATS FILLED')).toBeInTheDocument();
    expect(screen.getByText('MENTORSHIP FOLLOW-UPS')).toBeInTheDocument();
    const pageChildren = Array.from(document.querySelector('.training-page').children);
    expect(pageChildren.indexOf(document.querySelector('.training-kpi-grid')))
      .toBeLessThan(pageChildren.indexOf(document.querySelector('.training-availability-spotlight')));
  });

  it('lists sessions from the overview with their fee', async () => {
    renderPage();
    const row = await screen.findByTestId('session-row-ts-1');
    expect(within(row).getByText('Intro to CNC Safety')).toBeInTheDocument();
    expect(within(row).getByText(/UGX 60,000/)).toBeInTheDocument();
    expect(within(screen.getByTestId('session-row-ts-2')).getByText(/Student free/)).toBeInTheDocument();
  });

  it('keeps a paid seat pending until Finance verifies payment', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('session-row-ts-1'));
    const dialog = await screen.findByRole('dialog');

    const pending = within(dialog).getByTestId('participant-p-1');
    expect(within(pending).getByText('Pending payment')).toBeInTheDocument();
    expect(within(pending).getByText('Awaiting Finance verification')).toBeInTheDocument();
    expect(within(pending).getByLabelText(/attendance for daniel kato/i)).toBeDisabled();
    expect(within(pending).queryByRole('button', { name: /confirm payment/i })).not.toBeInTheDocument();
  });

  it('shows passed safety attendance as locked instead of a disabled dropdown', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('session-row-ts-1'));
    const dialog = await screen.findByRole('dialog');
    const participant = within(dialog).getByTestId('participant-p-2');

    await user.click(within(participant).getByRole('button', { name: /mark passed/i }));

    expect(await within(participant).findByText('Present · locked')).toHaveAttribute(
      'title',
      'Attendance stays Present after a participant passes.',
    );
    expect(within(participant).queryByRole('combobox', { name: /attendance for lydia nakanwagi/i })).not.toBeInTheDocument();
  });

  it('signs up a participant on a free session as confirmed', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('session-row-ts-2'));
    const dialog = await screen.findByRole('dialog');

    await user.type(within(dialog).getByRole('combobox', { name: /submitter account/i }), 'joan');
    await user.click(await within(dialog).findByRole('button', { name: /joan nakazzi/i }));
    await user.type(within(dialog).getByLabelText(/department or course/i), 'BSc Software Engineering');
    const acceptances = await within(dialog).findAllByLabelText(/participant has read and accepted this rule/i);
    for (const acceptance of acceptances) await user.click(acceptance);
    await user.click(within(dialog).getByRole('button', { name: /^sign up$/i }));

    expect(await within(dialog).findByText('Joan Nakazzi')).toBeInTheDocument();
    expect(within(dialog).getAllByText('Confirmed').length).toBeGreaterThan(0);
  });

  it('creates a session with a department, real date-time and fee', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: /new session/i }));
    const dialog = await screen.findByRole('dialog');

    await user.type(within(dialog).getByLabelText(/^title$/i), 'Podcast Mixing Workshop');
    await user.type(within(dialog).getByLabelText(/facilitator/i), 'Katia Birungi');
    await user.type(within(dialog).getByLabelText(/^date & time/i), '2026-12-10T14:00');
    await user.type(within(dialog).getByLabelText(/venue/i), 'Multimedia Studio A');
    await user.selectOptions(await within(dialog).findByLabelText(/^department$/i), 'Multimedia');
    await user.type(within(dialog).getByLabelText(/capacity/i), '12');
    await user.type(within(dialog).getByLabelText(/student fee/i), '50000');
    await user.type(within(dialog).getByLabelText(/public fee/i), '75000');
    await user.click(within(dialog).getByRole('button', { name: /create session/i }));

    expect(await screen.findByText('Podcast Mixing Workshop')).toBeInTheDocument();
  });

  it('blocks session creation until the required fields are filled', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: /new session/i }));
    const dialog = await screen.findByRole('dialog');
    const submit = within(dialog).getByRole('button', { name: /create session/i });
    expect(submit).toBeDisabled();
    expect(dialog).toHaveTextContent('Still needed: title, department, facilitator, capacity, date and time, venue.');

    await user.type(within(dialog).getByLabelText(/capacity/i), '0');
    expect(dialog).toHaveTextContent('Must be at least 1 seat.');
    expect(within(dialog).getByLabelText(/capacity/i)).toHaveAttribute('aria-invalid', 'true');
    expect(submit).toBeDisabled();
  });

  it('opens instructor scheduling in a dedicated dialog and closes it with Escape', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: /manage availability/i }));
    const dialog = await screen.findByRole('dialog', { name: /instructor availability/i });

    expect(within(dialog).getByRole('heading', { name: /add a weekly time window/i })).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/instructor/i)).toBeInTheDocument();
    const effectiveToButton = within(dialog).getByRole('button', { name: /effective to \(optional\)/i });
    await user.click(effectiveToButton);
    expect(await screen.findByRole('grid')).toBeInTheDocument();
    expect(document.querySelector('.submission-date-picker__content')).toBeInTheDocument();

    await user.click(effectiveToButton);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('guides the user while they fill in an availability window', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: /manage availability/i }));
    const dialog = await screen.findByRole('dialog', { name: /instructor availability/i });
    const submit = within(dialog).getByRole('button', { name: /add availability/i });

    expect(submit).toBeDisabled();
    expect(dialog).toHaveTextContent('Still needed: instructor name.');

    await user.type(within(dialog).getByLabelText(/instructor/i), 'Zed Testperson');
    expect(submit).toBeEnabled();
    expect(dialog).toHaveTextContent(/Zed Testperson is available every Monday, 09:00.17:00 \(8 hours\)/);
    expect(dialog).toHaveTextContent(/First session day: Mon/);

    fireEvent.change(within(dialog).getByLabelText(/available until/i), { target: { value: '08:00' } });
    expect(dialog).toHaveTextContent('Must be later than 09:00.');
    expect(submit).toBeDisabled();
  });

  it('lets Navi open the availability dialog, fill it in and save only after a yes', async () => {
    window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
    const user = userEvent.setup();
    renderPage(['ROLE_MULTIMEDIA_OFFICER']);
    await user.click(await screen.findByRole('button', { name: /open navi/i }));
    await user.click(screen.getByLabelText('Message for Navi'));
    await user.paste('Add Zed Testperson on Wednesdays from 10am to 1pm from today, no end date');
    await user.keyboard('{Enter}');

    const dialog = await screen.findByRole('dialog', { name: /instructor availability/i });
    expect(await screen.findByText('Is everything correct? Shall I add it?')).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/instructor/i)).toHaveValue('Zed Testperson');
    expect(within(dialog).getByLabelText(/day of week/i)).toHaveValue('WEDNESDAY');
    expect(within(dialog).getByLabelText(/available from/i)).toHaveValue('10:00');
    expect(within(dialog).getByLabelText(/available until/i)).toHaveValue('13:00');
    expect(dialog).toHaveTextContent(/Zed Testperson is available every Wednesday, 10:00.13:00 \(3 hours\)/);

    await user.click(screen.getByRole('button', { name: 'Yes, add it' }));
    expect(await screen.findByText('Anything else?')).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/instructor/i)).toHaveValue(''); // form reset after the save
  });

  it('only links to machine booking for CNC owners or administrators', async () => {
    const { unmount } = renderPage(['ROLE_MULTIMEDIA_OFFICER'], 'safety');
    expect(await screen.findByRole('heading', { name: 'Safety Course' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /book a machine/i })).not.toBeInTheDocument();
    unmount();

    renderPage(['ROLE_CNC_DOMAIN_OWNER'], 'safety');
    expect(await screen.findByRole('link', { name: /book a machine/i })).toHaveAttribute('href', '/cnc/machines/book');
  });
});
