import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { API_BASE_URL } from '@/services/api-client';
import { server } from '@/mocks/server';
import { AdminManagementPage } from './AdminManagementPage';

const GUIDE_DISMISSED_KEY = 'admin-management-guide-dismissed';

let sectors;

function useAdminHandlers() {
  sectors = [
    { id: 'sec-active', name: 'Active Sector', notificationEmail: 'active@unipod.test', active: true, version: 1 },
    { id: 'sec-inactive', name: 'Dormant Sector', notificationEmail: 'dormant@unipod.test', active: false, version: 1 },
  ];
  server.use(
    http.get(`${API_BASE_URL}/sectors/catalog`, () => HttpResponse.json(sectors)),
    http.post(`${API_BASE_URL}/sectors`, async ({ request }) => {
      const body = await request.json();
      const created = { ...body, id: 'sec-created', version: 1 };
      sectors = [...sectors, created];
      return HttpResponse.json(created, { status: 201 });
    }),
  );
}

function renderPage() {
  return render(<AdminManagementPage token="mock-token" onUnauthorized={vi.fn()} />);
}

beforeEach(() => {
  window.localStorage.setItem(GUIDE_DISMISSED_KEY, 'true');
  useAdminHandlers();
});

describe('AdminManagementPage', () => {
  it('shows a first-visit walkthrough that can be skipped, finished, and reopened', async () => {
    const user = userEvent.setup();
    window.localStorage.removeItem(GUIDE_DISMISSED_KEY);
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Control role permissions' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Configure sector routing' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Skip guide' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(GUIDE_DISMISSED_KEY)).toBe('true');

    const guideTrigger = screen.getByRole('button', { name: 'How to use this page' });
    expect(guideTrigger).toHaveClass('is-compact');
    await user.hover(guideTrigger);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Open a guided walkthrough of role permissions and sector routing.',
    );
    await user.unhover(guideTrigger);

    await user.click(guideTrigger);
    expect(await within(screen.getByRole('dialog')).findByRole('heading', { name: 'Control role permissions' }))
      .toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Configure sector routing' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Finish' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'How to use this page' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'How to use this page' }));
    expect(await within(screen.getByRole('dialog')).findByRole('heading', { name: 'Control role permissions' }))
      .toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  }, 15_000);

  it('saves permission changes for configurable roles', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByRole('heading', { name: 'System roles and permissions' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Manage departments' })).not.toBeInTheDocument();
    const reviewerHeading = await screen.findByRole('heading', { name: 'Reviewer' });
    const roleCard = reviewerHeading.closest('.management-role');
    await user.click(within(roleCard).getByLabelText('Manage finance'));
    await user.click(within(roleCard).getByRole('button', { name: 'Save permissions' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Reviewer permissions saved.');
    expect(within(roleCard).getByLabelText('Manage finance')).toBeChecked();
  }, 15_000);

  it('creates sectors in sector routing', async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByRole('heading', { name: 'System roles and permissions' });
    expect(screen.queryByRole('heading', { name: 'Staff assignment areas' })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Sector name'), 'New Textile Sector');
    await user.type(screen.getByLabelText('Notification email'), 'textile@unipod.test');
    await user.click(screen.getByRole('button', { name: 'Create sector' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Sector created.');
    expect(await screen.findByRole('option', { name: 'New Textile Sector' })).toBeInTheDocument();
  }, 15_000);
});
