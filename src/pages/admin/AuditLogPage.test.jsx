import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { backendApi } from '@/services/backend-api';
import { AuditLogPage } from './AuditLogPage';

const GUIDE_DISMISSED_KEY = 'admin-audit-log-guide-dismissed';

beforeEach(() => {
  window.localStorage.setItem(GUIDE_DISMISSED_KEY, 'true');
});

afterEach(() => {
  vi.restoreAllMocks();
});

function renderPage(entries) {
  vi.spyOn(backendApi, 'auditLogs').mockResolvedValue({
    items: entries ?? [
      {
        id: 'audit-1',
        occurredAt: '2026-11-23T15:42:18.000Z',
        actor: 'admin@unipod.test',
        action: 'USER_UPDATED',
        summary: 'Updated Martha Akello’s role',
        resourceType: 'USER',
        resourceId: 'staff-1',
        outcome: 'SUCCESS',
        ipAddress: '10.20.4.18',
      },
    ],
    page: 0,
    size: 25,
    totalElements: entries?.length ?? 1,
    totalPages: 1,
  });
  return render(<AuditLogPage token="mock-token" onUnauthorized={vi.fn()} />);
}

describe('AuditLogPage', () => {
  it('shows a first-visit walkthrough that can be skipped, finished, and reopened', async () => {
    const user = userEvent.setup();
    window.localStorage.removeItem(GUIDE_DISMISSED_KEY);
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Search and filter events' })).toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Manage active filters' })).toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Skip guide' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(GUIDE_DISMISSED_KEY)).toBe('true');

    const guideTrigger = screen.getByRole('button', { name: 'How to use this page' });
    expect(guideTrigger).toHaveClass('is-compact');
    await user.hover(guideTrigger);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Open a walkthrough for filtering, reviewing, and exporting audit activity.',
    );
    await user.unhover(guideTrigger);

    await user.click(guideTrigger);
    expect(await within(screen.getByRole('dialog')).findByRole('heading', { name: 'Search and filter events' }))
      .toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Next' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Next' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Export the current view' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Finish' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'How to use this page' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'How to use this page' }));
    expect(await within(screen.getByRole('dialog')).findByRole('heading', { name: 'Search and filter events' }))
      .toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  }, 15_000);

  it('renders audit entries with actor, action, resource, and outcome', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Audit Log' })).toBeInTheDocument();
    expect(screen.getByText('admin@unipod.test')).toBeInTheDocument();
    expect(screen.getAllByText('USER UPDATED').length).toBeGreaterThan(0);
    expect(screen.getByText('Updated Martha Akello’s role')).toBeInTheDocument();
    expect(screen.getByText('SUCCESS')).toBeInTheDocument();
  });

  it('filters entries by outcome and shows an empty state', async () => {
    const user = userEvent.setup();
    renderPage([]);

    await screen.findByText('No audit entries found');
    await user.click(screen.getByRole('combobox', { name: 'Outcome' }));
    await user.click(screen.getByRole('option', { name: 'Failure' }));

    await waitFor(() => {
      expect(backendApi.auditLogs).toHaveBeenLastCalledWith(
        'mock-token',
        expect.objectContaining({ page: 0, size: 25, outcome: 'FAILURE' }),
        expect.any(AbortSignal),
      );
    });
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
  });

  it('searches audit logs and restores all filters', async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByText('Updated Martha Akello’s role');
    await user.type(screen.getByLabelText('Search audit logs'), 'Martha');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => {
      expect(backendApi.auditLogs).toHaveBeenLastCalledWith(
        'mock-token',
        expect.objectContaining({ page: 0, size: 25, q: 'Martha' }),
        expect.any(AbortSignal),
      );
    });
    const resetButton = screen.getByRole('button', { name: 'Reset' });
    await user.hover(resetButton);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Clears the search, action, outcome, and date filters.',
    );
    await user.click(resetButton);

    expect(screen.getByLabelText('Search audit logs')).toHaveValue('');
    await waitFor(() => {
      expect(backendApi.auditLogs).toHaveBeenLastCalledWith(
        'mock-token',
        expect.objectContaining({ page: 0, size: 25, q: '', action: '', outcome: '', from: '', to: '' }),
        expect.any(AbortSignal),
      );
    });
  });

  it('applies quick date ranges and allows removing an active filter', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Updated Martha Akello’s role');

    await user.click(screen.getByRole('button', { name: '7 days' }));

    await waitFor(() => {
      expect(backendApi.auditLogs).toHaveBeenLastCalledWith(
        'mock-token',
        expect.objectContaining({
          page: 0,
          size: 25,
          from: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
          to: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        }),
        expect.any(AbortSignal),
      );
    });

    await user.click(screen.getByRole('button', { name: /Remove From:/ }));
    await waitFor(() => {
      expect(backendApi.auditLogs).toHaveBeenLastCalledWith(
        'mock-token',
        expect.objectContaining({
          page: 0,
          size: 25,
          from: '',
          to: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        }),
        expect.any(AbortSignal),
      );
    });
  });

  it('opens a date-range calendar with clearly labeled From and To fields', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Choose audit log date range' }));

    const calendarPopover = screen.getByRole('dialog');
    expect(within(calendarPopover).getByRole('heading', { name: 'Choose date range' })).toBeInTheDocument();
    expect(within(calendarPopover).getByText('From')).toBeInTheDocument();
    expect(within(calendarPopover).getByText('To')).toBeInTheDocument();
    expect(within(calendarPopover).getByRole('button', { name: 'Done' })).toBeInTheDocument();
  });

  it('opens a dialog with complete audit event details', async () => {
    const user = userEvent.setup();
    renderPage([{
      id: 'audit-1',
      occurredAt: '2026-11-23T15:42:18.000Z',
      actor: 'admin@unipod.test',
      action: 'USER_UPDATED',
      summary: 'Updated Martha Akello’s role',
      resourceType: 'USER',
      resourceId: 'staff-1',
      outcome: 'SUCCESS',
      ipAddress: '10.20.4.18',
      userAgent: 'Mozilla/5.0',
      metadata: { source: 'admin portal' },
    }]);

    await user.click(await screen.findByRole('button', { name: 'Details' }));

    const dialog = screen.getByRole('dialog', { name: 'Audit event details' });
    expect(within(dialog).getByText('audit-1')).toBeInTheDocument();
    expect(within(dialog).getByText('USER · staff-1')).toBeInTheDocument();
    expect(within(dialog).getByText('10.20.4.18')).toBeInTheDocument();
    expect(within(dialog).getByText('User Agent')).toBeInTheDocument();
    expect(within(dialog).getByText('"source": "admin portal"', { exact: false })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
