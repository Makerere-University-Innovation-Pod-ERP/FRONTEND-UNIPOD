import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CircleAlert,
  CircleHelp,
  LoaderCircle,
  Plus,
  RefreshCw,
  Route,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { ApiError, backendApi } from '@/services/backend-api';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import '../../components/PageGuide.css';
import './AdminManagementPage.css';

const ADMIN_MANAGEMENT_GUIDE_KEY = 'admin-management-guide-dismissed';
const ADMIN_MANAGEMENT_GUIDE_STEPS = [
  {
    target: '#admin-management-departments',
    title: 'Manage departments',
    description: 'Add a department directly, or choose Edit existing to load and update one.',
  },
  {
    target: '#admin-management-assignment-areas',
    title: 'Review assignment areas',
    description: 'This section shows active sectors available for staff assignments and case forwarding.',
  },
  {
    target: '#admin-management-role-permissions',
    title: 'Control role permissions',
    description: 'Adjust permissions for configurable roles and save changes to update access across the platform.',
  },
  {
    target: '#admin-management-sector-routing',
    title: 'Configure sector routing',
    description: 'Create and manage sectors, update notification addresses, and maintain sector officers.',
  },
];

export function AdminManagementPage({
  token,
  onUnauthorized,
}) {
  const [departments, setDepartments] = useState([]);
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [roleDrafts, setRoleDrafts] = useState({});
  const [loadingAdmin, setLoadingAdmin] = useState(true);
  const [departmentMode, setDepartmentMode] = useState('create');
  const [departmentId, setDepartmentId] = useState('');
  const [departmentName, setDepartmentName] = useState('');
  const [departmentNotificationEmail, setDepartmentNotificationEmail] = useState('');
  const [departmentActive, setDepartmentActive] = useState(true);
  const [sectors, setSectors] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [members, setMembers] = useState([]);
  const [memberSubject, setMemberSubject] = useState('');
  const [sectorName, setSectorName] = useState('');
  const [notificationEmail, setNotificationEmail] = useState('');
  const [sectorActive, setSectorActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadingSectors, setLoadingSectors] = useState(true);
  const [sectorCatalogLoaded, setSectorCatalogLoaded] = useState(false);
  const [guideOpen, setGuideOpen] = useState(
    () => window.localStorage.getItem(ADMIN_MANAGEMENT_GUIDE_KEY) !== 'true',
  );
  const [guideDismissed, setGuideDismissed] = useState(
    () => window.localStorage.getItem(ADMIN_MANAGEMENT_GUIDE_KEY) === 'true',
  );
  const [guideStep, setGuideStep] = useState(0);
  const [spotlightRect, setSpotlightRect] = useState(null);
  const guideTriggerRef = useRef(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const selectedSector = sectors.find((sector) => sector.id === selectedId) ?? null;
  const selectedDepartment = departments.find((department) => department.id === departmentId) ?? null;
  const activeSectors = sectors.filter((sector) => sector.active);
  const loadAdminData = useCallback(async () => {
    try {
      const [currentDepartments, currentRoles, currentPermissions] = await Promise.all([
        backendApi.adminDepartments(token),
        backendApi.adminPermissionRoles(token),
        backendApi.adminPermissions(token),
      ]);
      setDepartments(currentDepartments);
      setRoles(currentRoles);
      setPermissions(currentPermissions);
      setRoleDrafts(Object.fromEntries(currentRoles.map((item) => [item.id, [...item.permissions]])));
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
      else setError(reason instanceof Error ? reason.message : 'Could not load user and access settings.');
    } finally {
      setLoadingAdmin(false);
    }
  }, [token, onUnauthorized]);

  const loadSectors = useCallback(async () => {
    try {
      const current = await backendApi.sectorCatalog(token);
      setSectors(current);
      setSectorCatalogLoaded(true);
      setSelectedId((previous) => current.some((sector) => sector.id === previous) ? previous : '');
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
      else setError(reason instanceof Error ? reason.message : 'Could not load sectors.');
    } finally {
      setLoadingSectors(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    void loadAdminData();
    void loadSectors();
  }, [loadAdminData, loadSectors]);

  useLayoutEffect(() => {
    if (!guideOpen || loadingAdmin || loadingSectors) return undefined;

    const target = document.querySelector(ADMIN_MANAGEMENT_GUIDE_STEPS[guideStep].target);
    if (!target) return undefined;

    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ block: 'center', inline: 'nearest' });
    }

    const updateSpotlight = () => {
      const bounds = target.getBoundingClientRect();
      const left = Math.min(Math.max(8, bounds.left - 7), window.innerWidth - 16);
      const top = Math.min(Math.max(8, bounds.top - 7), window.innerHeight - 16);
      const right = Math.max(left + 1, Math.min(window.innerWidth - 8, bounds.right + 7));
      const bottom = Math.max(top + 1, Math.min(window.innerHeight - 8, bounds.bottom + 7));
      const popoverWidth = Math.max(1, Math.min(380, window.innerWidth - 32));
      const popoverHeight = 230;
      const popoverTop = bottom + popoverHeight + 16 <= window.innerHeight
        ? bottom + 16
        : Math.max(16, top - popoverHeight - 16);
      const popoverLeft = Math.min(
        Math.max(16, left),
        Math.max(16, window.innerWidth - popoverWidth - 16),
      );
      setSpotlightRect({
        left,
        top,
        right,
        bottom,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        popoverLeft,
        popoverTop,
        popoverWidth,
      });
    };

    updateSpotlight();
    window.addEventListener('resize', updateSpotlight);
    document.addEventListener('scroll', updateSpotlight, true);
    return () => {
      window.removeEventListener('resize', updateSpotlight);
      document.removeEventListener('scroll', updateSpotlight, true);
    };
  }, [guideOpen, guideStep, loadingAdmin, loadingSectors]);

  useEffect(() => {
    if (guideOpen && spotlightRect) {
      document.querySelector('.page-guide__next')?.focus();
    }
  }, [guideOpen, guideStep, spotlightRect]);

  function closeGuide() {
    window.localStorage.setItem(ADMIN_MANAGEMENT_GUIDE_KEY, 'true');
    setGuideDismissed(true);
    setGuideOpen(false);
    setSpotlightRect(null);
    guideTriggerRef.current?.focus();
  }

  function openGuide() {
    setGuideStep(0);
    setGuideOpen(true);
  }

  function moveGuide(direction) {
    const nextStep = guideStep + direction;
    if (nextStep < 0) return;
    if (nextStep >= ADMIN_MANAGEMENT_GUIDE_STEPS.length) {
      closeGuide();
      return;
    }
    setGuideStep(nextStep);
  }

  function reportFailure(reason, fallback) {
    if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
    else setError(reason instanceof Error ? reason.message : fallback);
  }

  async function saveRolePermissions(item) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await backendApi.updateRolePermissions(token, item.id, {
        permissions: roleDrafts[item.id] ?? item.permissions,
        version: item.version,
      });
      setRoles((current) => current.map((candidate) => candidate.id === updated.id ? updated : candidate));
      setRoleDrafts((current) => ({ ...current, [updated.id]: [...updated.permissions] }));
      setNotice(`${updated.name} permissions saved.`);
    } catch (reason) {
      reportFailure(reason, 'Could not save role permissions.');
    } finally {
      setBusy(false);
    }
  }

  function selectDepartment(id) {
    setDepartmentId(id);
    const department = departments.find((item) => item.id === id);
    setDepartmentName(department?.name ?? '');
    setDepartmentNotificationEmail(department?.notificationEmail ?? '');
    setDepartmentActive(department?.active ?? true);
    setError('');
    setNotice('');
  }

  function startNewDepartment() {
    setDepartmentMode('create');
    setDepartmentId('');
    setDepartmentName('');
    setDepartmentNotificationEmail('');
    setDepartmentActive(true);
    setError('');
    setNotice('');
  }

  function startEditingDepartment() {
    setDepartmentMode('edit');
    setDepartmentId('');
    setDepartmentName('');
    setDepartmentNotificationEmail('');
    setDepartmentActive(true);
    setError('');
    setNotice('');
  }

  async function saveDepartment(event) {
    event.preventDefault();
    const isEditing = departmentMode === 'edit';
    if (isEditing && !selectedDepartment) {
      setError('Choose a department before saving changes.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const body = {
        name: departmentName.trim(),
        notificationEmail: departmentNotificationEmail.trim(),
        active: departmentActive,
        ...(isEditing ? { version: selectedDepartment.version } : {}),
      };
      const updated = isEditing
        ? await backendApi.updateDepartment(token, selectedDepartment.id, body)
        : await backendApi.createDepartment(token, body);
      setDepartments((current) => isEditing
        ? current.map((item) => item.id === updated.id ? updated : item)
        : [...current, updated].sort((a, b) => a.name.localeCompare(b.name)));
      if (isEditing) {
        setDepartmentId(updated.id);
        setNotice('Department settings saved.');
      } else {
        setDepartmentId('');
        setDepartmentName('');
        setDepartmentNotificationEmail('');
        setDepartmentActive(true);
        setNotice('Department created.');
      }
    } catch (reason) {
      reportFailure(reason, 'Could not save the department.');
    } finally {
      setBusy(false);
    }
  }

  async function selectSector(id) {
    setSelectedId(id);
    setError('');
    setNotice('');
    const sector = sectors.find((item) => item.id === id);
    if (!sector) {
      setMembers([]);
      setSectorName('');
      setNotificationEmail('');
      setSectorActive(true);
      return;
    }
    setSectorName(sector.name);
    setNotificationEmail(sector.notificationEmail);
    setSectorActive(sector.active);
    try {
      setMembers(await backendApi.sectorMembers(token, sector.id));
    } catch (reason) {
      reportFailure(reason, 'Could not load sector members.');
    }
  }

  async function saveSector(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = selectedSector
        ? await backendApi.updateSector(token, selectedSector.id, {
            name: sectorName.trim(),
            notificationEmail: notificationEmail.trim(),
            active: sectorActive,
            version: selectedSector.version,
          })
        : await backendApi.createSector(token, {
            name: sectorName.trim(),
            notificationEmail: notificationEmail.trim(),
            active: sectorActive,
          });
      setSectors((current) => selectedSector
        ? current.map((sector) => sector.id === updated.id ? updated : sector)
        : [...current, updated].sort((a, b) => a.name.localeCompare(b.name)));
      setSelectedId(updated.id);
      setNotice(selectedSector ? 'Sector settings saved.' : 'Sector created.');
    } catch (reason) {
      reportFailure(reason, 'Could not save the sector.');
    } finally {
      setBusy(false);
    }
  }

  function startNewSector() {
    setSelectedId('');
    setSectorName('');
    setNotificationEmail('');
    setSectorActive(true);
    setMembers([]);
    setError('');
    setNotice('');
  }

  async function addMember(event) {
    event.preventDefault();
    if (!selectedSector || !memberSubject.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const added = await backendApi.addSectorMember(token, selectedSector.id, memberSubject.trim());
      setMembers((current) => current.includes(added) ? current : [...current, added]);
      setMemberSubject('');
      setNotice('Sector member added.');
    } catch (reason) {
      reportFailure(reason, 'Could not add the sector member.');
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(subject) {
    if (!selectedSector) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await backendApi.removeSectorMember(token, selectedSector.id, subject);
      setMembers((current) => current.filter((member) => member !== subject));
      setNotice('Sector member removed.');
    } catch (reason) {
      reportFailure(reason, 'Could not remove the sector member.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="live-page page-enter management-page">
      <div className="live-page-heading">
        <div><p className="eyebrow">ADMINISTRATION · SYSTEM CONFIGURATION</p><h1>Settings</h1><p>Manage departments, system roles and permissions, and submission sectors.</p></div>
        <div className="management-page__heading-actions">
          <TooltipProvider delayDuration={0}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  ref={guideTriggerRef}
                  type="button"
                  aria-label="How to use this page"
                  className={`btn btn-outline management-guide-trigger${guideDismissed ? ' is-compact' : ''}`}
                  onClick={openGuide}
                >
                  <CircleHelp size={15} aria-hidden="true" />
                  <span className="guide-trigger-label">How to use this page</span>
                </button>
              </TooltipTrigger>
              <TooltipContent
                className="page-guide-trigger-tooltip"
                side="bottom"
                align="start"
                sideOffset={8}
                collisionPadding={12}
              >
                Open a guided walkthrough of departments, assignment areas, role permissions, and sector routing.
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <button className="btn btn-outline" disabled={loadingAdmin || loadingSectors} onClick={() => {
            setLoadingAdmin(true);
            void loadAdminData();
            setLoadingSectors(true);
            void loadSectors();
          }}>
            <RefreshCw size={15} className={loadingAdmin || loadingSectors ? 'spin' : ''} />Refresh
          </button>
        </div>
      </div>
      {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}
      {notice && <p className="management-notice" role="status">{notice}</p>}

      <section id="admin-management-departments" className="live-panel management-panel">
        <div className="live-panel-heading management-department-heading">
          <div className="management-panel-title">
            <span className="management-panel-icon"><Building2 size={19} /></span>
            <div><p className="eyebrow">ORGANIZATION</p><h2>Manage departments</h2></div>
          </div>
          <div className="management-department-actions" role="group" aria-label="Department actions">
            <button
              className={`btn ${departmentMode === 'create' ? 'btn-primary' : 'btn-outline'}`}
              type="button"
              aria-pressed={departmentMode === 'create'}
              disabled={busy}
              onClick={startNewDepartment}
            >
              <Plus size={14} />Add department
            </button>
            <button
              className={`btn ${departmentMode === 'edit' ? 'btn-primary' : 'btn-outline'}`}
              type="button"
              aria-pressed={departmentMode === 'edit'}
              disabled={busy || loadingAdmin || departments.length === 0}
              onClick={startEditingDepartment}
            >
              <Building2 size={14} />Edit existing
            </button>
          </div>
        </div>
        <p className="management-help">
          {departmentMode === 'create'
            ? 'Create a new department without changing existing departments.'
            : 'Choose a department to load its settings. Deactivation preserves staff and historical records.'}
        </p>
        {departmentMode === 'edit' && (
          <label className="form-field management-department-select">
            Choose a department to edit
            <select value={departmentId} onChange={(event) => selectDepartment(event.target.value)}>
              <option value="">Select a department…</option>
              {departments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}{item.active ? '' : ' (inactive)'}
                </option>
              ))}
            </select>
          </label>
        )}
        {departmentMode === 'edit' && !selectedDepartment && (
          <p className="management-department-prompt">
            Select a department above to load its current settings.
          </p>
        )}
        {(departmentMode === 'create' || selectedDepartment) && (
          <form className="management-form" onSubmit={saveDepartment}>
            <label className="form-field">Department name<input required maxLength={120} placeholder="e.g. Community Health" value={departmentName} onChange={(event) => setDepartmentName(event.target.value)} /></label>
            <label className="form-field">Department notification email<input required type="email" maxLength={320} placeholder="department@unipod.mak.ac.ug" value={departmentNotificationEmail} onChange={(event) => setDepartmentNotificationEmail(event.target.value)} /></label>
            <label className="management-checkbox"><input type="checkbox" checked={departmentActive} onChange={(event) => setDepartmentActive(event.target.checked)} />Active and available for staff assignments</label>
            <div className="form-actions"><button className="btn btn-primary" type="submit" disabled={busy}>{busy ? <LoaderCircle size={15} className="spin" /> : <Save size={15} />}{departmentMode === 'edit' ? 'Save changes' : 'Create department'}</button></div>
          </form>
        )}
      </section>

      <section id="admin-management-assignment-areas" className="live-panel management-panel">
        <div className="live-panel-heading"><div><p className="eyebrow">ORGANIZATION</p><h2>Staff assignment areas</h2></div></div>
        <p className="management-help">Assign one or more active sectors to staff in the directory. Create or update assignment areas in Sector Routing below.</p>
        {loadingAdmin || loadingSectors
          ? <div className="live-loading"><LoaderCircle className="spin" size={18} />Loading assignment areas…</div>
          : activeSectors.length
            ? <div className="management-assignment-areas">{activeSectors.map((sector) => <span key={sector.id}>{sector.name}</span>)}</div>
            : <p className="live-empty">No active assignment areas are available.</p>}
      </section>

      <section id="admin-management-role-permissions" className="live-panel management-panel">
        <div className="live-panel-heading"><div><p className="eyebrow">ACCESS CONTROL</p><h2>System roles and permissions</h2></div></div>
        <p className="management-help">Configure permissions for each role. Administrator access is protected. The backend must enforce every permission on each request.</p>
        {loadingAdmin
          ? <div className="live-loading"><LoaderCircle className="spin" size={18} />Loading roles…</div>
          : roles.map((item) => {
            const selected = roleDrafts[item.id] ?? item.permissions;
            const changed = selected.length !== item.permissions.length || selected.some((permission) => !item.permissions.includes(permission));
            return <div className="management-role" key={item.id}>
              <div className="management-role-heading"><div><h3>{item.name}</h3><small>{item.id === 'ADMINISTRATOR' ? 'Protected system role' : 'Role permissions'}</small></div>
                <button className="btn btn-outline" type="button" disabled={busy || !item.editable || !changed} onClick={() => void saveRolePermissions(item)}>{busy ? <LoaderCircle size={14} className="spin" /> : <Save size={14} />}Save permissions</button>
              </div>
              {item.editable
                ? <div className="management-permissions">{permissions.map((permission) => <label key={permission.id} title={permission.description}><input type="checkbox" checked={selected.includes(permission.id)} disabled={busy} onChange={(event) => setRoleDrafts((current) => {
                    const currentPermissions = current[item.id] ?? item.permissions;
                    const next = event.target.checked
                      ? [...currentPermissions, permission.id]
                      : currentPermissions.filter((id) => id !== permission.id);
                    return { ...current, [item.id]: next };
                  })} />{permission.name}</label>)}</div>
                : <div className="management-permissions">{permissions.filter((permission) => selected.includes(permission.id)).map((permission) => <span key={permission.id}>{permission.name}</span>)}</div>}
            </div>;
          })}
      </section>

      <section id="admin-management-sector-routing" className="live-panel management-panel">
        <div className="live-panel-heading"><div className="management-panel-title"><span className="management-panel-icon"><Route size={19} /></span><div><p className="eyebrow">SECTOR ROUTING</p><h2>Manage sectors</h2></div></div><button className="btn btn-outline" onClick={startNewSector}><Plus size={14} />New sector</button></div>
        {loadingSectors && <LoadingSkeleton label="Loading sectors…" variant="list" />}
        {!loadingSectors && sectorCatalogLoaded && sectors.length === 0 && <p className="management-help">No sectors are configured yet. Create one to enable forwarding submissions to a sector.</p>}
        {sectors.length > 0 && <label className="form-field">Existing sector<select value={selectedId} onChange={(event) => void selectSector(event.target.value)}><option value="">Create a new sector…</option>{sectors.map((sector) => <option key={sector.id} value={sector.id}>{sector.name}{sector.active ? '' : ' (inactive)'}</option>)}</select></label>}
        <form className="management-form" onSubmit={saveSector}>
          <label className="form-field">Sector name<input required maxLength={120} placeholder="e.g. Health Sciences" value={sectorName} onChange={(event) => setSectorName(event.target.value)} /></label>
          <label className="form-field">Notification email<input required type="email" maxLength={320} placeholder="sector@unipod.mak.ac.ug" value={notificationEmail} onChange={(event) => setNotificationEmail(event.target.value)} /></label>
          <label className="management-checkbox"><input type="checkbox" checked={sectorActive} onChange={(event) => setSectorActive(event.target.checked)} />Active and available for case routing</label>
          <div className="form-actions"><button className="btn btn-primary" type="submit" disabled={busy}>{busy ? <LoaderCircle size={15} className="spin" /> : <Save size={15} />}{selectedSector ? 'Save sector' : 'Create sector'}</button></div>
        </form>
        {selectedSector && <div className="management-members">
          <h3>Sector officers</h3>
          <form className="management-member-form" onSubmit={addMember}>
            <label className="form-field">Officer account identifier<input required maxLength={255} value={memberSubject} onChange={(event) => setMemberSubject(event.target.value)} placeholder="Email or JWT subject" /></label>
            <button className="btn btn-outline" type="submit" disabled={busy}><Plus size={14} />Add member</button>
          </form>
          {members.length
            ? <ul className="management-member-list">{members.map((subject) => <li key={subject}><span>{subject}</span><button className="icon-button" disabled={busy} onClick={() => void removeMember(subject)} aria-label={`Remove ${subject}`}><Trash2 size={15} /></button></li>)}</ul>
            : <p className="live-empty">No officers are assigned to this sector.</p>}
        </div>}
      </section>

      {guideOpen && spotlightRect && createPortal(
        <div className="page-guide" aria-label="Admin settings guide">
          <div
            className="page-guide__shade"
            style={{ top: 0, left: 0, width: spotlightRect.viewportWidth, height: spotlightRect.top }}
            aria-hidden="true"
          />
          <div
            className="page-guide__shade"
            style={{
              top: spotlightRect.top,
              left: 0,
              width: spotlightRect.left,
              height: spotlightRect.bottom - spotlightRect.top,
            }}
            aria-hidden="true"
          />
          <div
            className="page-guide__shade"
            style={{
              top: spotlightRect.top,
              left: spotlightRect.right,
              width: spotlightRect.viewportWidth - spotlightRect.right,
              height: spotlightRect.bottom - spotlightRect.top,
            }}
            aria-hidden="true"
          />
          <div
            className="page-guide__shade"
            style={{
              top: spotlightRect.bottom,
              left: 0,
              width: spotlightRect.viewportWidth,
              height: spotlightRect.viewportHeight - spotlightRect.bottom,
            }}
            aria-hidden="true"
          />
          <div
            className="page-guide__spotlight"
            style={{
              top: spotlightRect.top,
              left: spotlightRect.left,
              width: spotlightRect.right - spotlightRect.left,
              height: spotlightRect.bottom - spotlightRect.top,
            }}
            aria-hidden="true"
          />
          <section
            className="page-guide__card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-management-tour-title"
            aria-describedby="admin-management-tour-description"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                closeGuide();
                return;
              }
              if (event.key !== 'Tab') return;

              const controls = Array.from(
                event.currentTarget.querySelectorAll('button:not(:disabled)'),
              );
              const first = controls[0];
              const last = controls[controls.length - 1];
              if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
              }
            }}
            style={{
              top: spotlightRect.popoverTop,
              left: spotlightRect.popoverLeft,
              width: spotlightRect.popoverWidth,
            }}
          >
            <header className="page-guide__header">
              <span>ADMIN SETTINGS GUIDE · {guideStep + 1} OF {ADMIN_MANAGEMENT_GUIDE_STEPS.length}</span>
              <button type="button" onClick={closeGuide} aria-label="Close admin settings guide">
                <X size={16} aria-hidden="true" />
              </button>
            </header>
            <h2 id="admin-management-tour-title">{ADMIN_MANAGEMENT_GUIDE_STEPS[guideStep].title}</h2>
            <p id="admin-management-tour-description">{ADMIN_MANAGEMENT_GUIDE_STEPS[guideStep].description}</p>
            <footer>
              <button type="button" className="page-guide__skip" onClick={closeGuide}>
                Skip guide
              </button>
              <div>
                <button
                  type="button"
                  className="page-guide__back"
                  onClick={() => moveGuide(-1)}
                  disabled={guideStep === 0}
                >
                  <ArrowLeft size={14} aria-hidden="true" />Back
                </button>
                <button type="button" className="page-guide__next" onClick={() => moveGuide(1)}>
                  {guideStep === ADMIN_MANAGEMENT_GUIDE_STEPS.length - 1 ? 'Finish' : 'Next'}
                  {guideStep < ADMIN_MANAGEMENT_GUIDE_STEPS.length - 1 && <ArrowRight size={14} aria-hidden="true" />}
                </button>
              </div>
            </footer>
          </section>
        </div>,
        document.body,
      )}
    </div>
  );
}
