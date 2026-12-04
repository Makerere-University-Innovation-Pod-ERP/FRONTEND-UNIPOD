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
  });

  it('shows the faulty item as already flagged instead of offering to report it again', async () => {
    renderPage();

    await screen.findByText('Aputure 120d II LED Light Kit');
    expect(screen.getByText('Fault reported')).toBeInTheDocument();
  });

  it('links to the equipment lending page', async () => {
    renderPage();

    expect(await screen.findByRole('link', { name: /take equipment out/i })).toHaveAttribute('href', '/multimedia/equipment/lending');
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
});
