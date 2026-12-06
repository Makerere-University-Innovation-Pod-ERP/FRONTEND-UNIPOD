import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { PaymentVerificationPage } from './PaymentVerificationPage';

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/finance/payments']}>
        <PaymentVerificationPage token="mock-token" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  window.localStorage.setItem('finance-payments-guide-dismissed', 'true');
});

describe('PaymentVerificationPage', () => {
  it('shows the hero, stage counters and every invoice', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: /payment verification/i })).toBeInTheDocument();
    expect(await screen.findByText('INV-2026-116')).toBeInTheDocument();
    expect(screen.getByText('INV-2026-114')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Stage filter' })).getByRole('button', { name: /needs review/i })).toHaveAttribute('aria-pressed', 'false');
  });

  it('filters by stage and by search', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('INV-2026-116');

    await user.click(within(screen.getByRole('group', { name: 'Stage filter' })).getByRole('button', { name: /needs review/i }));
    expect(screen.getByText('INV-2026-116')).toBeInTheDocument();
    expect(screen.queryByText('INV-2026-114')).not.toBeInTheDocument();

    await user.click(within(screen.getByRole('group', { name: 'Stage filter' })).getByRole('button', { name: /^All/ }));
    await user.type(screen.getByLabelText('Search invoices'), 'telecoms');
    expect(screen.getByText('INV-2026-117')).toBeInTheDocument();
    expect(screen.queryByText('INV-2026-116')).not.toBeInTheDocument();
  });

  it('requires a reason to reject proof and confirms before verifying', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Open INV-2026-116' }));

    const drawer = await screen.findByRole('dialog');
    const reject = within(drawer).getByRole('button', { name: /reject proof/i });
    expect(reject).toBeDisabled();

    await user.click(within(drawer).getByRole('button', { name: /verify payment/i }));
    const modal = await screen.findByRole('dialog', { name: /verify payment/i });
    const confirm = within(modal).getByRole('button', { name: /confirm verification/i });
    expect(confirm).toBeDisabled();
    expect(within(modal).getByText('Matches')).toBeInTheDocument();
    await user.click(within(modal).getByRole('checkbox'));
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('opens the first-visit walkthrough once and leaves a compact ? button', async () => {
    const user = userEvent.setup();
    window.localStorage.removeItem('finance-payments-guide-dismissed');
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Skip guide' }));
    expect(window.localStorage.getItem('finance-payments-guide-dismissed')).toBe('true');
    expect(screen.getByRole('button', { name: 'How to use this page' })).toHaveClass('is-compact');
  });
});
