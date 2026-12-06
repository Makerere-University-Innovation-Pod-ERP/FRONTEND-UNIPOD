import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { toast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';
import { API_BASE_URL } from '@/services/api-client';
import { server } from '@/mocks/server';
import { UserManagementPage } from './UserManagementPage';

const initialUsers = [
  { id: 'staff-admin', fullName: 'Demo Administrator', email: 'admin@unipod.test', role: 'ADMINISTRATOR', departmentId: '', active: true, version: 1 },
  { id: 'staff-1', fullName: 'Martha Akello', email: 'martha.akello@unipod.test', role: 'RECEPTIONIST', departmentId: 'dept-1', active: true, version: 1 },
  { id: 'staff-2', fullName: 'Grace Namuli', email: 'grace.namuli@unipod.test', role: 'REVIEWER', departmentId: 'dept-inactive', active: true, version: 1 },
];
const GUIDE_DISMISSED_KEY = 'user-management-guide-dismissed';

let lastCreateBody;
let lastUpdateBody;
let lastStatusBody;
let adminRolesRequested;

function useAdminHandlers(initial = initialUsers) {
  let users = [...initial];
  lastCreateBody = null;
  lastUpdateBody = null;
  lastStatusBody = null;
  adminRolesRequested = false;
  server.use(
    http.get(`${API_BASE_URL}/admin/users`, ({ request }) => {
      const url = new URL(request.url);
      const page = Number(url.searchParams.get('page') ?? 0);
      const size = Number(url.searchParams.get('size') ?? 100);
      const items = users.slice(page * size, (page + 1) * size);
      return HttpResponse.json({
        items,
        page,
        size,
        totalElements: users.length,
        totalPages: Math.ceil(users.length / size),
      });
    }),
    http.post(`${API_BASE_URL}/admin/users`, async ({ request }) => {
      lastCreateBody = await request.json();
      const created = { ...lastCreateBody, id: 'staff-created', active: true, version: 1 };
      users = [created, ...users];
      return HttpResponse.json(created, { status: 201 });
    }),
    http.patch(`${API_BASE_URL}/admin/users/:id/status`, async ({ params, request }) => {
      lastStatusBody = await request.json();
      const current = users.find((item) => item.id === params.id);
      const updated = { ...current, ...lastStatusBody, version: current.version + 1 };
      users = users.map((item) => item.id === params.id ? updated : item);
      return HttpResponse.json(updated);
    }),
    http.patch(`${API_BASE_URL}/admin/users/:id`, async ({ params, request }) => {
      lastUpdateBody = await request.json();
      const current = users.find((item) => item.id === params.id);
      const updated = { ...current, ...lastUpdateBody, version: current.version + 1 };
      users = users.map((item) => item.id === params.id ? updated : item);
      return HttpResponse.json(updated);
    }),
    http.get(`${API_BASE_URL}/admin/departments`, () => HttpResponse.json([
      { id: 'dept-1', name: 'Research', active: true, version: 1 },
      { id: 'dept-2', name: 'Finance', active: true, version: 1 },
      { id: 'dept-inactive', name: 'Legacy Department', active: false, version: 2 },
    ])),
    http.get(`${API_BASE_URL}/admin/roles`, () => {
      adminRolesRequested = true;
      return HttpResponse.json([
      { role: 'REVIEWER', staff: true },
      { role: 'RECEPTIONIST', staff: true },
      { role: 'FINANCE_OFFICER', staff: true },
      { role: 'DEPARTMENT_HEAD', staff: true },
      ]);
    }),
  );
}

function renderPage() {
  return render(
    <>
      <UserManagementPage token="mock-token" onUnauthorized={vi.fn()} />
      <Toaster position="top-right" richColors />
    </>,
  );
}

async function selectFilter(user, label, option) {
  await user.click(screen.getByRole('button', { name: label }));
  await user.click(within(screen.getByRole('listbox')).getByRole('option', { name: option }));
}

beforeEach(() => {
  toast.dismiss();
  window.localStorage.setItem(GUIDE_DISMISSED_KEY, 'true');
  useAdminHandlers();
});

describe('UserManagementPage', () => {
  it('filters staff by role, department, and account status', async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByRole('row', { name: /martha\.akello@unipod\.test/i });
    await selectFilter(user, 'Filter by role', 'Reviewer');
    await selectFilter(user, 'Filter by department', 'Legacy Department (inactive)');
    await selectFilter(user, 'Filter by account status', 'Active');

    expect(screen.getByRole('row', { name: /grace\.namuli@unipod\.test/i })).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /martha\.akello@unipod\.test/i })).not.toBeInTheDocument();
  });

  it('shows a first-visit walkthrough that can be finished and reopened', async () => {
    const user = userEvent.setup();
    window.localStorage.removeItem(GUIDE_DISMISSED_KEY);
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Create a staff account' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Switch account categories' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { name: 'Create a staff account' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Find a staff member' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Manage roles and access' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Finish' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(GUIDE_DISMISSED_KEY)).toBe('true');
    const guideTrigger = screen.getByRole('button', { name: 'How to use this page' });
    expect(guideTrigger).toHaveClass('is-compact');
    await user.hover(guideTrigger);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Open a guided walkthrough of account creation, categories, search, and access controls.',
    );
    await user.unhover(guideTrigger);
    await user.click(guideTrigger);
    expect(await screen.findByRole('heading', { name: 'Create a staff account' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close user management guide' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'How to use this page' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'How to use this page' }));
    expect(await screen.findByRole('heading', { name: 'Create a staff account' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'How to use this page' })).toHaveFocus();
  });

  it('updates staff role and department assignments', async () => {
    const user = userEvent.setup();
    renderPage();

    const row = await screen.findByRole('row', { name: /martha\.akello@unipod\.test/i });
    await user.click(within(row).getByLabelText('Role for martha.akello@unipod.test'));
    expect(screen.getByRole('listbox').parentElement).toBe(document.body);
    await user.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Department Head' }));
    await user.click(within(row).getByLabelText('Department for martha.akello@unipod.test'));
    await user.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Finance' }));
    await user.click(within(row).getByRole('button', { name: /save/i }));

    expect(await screen.findByText('Access settings saved')).toBeInTheDocument();
    expect(screen.getByText('Access settings updated for martha.akello@unipod.test.', { selector: 'p' })).toBeInTheDocument();
    expect(within(row).getByLabelText('Role for martha.akello@unipod.test')).toHaveTextContent('Department Head');
    expect(within(row).getByLabelText('Department for martha.akello@unipod.test')).toHaveTextContent('Finance');
    expect(lastUpdateBody).toEqual({ role: 'DEPARTMENT_HEAD', departmentId: 'dept-2', version: 1 });
    expect(adminRolesRequested).toBe(true);
  });

  it('deactivates an account and preserves it in the directory', async () => {
    const user = userEvent.setup();
    renderPage();

    const row = await screen.findByRole('row', { name: /martha\.akello@unipod\.test/i });
    await user.click(within(row).getByRole('button', { name: 'Deactivate' }));

    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Deactivate this account?');
    expect(screen.getByRole('alertdialog')).toHaveTextContent('martha.akello@unipod.test');
    expect(screen.getByRole('alertdialog')).toHaveTextContent('account history will be preserved');
    expect(lastStatusBody).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Deactivate account' }));

    expect(await screen.findByText('Account deactivated')).toBeInTheDocument();
    expect(screen.getByText('martha.akello@unipod.test is now deactivated.', { selector: 'p' })).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /martha\.akello@unipod\.test/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Deactivated/ }));
    const deactivatedRow = await screen.findByRole('row', { name: /martha\.akello@unipod\.test/i });
    expect(within(deactivatedRow).getByText('Deactivated')).toBeInTheDocument();
    expect(lastStatusBody).toEqual({ active: false, version: 1 });
    expect(lastStatusBody).not.toHaveProperty('departmentId');
  });

  it('keeps deactivated accounts out of the active list and groups them separately', async () => {
    useAdminHandlers([
      { ...initialUsers[1], active: true },
      { ...initialUsers[2], active: false },
    ]);
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByRole('row', { name: /martha\.akello@unipod\.test/i })).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /grace\.namuli@unipod\.test/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Active\s+1/ })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: /Deactivated\s+1/ }));

    expect(await screen.findByRole('row', { name: /grace\.namuli@unipod\.test/i })).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /martha\.akello@unipod\.test/i })).not.toBeInTheDocument();
  });

  it('keeps the account active when deactivation is cancelled', async () => {
    const user = userEvent.setup();
    renderPage();

    const row = await screen.findByRole('row', { name: /martha\.akello@unipod\.test/i });
    await user.click(within(row).getByRole('button', { name: 'Deactivate' }));
    await user.click(screen.getByRole('button', { name: 'Keep account' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(within(row).getByText('Active')).toBeInTheDocument();
    expect(lastStatusBody).toBeNull();
  });

  it('shows an access tooltip when hovering over a deactivated staff status', async () => {
    useAdminHandlers([{ ...initialUsers[1], active: false }]);
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: /Deactivated/ }));
    const row = await screen.findByRole('row', { name: /martha\.akello@unipod\.test/i });
    await user.hover(within(row).getByText('Deactivated'));

    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Sign-in and staff access are disabled. Reactivate this account to restore access.',
    );
  });

  it('shows the deactivated-account tooltip when hovering over the staff email', async () => {
    useAdminHandlers([{ ...initialUsers[1], active: false }]);
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: /Deactivated/ }));
    const row = await screen.findByRole('row', { name: /martha\.akello@unipod\.test/i });
    await user.hover(within(row).getByText('martha.akello@unipod.test', { selector: 'small' }));

    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Sign-in and staff access are disabled. Reactivate this account to restore access.',
    );
  });

  it('confirms account reactivation with a toast', async () => {
    useAdminHandlers([{ ...initialUsers[1], active: false }]);
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: /Deactivated/ }));
    const row = await screen.findByRole('row', { name: /martha\.akello@unipod\.test/i });
    await user.click(within(row).getByRole('button', { name: 'Reactivate' }));

    expect(await screen.findByText('Account reactivated')).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /martha\.akello@unipod\.test/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Active/ }));
    const reactivatedRow = await screen.findByRole('row', { name: /martha\.akello@unipod\.test/i });
    expect(within(reactivatedRow).getByText('Active')).toBeInTheDocument();
    expect(lastStatusBody).toEqual({ active: true, version: 1 });
  });

  it('confirms a manual directory refresh with a toast', async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByRole('row', { name: /martha\.akello@unipod\.test/i });
    await user.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(await screen.findByText('Staff directory refreshed')).toBeInTheDocument();
  });

  it('creates a staff account with its initial role and department', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(screen.queryByLabelText('Full name')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open account creation dialog' }));
    expect(screen.getByRole('dialog', { name: 'Create staff account' })).toBeInTheDocument();
    await user.type(await screen.findByLabelText('Full name'), 'Amina Okello');
    await user.type(screen.getByLabelText('Email address'), 'amina.okello@unipod.test');
    await user.type(screen.getByLabelText(/Initial password/), 'AnInitialPassword123');
    const initialPassword = screen.getByLabelText(/Initial password/);
    await user.click(screen.getByRole('button', { name: 'Show initial password' }));
    expect(initialPassword).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: 'Hide initial password' }));
    expect(initialPassword).toHaveAttribute('type', 'password');
    await user.selectOptions(screen.getByLabelText('Role'), 'FINANCE_OFFICER');
    await user.selectOptions(screen.getByLabelText('Department'), 'dept-2');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('The account was created. Share its initial password securely with the account holder.', { selector: 'p' })).toBeInTheDocument();
    expect(await screen.findByText('Staff account created')).toBeInTheDocument();
    const createdRow = await screen.findByRole('row', { name: /amina\.okello@unipod\.test/i });
    expect(within(createdRow).getByLabelText('Role for amina.okello@unipod.test')).toHaveTextContent('Finance Officer');
    expect(within(createdRow).getByLabelText('Department for amina.okello@unipod.test')).toHaveTextContent('Finance');
    expect(lastCreateBody).toMatchObject({ role: 'FINANCE_OFFICER', departmentId: 'dept-2' });
    expect(lastCreateBody).not.toHaveProperty('departmentIds');
  });

  it('loads users beyond the first page', async () => {
    const manyUsers = Array.from({ length: 101 }, (_, index) => ({
      id: `staff-${index}`,
      fullName: `Staff Member ${index}`,
      email: `staff-${index}@unipod.test`,
      role: 'REVIEWER',
      departmentId: '',
      active: true,
      version: 1,
    }));
    useAdminHandlers(manyUsers);
    renderPage();

    expect(await screen.findByRole('row', { name: /staff-100@unipod\.test/i })).toBeInTheDocument();
  });

  it('keeps an assigned inactive department visible for an existing user', async () => {
    renderPage();

    const row = await screen.findByRole('row', { name: /grace\.namuli@unipod\.test/i });
    const departmentSelect = within(row).getByLabelText('Department for grace.namuli@unipod.test');
    await userEvent.setup().click(departmentSelect);
    expect(await within(screen.getByRole('listbox')).findByRole('option', { name: 'Legacy Department (inactive)' })).toBeInTheDocument();
    expect(departmentSelect).toHaveTextContent('Legacy Department');
  });
});
