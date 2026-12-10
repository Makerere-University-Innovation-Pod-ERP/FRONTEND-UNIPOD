import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { EquipmentListPage } from './EquipmentListPage';

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <EquipmentListPage token="mock-token" roles={['ROLE_MULTIMEDIA_OFFICER']} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('EquipmentListPage', () => {
  it('renders the equipment register with state badges', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: /equipment register/i })).toBeInTheDocument();
    expect(await screen.findByText('Canon EOS R6 Mirrorless Camera')).toBeInTheDocument();
    expect(screen.getByText('MM-CAM-001')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /multimedia equipment register/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /faulty 1/i })).toBeInTheDocument();
  });

  it('filters equipment by state and searches by name or asset tag', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: /faulty 1/i }));
    expect(screen.getByTestId('equipment-row-eq-5')).toBeInTheDocument();
    expect(screen.queryByTestId('equipment-row-eq-1')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /all equipment 5/i }));
    await user.type(screen.getByRole('searchbox', { name: /search equipment/i }), 'MM-CAM-001');
    expect(screen.getByTestId('equipment-row-eq-1')).toBeInTheDocument();
    expect(screen.queryByTestId('equipment-row-eq-5')).not.toBeInTheDocument();
  });

  it('shows the faulty item as already flagged instead of offering to report it again', async () => {
    renderPage();

    await screen.findByText('Aputure 120d II LED Light Kit');
    expect(screen.getByText('Fault reported')).toBeInTheDocument();
  });

  it('no longer offers the equipment lending page', async () => {
    renderPage();

    await screen.findByRole('heading', { level: 1, name: /equipment register/i });
    expect(screen.queryByRole('link', { name: /take equipment out/i })).not.toBeInTheDocument();
  });

  it('closes the equipment fault dialog with Escape', async () => {
    const user = userEvent.setup();
    renderPage();

    const row = await screen.findByTestId('equipment-row-eq-1');
    await user.click(within(row).getByRole('button', { name: /report fault/i }));
    expect(await screen.findByRole('dialog', { name: /report a fault/i })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /report a fault/i })).not.toBeInTheDocument();
  });

  it('reports an equipment fault in a dialog and confirms the update', async () => {
    const user = userEvent.setup();
    renderPage();

    const row = await screen.findByTestId('equipment-row-eq-1');
    await user.click(within(row).getByRole('button', { name: /report fault/i }));
    const dialog = await screen.findByRole('dialog', { name: /report a fault/i });
    expect(within(dialog).getByLabelText(/^equipment/i)).toHaveValue('eq-1');
    await user.type(within(dialog).getByLabelText(/description/i), 'Battery cover is loose.');
    await user.click(within(dialog).getByRole('button', { name: /report fault/i }));

    expect(await screen.findByRole('status')).toHaveTextContent(/fault reported for canon eos r6 mirrorless camera/i);
  });

  it('tracks assignment and resolves a fault through its repair history', async () => {
    const user = userEvent.setup();
    renderPage();

    const equipmentRow = await screen.findByRole('row', { name: /aputure 120d ii led light kit/i });
    await user.click(within(equipmentRow).getByRole('button', { name: /repair history/i }));
    const history = await screen.findByRole('region', { name: /equipment repair history/i });
    expect(await within(history).findByText('Ballast flickers intermittently.')).toBeInTheDocument();

    await user.selectOptions(within(history).getByLabelText(/repair status/i), 'IN_REPAIR');
    await user.type(within(history).getByLabelText(/assigned technician/i), 'Jamie Repair');
    await user.click(within(history).getByRole('button', { name: /update repair/i }));
    expect(await within(history).findByText('IN REPAIR')).toBeInTheDocument();
    expect(within(history).getByText('Jamie Repair')).toBeInTheDocument();

    await user.selectOptions(within(history).getByLabelText(/repair status/i), 'RESOLVED');
    await user.type(within(history).getByLabelText(/resolution note/i), 'Replaced ballast.');
    await user.click(within(history).getByRole('button', { name: /update repair/i }));

    expect(await within(history).findByText('RESOLVED')).toBeInTheDocument();
    expect(await within(equipmentRow).findByText('Available')).toBeInTheDocument();
    expect(within(history).getByText('Replaced ballast.')).toBeInTheDocument();
  }, 15000);

  it('opens a details window when a row is clicked and closes it with Escape', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByText('Canon EOS R6 Mirrorless Camera'));
    const details = await screen.findByRole('dialog', { name: 'Canon EOS R6 Mirrorless Camera' });
    expect(within(details).getByText('MM-CAM-001')).toBeInTheDocument();
    expect(within(details).getByRole('region', { name: /equipment repair history/i })).toBeInTheDocument();
    expect(within(details).getByRole('button', { name: /edit asset/i })).toBeInTheDocument();
    expect(within(details).getByRole('button', { name: /delete asset/i })).toBeInTheDocument();
    expect(within(details).getByRole('button', { name: /^close$/i })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Canon EOS R6 Mirrorless Camera' })).not.toBeInTheDocument();
  });

  it('opens the details window from the keyboard', async () => {
    const user = userEvent.setup();
    renderPage();

    const row = await screen.findByTestId('equipment-row-eq-1');
    row.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('dialog', { name: 'Canon EOS R6 Mirrorless Camera' })).toBeInTheDocument();
  });

  it('asks for confirmation inside the details window before deleting an asset', async () => {
    const user = userEvent.setup();
    renderPage();

    const row = await screen.findByTestId('equipment-row-eq-1');
    await user.click(within(row).getByRole('button', { name: /delete asset/i }));
    const details = await screen.findByRole('dialog', { name: 'Canon EOS R6 Mirrorless Camera' });
    const confirm = within(details).getByRole('group', { name: /confirm delete/i });
    expect(confirm).toHaveTextContent(/this cannot be undone/i);

    await user.click(within(confirm).getByRole('button', { name: /keep asset/i }));
    expect(within(details).queryByRole('group', { name: /confirm delete/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('equipment-row-eq-1')).toBeInTheDocument();
  });

  it('shows the page guide on the first visit only and leaves a small help button afterwards', async () => {
    const user = userEvent.setup();
    window.localStorage.removeItem('equipment-register-guide-dismissed');
    renderPage();

    const guide = await screen.findByRole('dialog', { name: /manage the register/i });
    for (let step = 0; step < 2; step += 1) {
      await user.click(within(guide).getByRole('button', { name: /next/i }));
    }
    await user.click(within(guide).getByRole('button', { name: /finish/i }));

    expect(window.localStorage.getItem('equipment-register-guide-dismissed')).toBe('true');
    const trigger = await screen.findByRole('button', { name: /how to use this page/i });
    expect(trigger).toHaveClass('is-compact');
    await user.click(trigger);
    expect(await screen.findByRole('dialog', { name: /manage the register/i })).toBeInTheDocument();
  });

  it('keeps focus in the add-asset form while typing', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: /add asset/i }));
    const dialog = await screen.findByRole('dialog', { name: /add equipment/i });
    const name = within(dialog).getByLabelText(/^name/i);
    await user.type(name, 'Sony A7 III');
    expect(name).toHaveValue('Sony A7 III');
    expect(name).toHaveFocus();
    await user.type(within(dialog).getByLabelText(/^asset tag/i), 'MM-CAM-014');
    expect(within(dialog).getByLabelText(/^asset tag/i)).toHaveValue('MM-CAM-014');
  });
});
