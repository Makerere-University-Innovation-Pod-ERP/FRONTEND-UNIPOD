import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { API_BASE_URL } from '@/services/api-client';
import { server } from '@/mocks/server';
import { DepartmentManagementPage } from './DepartmentManagementPage';

let departments;
let lastDepartmentBody;

function useDepartmentHandlers() {
  departments = [
    { id: 'dept-1', name: 'Research', notificationEmail: 'research@unipod.test', active: true, version: 1 },
    { id: 'dept-2', name: 'Finance', notificationEmail: 'finance@unipod.test', active: true, version: 2 },
    { id: 'dept-3', name: 'Textile', notificationEmail: 'textile@unipod.test', active: false, version: 3 },
  ];
  lastDepartmentBody = null;
  server.use(
    http.get(`${API_BASE_URL}/admin/departments`, () => HttpResponse.json(departments)),
    http.post(`${API_BASE_URL}/admin/departments`, async ({ request }) => {
      lastDepartmentBody = await request.json();
      const created = { ...lastDepartmentBody, id: 'dept-created', version: 1 };
      departments = [...departments, created];
      return HttpResponse.json(created, { status: 201 });
    }),
    http.put(`${API_BASE_URL}/admin/departments/:id`, async ({ params, request }) => {
      lastDepartmentBody = await request.json();
      const updated = {
        ...departments.find((department) => department.id === params.id),
        ...lastDepartmentBody,
        version: 2,
      };
      departments = departments.map((department) => department.id === params.id ? updated : department);
      return HttpResponse.json(updated);
    }),
  );
}

function renderPage() {
  return render(<DepartmentManagementPage token="mock-token" onUnauthorized={vi.fn()} />);
}

beforeEach(() => {
  useDepartmentHandlers();
});

describe('DepartmentManagementPage', () => {
  it('lists every department and supports search and status filtering', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Research')).toBeInTheDocument();
    expect(screen.getByText('Finance')).toBeInTheDocument();
    expect(screen.getByText('Textile')).toBeInTheDocument();
    expect(screen.getByText('3 total')).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Search departments' }), 'textile');
    expect(screen.getByText('Textile')).toBeInTheDocument();
    expect(screen.queryByText('Research')).not.toBeInTheDocument();

    await user.clear(screen.getByRole('searchbox', { name: 'Search departments' }));
    await user.selectOptions(screen.getByLabelText('Status'), 'inactive');
    expect(screen.getByText('Textile')).toBeInTheDocument();
    expect(screen.queryByText('Research')).not.toBeInTheDocument();
  });

  it('creates a department and adds it to the directory', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Research');

    await user.click(screen.getByRole('button', { name: 'Add department' }));
    await user.type(screen.getByLabelText('Department name'), 'Community Health');
    await user.type(screen.getByLabelText('Department notification email'), 'community@unipod.test');
    await user.click(screen.getByRole('button', { name: 'Create department' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Department created.');
    expect(lastDepartmentBody).toMatchObject({
      name: 'Community Health',
      notificationEmail: 'community@unipod.test',
      active: true,
    });
    expect(screen.getByText('Community Health')).toBeInTheDocument();
  });

  it('edits department details and can deactivate it without deleting it', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Research');

    const row = screen.getByRole('row', { name: /Research/ });
    await user.click(within(row).getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Department name')).toHaveValue('Research');
    await user.clear(screen.getByLabelText('Department name'));
    await user.type(screen.getByLabelText('Department name'), 'Research and Innovation');
    await user.click(screen.getByLabelText('Active and available for staff assignments'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Department settings saved.');
    expect(lastDepartmentBody).toMatchObject({
      name: 'Research and Innovation',
      active: false,
      version: 1,
    });
    const updatedRow = screen.getByRole('row', { name: /Research and Innovation/ });
    expect(within(updatedRow).getByText('Inactive')).toBeInTheDocument();
  });
});