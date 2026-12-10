import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { EquipmentLendingPage } from './EquipmentLendingPage';

const MANAGER_ROLES = ['ROLE_DEPARTMENT_COORDINATOR'];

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
  it('lists equipment loans from bookings and flags an overdue loan', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: /take equipment out/i })).toBeInTheDocument();
    expect(screen.getByText(/multimedia · equipment loans/i)).toBeInTheDocument();
    const row = await screen.findByTestId('loan-row-bk-2');
    expect(within(row).getByText('Canon R6 camera kit')).toBeInTheDocument();
    expect(within(row).getByText('Overdue')).toBeInTheDocument();
    expect(screen.queryByTestId('loan-row-bk-1')).not.toBeInTheDocument();
  });

  it('filters loan records by status and searches the visible results', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: /pending 1/i }));
    expect(screen.getByTestId('loan-row-bk-3')).toBeInTheDocument();
    expect(screen.queryByTestId('loan-row-bk-2')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /all loans 2/i }));
    await user.type(screen.getByRole('searchbox', { name: /search loans/i }), 'Canon R6');
    expect(screen.getByTestId('loan-row-bk-2')).toBeInTheDocument();
    expect(screen.queryByTestId('loan-row-bk-3')).not.toBeInTheDocument();
  });

  it('approves a pending loan, which takes the item out', async () => {
    const user = userEvent.setup();
    renderPage();
    const row = await screen.findByTestId('loan-row-bk-3');
    await user.click(within(row).getByRole('button', { name: /approve/i }));
    expect(await within(row).findByText('Out')).toBeInTheDocument();
  });

  it('records a return with a condition note', async () => {
    const user = userEvent.setup();
    renderPage();
    const row = await screen.findByTestId('loan-row-bk-2');
    await user.click(within(row).getByRole('button', { name: /mark returned/i }));
    await user.selectOptions(screen.getByLabelText(/condition on return/i), 'DAMAGED');
    await user.type(screen.getByLabelText(/condition note/i), 'Lens hood cracked.');
    await user.click(screen.getByRole('button', { name: /confirm return/i }));
    expect(await within(row).findByText('Returned')).toBeInTheDocument();
    expect(within(row).getByText(/back: damaged/i)).toBeInTheDocument();
  });

  it('requests a new loan, then declines it with a reason', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: /request equipment loan/i }));
    const dialog = await screen.findByRole('dialog', { name: /request equipment loan/i });
    await user.selectOptions(await within(dialog).findByLabelText(/kept at/i), 'fac-studio-a');
    await user.type(within(dialog).getByLabelText('Equipment*'), 'Zoom H6 recorder');
    await user.type(within(dialog).getByLabelText(/^borrower name/i), 'Namubiru Claire');
    fireEvent.change(within(dialog).getByLabelText(/^date out/i), { target: { value: '2027-03-01' } });
    fireEvent.change(within(dialog).getByLabelText(/expected return date/i), { target: { value: '2027-03-02' } });
    await user.click(within(dialog).getByRole('button', { name: /submit for approval/i }));

    const row = (await screen.findByText('Zoom H6 recorder')).closest('tr');
    await user.click(within(row).getByRole('button', { name: /decline/i }));
    await user.type(screen.getByLabelText(/reason/i, { selector: 'textarea' }), 'Needed in studio that week.');
    await user.click(screen.getByRole('button', { name: /decline loan/i }));
    expect(await within(row).findByText('Needed in studio that week.')).toBeInTheDocument();
  });

  it('requires the location, equipment and borrower before submitting', async () => {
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

  it('hides loan request and approval controls from multimedia officers', async () => {
    renderPage(['ROLE_MULTIMEDIA_OFFICER']);

    expect(await screen.findByTestId('loan-row-bk-2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /request equipment loan/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^approve$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /mark returned/i })).not.toBeInTheDocument();
    expect(screen.getByText(/awaiting manager review/i)).toBeInTheDocument();
    expect(screen.getByText(/handled by coordinators and administrators/i)).toBeInTheDocument();
  });
});
