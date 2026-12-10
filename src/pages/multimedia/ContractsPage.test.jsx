import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { server } from '@/mocks/server';
import { API_BASE_URL } from '@/services/api-client';
import { resetContractMocks } from '@/mocks/handlers';
import { initialContracts } from '@/mocks/fixtures/contracts';
import { ContractsPage } from './ContractsPage';
import { localToday, overdueMilestones, scheduleCheck, unsignedPastEvent } from '@/lib/contracts';

function renderPage(roles = ['ROLE_MULTIMEDIA_OFFICER']) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ContractsPage token="test-token" roles={roles} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ContractsPage', () => {
  beforeEach(() => resetContractMocks());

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

    await user.click(screen.getByRole('button', { name: /all contracts 3/i }));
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

  it('keeps Mark signed disabled until the signed contract is uploaded, then shows the file and signs', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('contract-row-ct-2'));
    const dialog = await screen.findByRole('dialog');

    expect(within(dialog).queryByLabelText(/signed contract document id/i)).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /mark signed/i })).toBeDisabled();
    expect(within(dialog).getByText(/upload the signed contract to enable mark signed/i)).toBeInTheDocument();

    const file = new File(['%PDF-1.4 signed'], 'gala-contract-signed.pdf', { type: 'application/pdf' });
    await user.upload(within(dialog).getByLabelText(/upload signed contract/i), file);

    const attached = await within(dialog).findByTestId('contract-signed-file');
    expect(within(attached).getByText('gala-contract-signed.pdf')).toBeInTheDocument();
    expect(within(attached).getByRole('button', { name: /download gala-contract-signed\.pdf/i })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /mark signed/i })).toBeEnabled();

    await user.click(within(dialog).getByRole('button', { name: /mark signed/i }));
    expect(await within(dialog).findByRole('button', { name: /start coverage/i })).toBeInTheDocument();
    expect(within(dialog).getByText(/signed .* by test@unipod\.test/i)).toBeInTheDocument();
  }, 15000);

  it('rejects a file that is not a contract document before uploading', async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderPage();
    await user.click(await screen.findByTestId('contract-row-ct-2'));
    const dialog = await screen.findByRole('dialog');

    await user.upload(within(dialog).getByLabelText(/upload signed contract/i), new File(['x'], 'notes.exe', { type: 'application/octet-stream' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/pdf, word document or image/i);
    expect(within(dialog).getByRole('button', { name: /mark signed/i })).toBeDisabled();
  });

  it('explains when the server cannot take uploads yet', async () => {
    server.use(http.post(`${API_BASE_URL}/media/contracts/:id/document`, () => new HttpResponse(null, { status: 404 })));
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('contract-row-ct-2'));
    const dialog = await screen.findByRole('dialog');

    await user.upload(within(dialog).getByLabelText(/upload signed contract/i), new File(['%PDF'], 'signed.pdf', { type: 'application/pdf' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/does not accept contract uploads yet/i);
  });

  it('shows a contract signed before uploads existed as on file, with a download', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('contract-row-ct-1'));
    const dialog = await screen.findByRole('dialog');
    const attached = within(dialog).getByTestId('contract-signed-file');
    expect(within(attached).getByText(/signed contract on file/i)).toBeInTheDocument();
    expect(within(attached).getByRole('button', { name: /download signed contract/i })).toBeInTheDocument();
    expect(within(dialog).queryByLabelText(/upload signed contract/i)).not.toBeInTheDocument();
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

  it('flags over-scheduled payment dates as the officer types, without blocking the save', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: /new contract/i }));
    const dialog = screen.getByRole('dialog', { name: /new event-coverage contract/i });
    await user.type(within(dialog).getByLabelText(/agreed price/i), '500000');
    await user.click(within(dialog).getByRole('button', { name: /add payment date/i }));
    const first = within(dialog).getByTestId('milestone-0');
    await user.type(within(first).getByLabelText(/amount/i), '300000');

    expect(within(dialog).getByTestId('contracts-schedule-total')).toHaveTextContent('UGX 300,000 of UGX 500,000 scheduled · UGX 200,000 left');
    expect(within(dialog).queryByText(/more than the agreed price/i)).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /add payment date/i }));
    await user.type(within(within(dialog).getByTestId('milestone-1')).getByLabelText(/amount/i), '250000');

    expect(within(dialog).getByTestId('contracts-schedule-total')).toHaveClass('is-over');
    expect(within(dialog).getByRole('status')).toHaveTextContent('UGX 550,000, which is UGX 50,000 more than the agreed price');
    expect(within(dialog).getByRole('button', { name: /create contract/i })).toBeEnabled();
  }, 15000);

  it('explains why Edit and Delete are locked on a signed contract', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('contract-row-ct-1'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: /edit contract/i })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: /delete contract/i })).toBeDisabled();
    expect(within(dialog).getByText(/only draft contracts can be edited or deleted\. this contract is signed/i)).toBeInTheDocument();
  });

  it('locks contract changes for an account that cannot manage contracts', async () => {
    const user = userEvent.setup();
    renderPage(['ROLE_OBSERVER']);
    expect(await screen.findByRole('button', { name: /new contract/i })).toBeDisabled();
    await user.click(await screen.findByTestId('contract-row-ct-2'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: /edit contract/i })).toBeDisabled();
    expect(within(dialog).getByText(/your account cannot change event-coverage contracts/i)).toBeInTheDocument();
  });

  it('shows each milestone invoice and its payment state to Finance', async () => {
    const user = userEvent.setup();
    renderPage(['ROLE_FINANCE_OFFICER']);
    await user.click(await screen.findByTestId('contract-row-ct-3'));
    const dialog = await screen.findByRole('dialog');
    expect(await within(within(dialog).getByTestId('contract-milestone-0')).findByText('INV-2026-116 · Payment being checked')).toBeInTheDocument();
    expect(await within(within(dialog).getByTestId('contract-milestone-1')).findByText('INV-2026-115 · Awaiting payment')).toBeInTheDocument();
    expect(within(dialog).getByText('0 of 2 paid')).toBeInTheDocument();
    expect(within(dialog).getByText(/invoices have been raised for this contract/i)).toBeInTheDocument();
  });

  it('tells the Multimedia officer where invoice payment states live', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('contract-row-ct-3'));
    const dialog = await screen.findByRole('dialog');
    expect(within(within(dialog).getByTestId('contract-milestone-0')).getByText(/invoice raised · payment status is visible to finance/i)).toBeInTheDocument();
  });

  it('uses milestone invoices from the contract when the backend sends them', async () => {
    server.use(http.get(`${API_BASE_URL}/media/contracts`, () => HttpResponse.json([{
      ...initialContracts[2],
      milestoneInvoices: [
        { milestoneIndex: 0, invoiceId: 'inv-9', invoiceNumber: 'INV-2026-900', amount: 250000, status: 'RECEIPTED' },
      ],
    }])));
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('contract-row-ct-3'));
    const dialog = await screen.findByRole('dialog');
    expect(within(within(dialog).getByTestId('contract-milestone-0')).getByText('INV-2026-900 · Paid · receipted')).toBeInTheDocument();
    expect(within(within(dialog).getByTestId('contract-milestone-1')).getByText(/no invoice yet/i)).toBeInTheDocument();
    expect(within(dialog).getByText('1 of 2 paid')).toBeInTheDocument();
  });

  it('filters to contracts that need chasing and tags the rows', async () => {
    const user = userEvent.setup();
    renderPage();
    const chase = await screen.findByRole('group', { name: /contracts that need chasing/i });

    await user.click(within(chase).getByRole('button', { name: /unsigned, event passed 1/i }));
    expect(screen.getByTestId('contract-row-ct-2')).toBeInTheDocument();
    expect(within(screen.getByTestId('contract-row-ct-2')).getByText(/event passed, unsigned/i)).toBeInTheDocument();
    expect(screen.queryByTestId('contract-row-ct-1')).not.toBeInTheDocument();

    await user.click(within(chase).getByRole('button', { name: /overdue payments 2/i }));
    expect(screen.getByTestId('contract-row-ct-3')).toBeInTheDocument();
    expect(within(screen.getByTestId('contract-row-ct-3')).getByText('2 overdue')).toBeInTheDocument();
    expect(screen.queryByTestId('contract-row-ct-2')).not.toBeInTheDocument();

    await user.click(within(chase).getByRole('button', { name: /overdue payments/i }));
    expect(screen.getByTestId('contract-row-ct-2')).toBeInTheDocument();
  }, 15000);
});

