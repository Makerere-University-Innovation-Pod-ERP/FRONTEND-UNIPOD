import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { server } from '@/mocks/server';
import { API_BASE_URL } from '@/services/api-client';
import { EquipmentLendingPage } from './EquipmentLendingPage';

const MANAGER_ROLES = ['ROLE_MULTIMEDIA_OFFICER'];

function renderPage(roles = MANAGER_ROLES) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <EquipmentLendingPage token="test-token" roles={roles} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('EquipmentLendingPage', () => {
  it('lists the real equipment loans and takes the overdue flag from the server', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: /take equipment out/i })).toBeInTheDocument();
    const row = await screen.findByTestId('loan-row-LOAN-000002');
    expect(within(row).getByText('Rode Wireless GO II Lavalier Mic Set')).toBeInTheDocument();
    expect(within(row).getByText('Overdue')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: /mark returned/i })).toBeInTheDocument(); // an overdue loan can still come back
  });

  it('filters loan records by status and searches the visible results', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: /pending 1/i }));
    expect(screen.getByTestId('loan-row-LOAN-000001')).toBeInTheDocument();
    expect(screen.queryByTestId('loan-row-LOAN-000002')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /all loans 3/i }));
    await user.type(screen.getByRole('searchbox', { name: /search loans/i }), 'Okello');
    expect(screen.getByTestId('loan-row-LOAN-000003')).toBeInTheDocument();
    expect(screen.queryByTestId('loan-row-LOAN-000001')).not.toBeInTheDocument();
  });

  it('shows a read-only view to roles that cannot manage loans', async () => {
    renderPage(['ROLE_OBSERVER']);
    expect(await screen.findByTestId('loan-row-LOAN-000001')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /request equipment loan/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^approve$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /mark returned/i })).not.toBeInTheDocument();
    expect(screen.getAllByText(/awaiting manager review/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/handled by the multimedia officer/i)).toBeInTheDocument();
  });

  it('requires the equipment, borrower and dates before submitting', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: /request equipment loan/i }));
    const dialog = await screen.findByRole('dialog', { name: /request equipment loan/i });
    fireEvent.submit(within(dialog).getByRole('button', { name: /submit for approval/i }).closest('form'));
    expect(await within(dialog).findByText(/are required/i)).toBeInTheDocument();
  });

  it('closes the new loan dialog with Escape', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: /request equipment loan/i }));
    expect(await screen.findByRole('dialog', { name: /request equipment loan/i })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /request equipment loan/i })).not.toBeInTheDocument();
  });

  it('shows the server message when a loan request is refused', async () => {
    server.use(http.post(`${API_BASE_URL}/operations/equipment/loans`, () =>
      HttpResponse.json({ status: 409, detail: 'Only 1 available.' }, { status: 409 })));
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: /request equipment loan/i }));
    const dialog = await screen.findByRole('dialog', { name: /request equipment loan/i });
    await user.selectOptions(await within(dialog).findByLabelText(/^equipment/i), 'eq-1');
    await user.type(within(dialog).getByLabelText(/^borrower name/i), 'Namubiru Claire');
    await user.type(within(dialog).getByLabelText(/^contact/i), '0772000000');
    fireEvent.change(within(dialog).getByLabelText(/^date out/i), { target: { value: '2027-03-01' } });
    fireEvent.change(within(dialog).getByLabelText(/expected return date/i), { target: { value: '2027-03-02' } });
    await user.click(within(dialog).getByRole('button', { name: /submit for approval/i }));
    expect(await within(dialog).findByText('Only 1 available.')).toBeInTheDocument();
  });

  // these three change the shared mock loans, so they run last, in order
  it('requests a new loan from the real register and declines it with a reason', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: /request equipment loan/i }));
    const dialog = await screen.findByRole('dialog', { name: /request equipment loan/i });
    await user.selectOptions(await within(dialog).findByLabelText(/^equipment/i), 'eq-2');
    await user.type(within(dialog).getByLabelText(/^borrower name/i), 'Namubiru Claire');
    await user.type(within(dialog).getByLabelText(/^contact/i), '0772000000');
    fireEvent.change(within(dialog).getByLabelText(/^date out/i), { target: { value: '2027-03-01' } });
    fireEvent.change(within(dialog).getByLabelText(/expected return date/i), { target: { value: '2027-03-02' } });
    await user.click(within(dialog).getByRole('button', { name: /submit for approval/i }));

    const row = (await screen.findByText('Namubiru Claire')).closest('tr');
    await user.click(within(row).getByRole('button', { name: /decline/i }));
    await user.type(screen.getByLabelText(/reason/i, { selector: 'textarea' }), 'Needed in studio that week.');
    await user.click(screen.getByRole('button', { name: /decline loan/i }));
    expect(await within(row).findByText('Declined', { selector: 'span.live-note' })).toBeInTheDocument();
  });

  it('approves a pending loan, which takes the item out', async () => {
    const user = userEvent.setup();
    renderPage();
    const row = await screen.findByTestId('loan-row-LOAN-000001');
    await user.click(within(row).getByRole('button', { name: /approve/i }));
    expect(await within(row).findByText('Out')).toBeInTheDocument();
  });

  it('records a return with a condition', async () => {
    const user = userEvent.setup();
    renderPage();
    const row = await screen.findByTestId('loan-row-LOAN-000002');
    await user.click(within(row).getByRole('button', { name: /mark returned/i }));
    await user.selectOptions(screen.getByLabelText(/condition on return/i), 'DAMAGED');
    await user.type(screen.getByLabelText(/condition note/i), 'Lens hood cracked.');
    await user.click(screen.getByRole('button', { name: /confirm return/i }));
    expect(await within(row).findByText('Returned')).toBeInTheDocument();
    expect(within(row).getByText(/back: damaged: lens hood cracked/i)).toBeInTheDocument();
  });
});
