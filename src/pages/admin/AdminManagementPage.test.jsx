import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { API_BASE_URL } from '@/services/api-client';
import { server } from '@/mocks/server';
import { AdminManagementPage } from './AdminManagementPage';

const GUIDE_DISMISSED_KEY = 'admin-management-guide-dismissed';

let departments;
let sectors;
let lastDepartmentBody;

function useAdminHandlers() {
  departments = [
    { id: 'dept-1', name: 'Research', notificationEmail: 'research@unipod.test', active: true, version: 1 },
  ];
  sectors = [
    { id: 'sec-active', name: 'Active Sector', notificationEmail: 'active@unipod.test', active: true, version: 1 },
    { id: 'sec-inactive', name: 'Dormant Sector', notificationEmail: 'dormant@unipod.test', active: false, version: 1 },
  ];
  lastDepartmentBody = null;
  server.use(
    http.get(`${API_BASE_URL}/admin/departments`, () => HttpResponse.json(departments)),
    http.post(`${API_BASE_URL}/admin/departments`, async ({ request }) => {
      lastDepartmentBody = await request.json();
      const created = { ...lastDepartmentBody, id: 'dept-created', active: true, version: 1 };
      departments = [...departments, created];
      return HttpResponse.json(created, { status: 201 });
    }),
    http.put(`${API_BASE_URL}/admin/departments/:id`, async ({ params, request }) => {
      lastDepartmentBody = await request.json();
      const updated = { ...departments.find((item) => item.id === params.id), ...lastDepartmentBody, version: 2 };
      departments = departments.map((item) => item.id === params.id ? updated : item);
      return HttpResponse.json(updated);
    }),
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

    expect(await screen.findByRole('heading', { name: 'Manage departments' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Review assignment areas' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Skip guide' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(GUIDE_DISMISSED_KEY)).toBe('true');

    const guideTrigger = screen.getByRole('button', { name: 'How to use this page' });
    expect(guideTrigger).toHaveClass('is-compact');
    await user.hover(guideTrigger);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Open a guided walkthrough of departments, assignment areas, role permissions, and sector routing.',
    );
    await user.unhover(guideTrigger);

    await user.click(guideTrigger);
    expect(await within(screen.getByRole('dialog')).findByRole('heading', { name: 'Manage departments' }))
      .toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Configure sector routing' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Finish' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'How to use this page' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'How to use this page' }));
    expect(await within(screen.getByRole('dialog')).findByRole('heading', { name: 'Manage departments' }))
      .toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  }, 15_000);

  it('creates a department and allows its lifecycle to be managed', async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByRole('heading', { name: 'Manage departments' });
    expect(screen.queryByLabelText('Choose a department to edit')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit existing' })).toBeEnabled());
    await user.type(screen.getByLabelText('Department name'), 'Community Health');
    await user.type(screen.getByLabelText('Department notification email'), 'community@unipod.test');
    await user.click(screen.getByRole('button', { name: 'Create department' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Department created.');
    expect(lastDepartmentBody).toMatchObject({
      name: 'Community Health',
      notificationEmail: 'community@unipod.test',
      active: true,
    });
    expect(screen.getByLabelText('Department name')).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Edit existing' }));
    expect(await screen.findByRole('option', { name: 'Community Health' })).toBeInTheDocument();
  }, 15_000);

  it('requires a department selection to edit and keeps creation as a separate mode', async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByRole('heading', { name: 'Manage departments' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit existing' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Edit existing' }));

    const departmentSelect = screen.getByLabelText('Choose a department to edit');
    expect(screen.queryByLabelText('Department name')).not.toBeInTheDocument();
    expect(screen.getByText('Select a department above to load its current settings.')).toBeInTheDocument();
    await user.selectOptions(departmentSelect, 'dept-1');

    expect(screen.getByLabelText('Department name')).toHaveValue('Research');
    await user.clear(screen.getByLabelText('Department name'));
    await user.type(screen.getByLabelText('Department name'), 'Updated Research');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Department settings saved.');
    expect(lastDepartmentBody).toMatchObject({ name: 'Updated Research', version: 1 });

    await user.click(screen.getByRole('button', { name: 'Add department' }));
    expect(screen.queryByLabelText('Choose a department to edit')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Department name')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Create department' })).toBeInTheDocument();
  }, 15_000);

  it('saves permission changes for configurable roles', async () => {
    const user = userEvent.setup();
    renderPage();

    const reviewerHeading = await screen.findByRole('heading', { name: 'Reviewer' });
    const roleCard = reviewerHeading.closest('.management-role');
    await user.click(within(roleCard).getByLabelText('Manage finance'));
    await user.click(within(roleCard).getByRole('button', { name: 'Save permissions' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Reviewer permissions saved.');
    expect(within(roleCard).getByLabelText('Manage finance')).toBeChecked();
  }, 15_000);

  it('shows active sectors as assignment areas without adding them to departments', async () => {
    const user = userEvent.setup();
    renderPage();

    const assignmentPanel = (await screen.findByRole('heading', { name: 'Staff assignment areas' })).closest('section');
    expect(await within(assignmentPanel).findByText('Active Sector')).toBeInTheDocument();
    expect(within(assignmentPanel).queryByText('Dormant Sector')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Sector name'), 'New Textile Sector');
    await user.type(screen.getByLabelText('Notification email'), 'textile@unipod.test');
    await user.click(screen.getByRole('button', { name: 'Create sector' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Sector created.');
    expect(await within(assignmentPanel).findByText('New Textile Sector')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit existing' }));
    const departmentSelect = await screen.findByLabelText('Choose a department to edit');
    expect(within(departmentSelect).queryByRole('option', { name: 'New Textile Sector' }))
      .not.toBeInTheDocument();
  }, 15_000);
});
