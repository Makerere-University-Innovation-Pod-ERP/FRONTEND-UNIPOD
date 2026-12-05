import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ContractsPage } from './ContractsPage';

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ContractsPage token="test-token" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ContractsPage', () => {
  it('renders the contract list with codes and status badges', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: /event-coverage contracts/i })).toBeInTheDocument();
    expect(screen.getByText(/multimedia · event coverage/i)).toBeInTheDocument();
    const row = await screen.findByTestId('contract-row-ct-1');
    expect(screen.getByRole('table', { name: /event-coverage contracts/i })).toBeInTheDocument();
    expect(within(row).getByText('MCTR-2026-0001')).toBeInTheDocument();
    expect(within(row).getByText('Signed')).toBeInTheDocument();
    expect(within(screen.getByTestId('contract-row-ct-2')).getByText('Draft')).toBeInTheDocument();
  });

  it('filters contracts by status and searches the register', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: /draft 1/i }));
    expect(screen.getByTestId('contract-row-ct-2')).toBeInTheDocument();
    expect(screen.queryByTestId('contract-row-ct-1')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /all contracts 2/i }));
    await user.type(screen.getByRole('searchbox', { name: /search contracts/i }), 'MCTR-2026-0001');
    expect(screen.getByTestId('contract-row-ct-1')).toBeInTheDocument();
    expect(screen.queryByTestId('contract-row-ct-2')).not.toBeInTheDocument();
  }, 15000);

  it('opens contract details from the keyboard', async () => {
    const user = userEvent.setup();
    renderPage();

    const row = await screen.findByTestId('contract-row-ct-2');
    row.focus();
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('opens the new contract form in a dialog and closes it with Escape', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: /new contract/i }));
    expect(screen.getByRole('dialog', { name: /new event-coverage contract/i })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /new event-coverage contract/i })).not.toBeInTheDocument();
  });

  it('refuses to sign a draft until a signed document ID is given, then signs it', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('contract-row-ct-2'));
    const dialog = await screen.findByRole('dialog');

    await user.click(within(dialog).getByRole('button', { name: /mark signed/i }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/signed contract document/i);

    await user.type(within(dialog).getByLabelText(/signed contract document id/i), '6a1f3c2e-0000-4000-8000-000000000099');
    await user.click(within(dialog).getByRole('button', { name: /mark signed/i }));

    expect(await within(dialog).findByRole('button', { name: /start coverage/i })).toBeInTheDocument();
  }, 15000);

  it('only offers the transitions the backend allows', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('contract-row-ct-1'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: /start coverage/i })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /mark completed/i })).not.toBeInTheDocument();
  });

  it('creates a contract with a payment date and assigned staff', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: /new contract/i }));
    const dialog = screen.getByRole('dialog', { name: /new event-coverage contract/i });
    await user.type(within(dialog).getByLabelText('Client*'), 'Nile Breweries Foundation');
    await user.type(within(dialog).getByLabelText('Event*'), 'Community Water Project Launch');
    fireEvent.change(within(dialog).getByLabelText(/event date/i), { target: { value: '2026-12-10' } });
    await user.type(within(dialog).getByLabelText('Place'), 'Jinja Community Hall');
    await user.type(within(dialog).getByLabelText(/agreed price/i), '500000');
    await user.type(within(dialog).getByLabelText(/assigned staff/i), 'Katia Birungi, Daniel Kato');
    await user.click(within(dialog).getByRole('button', { name: /add payment date/i }));
    const milestone = within(dialog).getByTestId('milestone-0');
    await user.type(within(milestone).getByLabelText('Label'), 'Deposit');
    fireEvent.change(within(milestone).getByLabelText(/due date/i), { target: { value: '2026-12-01' } });
    await user.click(within(dialog).getByRole('button', { name: /create contract/i }));

    expect(await screen.findByText('Nile Breweries Foundation')).toBeInTheDocument();
  }, 15000);
});
