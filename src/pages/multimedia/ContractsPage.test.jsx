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

  it('rejects an empty signed contract file with a clear message', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('contract-row-ct-2'));
    const dialog = await screen.findByRole('dialog');
    await user.upload(within(dialog).getByLabelText(/signed contract/i), new File([], 'empty.pdf', { type: 'application/pdf' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/file is empty/i);
    expect(within(dialog).getByRole('button', { name: /upload & mark signed/i })).toBeDisabled();
  });

  it('filters to contracts that need chasing', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByTestId('contract-row-ct-1');
    await user.click(screen.getByRole('button', { name: /unsigned, event passed/i }));
    expect(screen.getByTestId('contract-row-ct-2')).toBeInTheDocument();
    expect(screen.queryByTestId('contract-row-ct-1')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /payment date passed/i }));
    expect(screen.getByTestId('contract-row-ct-1')).toBeInTheDocument();
    expect(screen.queryByTestId('contract-row-ct-2')).not.toBeInTheDocument();
  });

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

  // keep last: it signs ct-2 in the shared mock data
  it('signs a draft only by uploading the signed contract, then shows the file', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('contract-row-ct-2'));
    const dialog = await screen.findByRole('dialog');

    // no typed ID any more, and nothing to click until a file is chosen
    expect(within(dialog).queryByLabelText(/document id/i)).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /upload & mark signed/i })).toBeDisabled();

    const file = new File(['%PDF-1.4 signed'], 'gala-signed.pdf', { type: 'application/pdf' });
    await user.upload(within(dialog).getByLabelText(/signed contract/i), file);
    expect(within(dialog).getByText(/gala-signed\.pdf/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /upload & mark signed/i }));

    expect(await within(dialog).findByRole('button', { name: /start coverage/i })).toBeInTheDocument();
    expect(await within(dialog).findByText('Signed contract MCTR-2026-0002')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /download/i })).toBeInTheDocument();
  }, 15000);
});