describe('scheduleCheck', () => {
  it('compares the scheduled amounts with the agreed price', () => {
    expect(scheduleCheck('500000', ['200000', '', null])).toMatchObject({ scheduled: 200000, remaining: 300000, over: false, exact: false });
    expect(scheduleCheck(500000, [250000, 250000])).toMatchObject({ exact: true, over: false });
    expect(scheduleCheck(500000, [400000, 200000])).toMatchObject({ over: true, remaining: -100000 });
    expect(scheduleCheck('', [100])).toMatchObject({ over: false });
  });
});

describe('needs-chasing rules', () => {
  const base = { status: 'SIGNED', eventDate: '2026-12-20', milestonePaymentDates: [] };

  it('counts passed payment dates as overdue unless the backend reports them paid', () => {
    const contract = {
      ...base,
      milestonePaymentDates: [{ label: 'Deposit', date: '2026-12-01' }, { label: 'Balance', date: '2026-12-30' }, 'legacy note'],
    };
    expect(overdueMilestones(contract, '2026-12-11').map((item) => item.index)).toEqual([0]);
    expect(overdueMilestones({ ...contract, milestoneInvoices: [{ milestoneIndex: 0, invoiceId: 'i', status: 'PAID' }] }, '2026-12-11')).toEqual([]);
    expect(overdueMilestones({ ...contract, status: 'CANCELLED' }, '2026-12-11')).toEqual([]);
  });

  it('flags only drafts whose event date has passed', () => {
    expect(unsignedPastEvent({ ...base, status: 'DRAFT', eventDate: '2026-12-05' }, '2026-12-11')).toBe(true);
    expect(unsignedPastEvent({ ...base, status: 'DRAFT', eventDate: '2026-12-11' }, '2026-12-11')).toBe(false);
    expect(unsignedPastEvent({ ...base, status: 'SIGNED', eventDate: '2026-12-05' }, '2026-12-11')).toBe(false);
  });

  it('gives today in local time', () => {
    expect(localToday(new Date(2026, 11, 11, 23, 30))).toBe('2026-12-11');
  });
});
