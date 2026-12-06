import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { StudentsFollowedUpPage } from './StudentsFollowedUpPage';

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <StudentsFollowedUpPage token="test-token" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('StudentsFollowedUpPage', () => {
  it('uses the shared hero and provides an accessible follow-up detail action', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: /students followed up/i })).toBeInTheDocument();
    expect(await screen.findByText(/\d+ follow-ups tracked/)).toBeInTheDocument();
    expect(screen.getByText('MENTORSHIP WORKSPACE')).toBeInTheDocument();

    await user.click(await screen.findByRole('button', { name: 'Open follow-up for Patrick Otim' }));
    expect(await screen.findByRole('dialog', { name: 'IoT Cold Chain MVP Validation' })).toBeInTheDocument();
  });

  it('renders follow-ups from the backend enums as readable labels', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: /students followed up/i })).toBeInTheDocument();
    const row = await screen.findByTestId('followup-row-mf-2');
    expect(within(row).getByText('Patrick Otim')).toBeInTheDocument();
    expect(within(row).getByText('Action Required')).toBeInTheDocument();
    expect(within(row).getByText('Urgent')).toBeInTheDocument();
  });

  it('searches the register and filters it by status', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByTestId('followup-row-mf-2');

    await user.type(screen.getByRole('searchbox', { name: 'Search follow-ups' }), 'Patrick');
    expect(screen.getByTestId('followup-row-mf-2')).toBeInTheDocument();
    expect(screen.queryByTestId('followup-row-mf-3')).not.toBeInTheDocument();

    await user.clear(screen.getByRole('searchbox', { name: 'Search follow-ups' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search follow-ups' }), 'zzzz-no-match');
    expect(await screen.findByText('No matching follow-ups')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    const chips = screen.getByRole('group', { name: 'Filter by status' });
    await user.click(within(chips).getByRole('button', { name: /^completed/i }));
    expect(screen.queryByTestId('followup-row-mf-2')).not.toBeInTheDocument();
  });

  it('opens a follow-up and updates its status', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('followup-row-mf-3'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Biogas Scrubbing Pilot Certification')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('radio', { name: /completed/i }));
    expect(await within(dialog).findByRole('radio', { name: /completed/i })).toBeChecked();
  });

  it('adds a new follow-up with a date', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: /add follow-up/i }));
    const dialog = await screen.findByRole('dialog');

    await user.type(within(dialog).getByLabelText(/title/i), 'Pitch deck review');
    await user.type(within(dialog).getByRole('combobox', { name: /mentee/i }), 'arthur');
    await user.click(await within(dialog).findByRole('button', { name: /arthur kanyike/i }));
    await user.type(within(dialog).getByLabelText(/^mentor$/i), 'Grace Namuli');
    await user.click(within(dialog).getByRole('button', { name: /follow-up date/i }));
    await user.click(await screen.findByRole('button', { name: /15/ }));
    await user.type(within(dialog).getByLabelText(/focus/i), 'Investor readiness');
    await user.click(within(dialog).getByRole('button', { name: /add follow-up/i }));

    expect(await screen.findByText('Arthur Kanyike')).toBeInTheDocument();
    // the newest follow-up is listed first
    const rows = screen.getAllByTestId(/^followup-row-/);
    expect(within(rows[0]).getByText('Arthur Kanyike')).toBeInTheDocument();
  });
});
