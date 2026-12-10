import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Building2, CircleAlert, LoaderCircle, Plus, RefreshCw, Save, X } from 'lucide-react';
import { ApiError, backendApi } from '@/services/backend-api';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import './AdminManagementPage.css';

export function DepartmentManagementPage({ token, onUnauthorized }) {
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('');
  const [notificationEmail, setNotificationEmail] = useState('');
  const [active, setActive] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const formRef = useRef(null);

  const editingDepartment = departments.find((department) => department.id === editingId) ?? null;
  const activeCount = departments.filter((department) => department.active).length;
  const inactiveCount = departments.length - activeCount;
  const filteredDepartments = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return departments.filter((department) => {
      const matchesSearch = !query
        || department.name.toLocaleLowerCase().includes(query)
        || department.notificationEmail.toLocaleLowerCase().includes(query);
      const matchesStatus = statusFilter === 'all'
        || (statusFilter === 'active' ? department.active : !department.active);
      return matchesSearch && matchesStatus;
    });
  }, [departments, search, statusFilter]);

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    try {
      const current = await backendApi.adminDepartments(token);
      setDepartments([...current].sort((a, b) => a.name.localeCompare(b.name)));
      setError('');
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
      else setError(reason instanceof Error ? reason.message : 'Could not load departments.');
    } finally {
      setLoading(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    void loadDepartments();
  }, [loadDepartments]);

  useEffect(() => {
    if (formOpen && typeof formRef.current?.scrollIntoView === 'function') {
      formRef.current.scrollIntoView({ block: 'start' });
    }
  }, [formOpen]);

  function resetForm() {
    setFormOpen(false);
    setEditingId(null);
    setName('');
    setNotificationEmail('');
    setActive(true);
  }

  function startNewDepartment() {
    resetForm();
    setFormOpen(true);
    setError('');
    setNotice('');
  }

  function startEditingDepartment(department) {
    setFormOpen(true);
    setEditingId(department.id);
    setName(department.name);
    setNotificationEmail(department.notificationEmail);
    setActive(department.active);
    setError('');
    setNotice('');
  }

  async function saveDepartment(event) {
    event.preventDefault();
    if (editingId && !editingDepartment) {
      setError('The selected department is no longer available. Refresh the list and try again.');
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const body = {
        name: name.trim(),
        notificationEmail: notificationEmail.trim(),
        active,
        ...(editingDepartment ? { version: editingDepartment.version } : {}),
      };
      const saved = editingDepartment
        ? await backendApi.updateDepartment(token, editingDepartment.id, body)
        : await backendApi.createDepartment(token, body);
      setDepartments((current) => (editingDepartment
        ? current.map((department) => department.id === saved.id ? saved : department)
        : [...current, saved]).sort((a, b) => a.name.localeCompare(b.name)));
      setNotice(editingDepartment ? 'Department settings saved.' : 'Department created.');
      resetForm();
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
      else setError(reason instanceof Error ? reason.message : 'Could not save the department.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="live-page page-enter management-page admin-department-page">
      <div className="live-page-heading">
        <div>
          <p className="eyebrow">ORGANIZATION</p>
          <h1>Department management</h1>
          <p>View departments, update their contact details, and manage availability.</p>
        </div>
        <div className="management-page__heading-actions">
          <button className="btn btn-outline" type="button" onClick={() => void loadDepartments()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} />Refresh
          </button>
          <button className="btn btn-primary" type="button" onClick={startNewDepartment} disabled={busy}>
            <Plus size={15} />Add department
          </button>
        </div>
      </div>

      {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}
      {notice && <p className="management-notice" role="status">{notice}</p>}

      {formOpen ? (
        <section ref={formRef} className="live-panel management-panel" aria-labelledby="department-form-title">
          <div className="live-panel-heading">
            <div className="management-panel-title">
              <span className="management-panel-icon"><Building2 size={19} /></span>
              <div><p className="eyebrow">DEPARTMENT DETAILS</p><h2 id="department-form-title">{editingDepartment ? 'Edit department' : 'Add department'}</h2></div>
            </div>
            <button className="btn btn-outline" type="button" onClick={resetForm} disabled={busy}>
              <X size={15} />Cancel
            </button>
          </div>
          <form className="management-form" onSubmit={saveDepartment}>
            <label className="form-field">
              Department name
              <input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Community Health" />
            </label>
            <label className="form-field">
              Department notification email
              <input required type="email" maxLength={320} value={notificationEmail} onChange={(event) => setNotificationEmail(event.target.value)} placeholder="department@unipod.mak.ac.ug" />
            </label>
            <label className="management-checkbox">
              <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />
              Active and available for staff assignments
            </label>
            <div className="form-actions">
              <button className="btn btn-primary" type="submit" disabled={busy}>
                {busy ? <LoaderCircle size={15} className="spin" /> : <Save size={15} />}
                {editingDepartment ? 'Save changes' : 'Create department'}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <section className="live-panel management-panel" aria-labelledby="department-list-title">
        <div className="live-panel-heading">
          <div>
            <p className="eyebrow">DEPARTMENT DIRECTORY</p>
            <h2 id="department-list-title">All departments</h2>
          </div>
          <div className="department-management__counts" aria-label="Department totals">
            <span>{departments.length} total</span>
            <span>{activeCount} active</span>
            <span>{inactiveCount} inactive</span>
          </div>
        </div>
        <div className="management-directory-toolbar">
          <label className="form-field management-search">
            Search departments
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or notification email" />
          </label>
          <label className="form-field department-management__status-filter">
            Status
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="all">All departments</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
        </div>
        {loading ? <LoadingSkeleton label="Loading departments…" variant="list" /> : filteredDepartments.length ? (
          <div className="live-table-wrap">
            <table className="management-table">
              <thead>
                <tr><th>Department</th><th>Notification email</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {filteredDepartments.map((department) => (
                  <tr key={department.id}>
                    <td><strong className="management-staff-name">{department.name}</strong></td>
                    <td>{department.notificationEmail}</td>
                    <td><span className={`department-management__status${department.active ? ' is-active' : ' is-inactive'}`}>{department.active ? 'Active' : 'Inactive'}</span></td>
                    <td><button className="btn btn-outline" type="button" onClick={() => startEditingDepartment(department)} disabled={busy}>Edit</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="management-empty" role="status">
            {departments.length ? 'No departments match the selected filters.' : 'No departments have been added yet.'}
          </p>
        )}
      </section>
    </div>
  );
}