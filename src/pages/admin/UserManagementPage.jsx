import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, CircleAlert, CircleHelp, Eye, EyeOff, LoaderCircle, RefreshCw, Save, ShieldAlert, Sparkles, UserPlus, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, backendApi } from '@/services/backend-api';
import { CurvedSelect } from '@/components/CurvedSelect';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import '../../components/PageGuide.css';
import './AdminManagementPage.css';
import '../notifications.css';

const USER_MANAGEMENT_GUIDE_KEY = 'user-management-guide-dismissed';
const USER_MANAGEMENT_GUIDE_STEPS = [
  {
    target: '#user-management-create-account',
    title: 'Create a staff account',
    description: 'Add a staff member, choose their initial role and department, and set a secure initial password.',
  },
  {
    target: '#user-management-account-categories',
    title: 'Switch account categories',
    description: 'Active accounts appear first. Choose Deactivated to review inactive accounts and reactivate them.',
  },
  {
    target: '#user-management-search',
    title: 'Find a staff member',
    description: 'Search the selected category by staff name, email address, or role.',
  },
  {
    target: '#user-management-directory-table',
    title: 'Manage roles and access',
    description: 'Review each account, update its role or department, save changes, or deactivate/reactivate it. Administrator accounts are protected.',
  },
];

const FALLBACK_ROLES = [
  { id: 'INNOVATION_COORDINATOR', name: 'Innovation Coordinator' },
  { id: 'DEPARTMENT_COORDINATOR', name: 'Department Coordinator' },
  { id: 'DEPARTMENT_HEAD', name: 'Department Head' },
  { id: 'FINANCE_OFFICER', name: 'Finance Officer' },
  { id: 'RECEPTIONIST', name: 'Receptionist' },
  { id: 'FACT_FINDING_OFFICER', name: 'Fact-finding Officer' },
  { id: 'REVIEWER', name: 'Reviewer' },
  { id: 'SECTOR_OFFICER', name: 'Sector Officer' },
  { id: 'IP_LIAISON', name: 'IP Liaison' },
  { id: 'TEXTILE_DOMAIN_OWNER', name: 'Textile Domain Owner' },
  { id: 'SUBMITTER', name: 'Submitter' },
  { id: 'OBSERVER', name: 'Observer' },
];

function formatRole(role) {
  return role
    .replace(/^ROLE_/, '')
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function UserManagementPage({ token, onUnauthorized }) {
  const [users, setUsers] = useState([]);
  const [userDrafts, setUserDrafts] = useState({});
  const [departments, setDepartments] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userFilter, setUserFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [userStatus, setUserStatus] = useState('active');
  const [guideOpen, setGuideOpen] = useState(
    () => window.localStorage.getItem(USER_MANAGEMENT_GUIDE_KEY) !== 'true',
  );
  const [guideDismissed, setGuideDismissed] = useState(
    () => window.localStorage.getItem(USER_MANAGEMENT_GUIDE_KEY) === 'true',
  );
  const [guideStep, setGuideStep] = useState(0);
  const [spotlightRect, setSpotlightRect] = useState(null);
  const guideTriggerRef = useRef(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showInitialPassword, setShowInitialPassword] = useState(false);
  const [role, setRole] = useState('REVIEWER');
  const [accountDepartmentId, setAccountDepartmentId] = useState('');
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [userToDeactivate, setUserToDeactivate] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [createError, setCreateError] = useState('');
  const [deactivationError, setDeactivationError] = useState('');
  const [notice, setNotice] = useState('');

  const roleOptions = roles.length > 0 ? roles : FALLBACK_ROLES;
  const availableRoles = useMemo(() => [...new Set([
    ...roleOptions.map((item) => item.id),
    ...users.map((user) => user.role),
  ])].sort(), [roleOptions, users]);
  const filteredUsers = useMemo(() => {
    const query = userFilter.trim().toLowerCase();
    return users.filter((user) => {
      if (user.active !== (userStatus === 'active')) return false;
      const matchesQuery = !query
        || `${user.fullName} ${user.email} ${user.role}`.toLowerCase().includes(query);
      const matchesRole = !roleFilter || user.role === roleFilter;
      const userDepartmentId = user.departmentId ?? '';
      const matchesDepartment = !departmentFilter
        || (departmentFilter === '__unassigned__'
          ? !userDepartmentId
          : userDepartmentId === departmentFilter);
      const matchesStatus = !statusFilter
        || (statusFilter === 'active' ? user.active : !user.active);
      return matchesQuery && matchesRole && matchesDepartment && matchesStatus;
    });
  }, [users, userFilter, roleFilter, departmentFilter, statusFilter, userStatus]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [currentUsers, currentDepartments, currentRoles] = await Promise.all([
        backendApi.adminUsers(token),
        backendApi.adminDepartments(token),
        backendApi.adminRoles(token),
      ]);
      setUsers(currentUsers);
      setDepartments(currentDepartments);
      setRoles(currentRoles);
      setUserDrafts(Object.fromEntries(currentUsers.map((user) => [user.id, {
        role: user.role,
        departmentId: user.departmentId ?? '',
      }])));
      setRole((current) => current || currentRoles.find((item) => item.id !== 'ADMINISTRATOR')?.id || '');
      return true;
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
      else setError(reason instanceof Error ? reason.message : 'Could not load user management data.');
      return false;
    } finally {
      setLoading(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useLayoutEffect(() => {
    if (!guideOpen || loading) return undefined;

    const target = document.querySelector(USER_MANAGEMENT_GUIDE_STEPS[guideStep].target);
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
  }, [guideOpen, guideStep, loading]);

  useEffect(() => {
    if (guideOpen && spotlightRect) {
      document.querySelector('.page-guide__next')?.focus();
    }
  }, [guideOpen, guideStep, spotlightRect]);

  function closeGuide() {
    window.localStorage.setItem(USER_MANAGEMENT_GUIDE_KEY, 'true');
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
    if (nextStep >= USER_MANAGEMENT_GUIDE_STEPS.length) {
      closeGuide();
      return;
    }
    setGuideStep(nextStep);
  }

  function reportFailure(reason, fallback) {
    if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
    else setError(reason instanceof Error ? reason.message : fallback);
  }

  async function createUser(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setCreateError('');
    setNotice('');
    try {
      const created = await backendApi.createUser(token, {
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        role,
        departmentId: accountDepartmentId,
      });
      setUsers((current) => [created, ...current]);
      setUserDrafts((current) => ({
        ...current,
        [created.id]: {
          role: created.role,
          departmentId: created.departmentId ?? '',
        },
      }));
      setFullName('');
      setEmail('');
      setPassword('');
      setShowInitialPassword(false);
      setAccountDepartmentId('');
      setNotice('The account was created. Share its initial password securely with the account holder.');
      setIsCreateDialogOpen(false);
      toast.success('Staff account created', {
        description: `${created.email} has been added to the staff directory.`,
      });
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
      else {
        const message = reason instanceof Error ? reason.message : 'Could not create the account.';
        setError(message);
        setCreateError(message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function saveUser(user) {
    const draft = userDrafts[user.id] ?? { role: user.role, departmentId: user.departmentId ?? '' };
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await backendApi.updateAdminUser(token, user.id, {
        role: draft.role,
        departmentId: draft.departmentId,
        version: user.version,
      });
      setUsers((current) => current.map((item) => item.id === updated.id ? updated : item));
      setUserDrafts((current) => ({
        ...current,
        [updated.id]: {
          role: updated.role,
          departmentId: updated.departmentId ?? '',
        },
      }));
      setNotice(`Access settings updated for ${updated.email}.`);
      toast.success('Access settings saved', {
        description: `Role and department access for ${updated.email} have been updated.`,
      });
    } catch (reason) {
      reportFailure(reason, 'Could not update the account.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleUserActive(user) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await backendApi.setAdminUserActive(token, user.id, !user.active, user.version);
      setUsers((current) => current.map((item) => item.id === updated.id ? updated : item));
      setNotice(`${updated.email} is now ${updated.active ? 'active' : 'deactivated'}.`);
      toast.success(updated.active ? 'Account reactivated' : 'Account deactivated', {
        description: `${updated.email} is now ${updated.active ? 'active' : 'deactivated'}.`,
      });
      return true;
    } catch (reason) {
      reportFailure(reason, 'Could not update account status.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeactivation() {
    if (!userToDeactivate || busy) return;
    setDeactivationError('');
    const updated = await toggleUserActive(userToDeactivate);
    if (updated) setUserToDeactivate(null);
    else setDeactivationError('The account could not be deactivated. Please try again.');
  }

  return (
    <div className="live-page page-enter management-page">
      <section className="inbox-hero management-hero" aria-labelledby="user-management-title">
        <div className="inbox-hero-copy">
          <p className="inbox-eyebrow"><Sparkles size={13} /> ADMINISTRATION · USER ACCESS</p>
          <h1 id="user-management-title">User <em>management</em></h1>
          <p className="inbox-hero-description">Create accounts and manage staff roles, departments, and account status.</p>
          <div className="inbox-hero-meta">
            <span><i /> {loading ? 'Loading staff' : `${users.length} staff accounts`}</span>
            <span>One directory for roles and access</span>
          </div>
          <div className="management-page__heading-actions heading-actions">
          <TooltipProvider delayDuration={0}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button ref={guideTriggerRef} type="button" aria-label="How to use this page" className={`btn btn-outline management-guide-trigger${guideDismissed ? ' is-compact' : ''}`} onClick={openGuide}>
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
                Open a guided walkthrough of account creation, categories, search, and access controls.
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <Dialog
            open={isCreateDialogOpen}
            onOpenChange={(open) => {
              if (open || !busy) {
                setIsCreateDialogOpen(open);
                setShowInitialPassword(false);
                if (!open) setCreateError('');
              }
            }}
          >
            <DialogTrigger asChild>
              <button id="user-management-create-account" className="btn btn-primary management-create-account-trigger" type="button" aria-label="Open account creation dialog" disabled={loading}>
                <UserPlus size={15} />Create account
              </button>
            </DialogTrigger>
            <DialogContent className="user-create-dialog">
              <DialogHeader className="user-create-dialog__header">
                <span className="user-create-dialog__icon"><UserPlus size={20} aria-hidden="true" /></span>
                <p className="eyebrow">IDENTITY · STAFF ACCESS</p>
                <DialogTitle className="user-create-dialog__title">Create staff account</DialogTitle>
                <DialogDescription className="user-create-dialog__description">
                  Create an active staff account and assign its initial role and department. Passwords are never returned by the API.
                </DialogDescription>
              </DialogHeader>
              {createError && <p className="user-create-dialog__error" role="alert">{createError}</p>}
              <form className="user-create-dialog__form" onSubmit={createUser}>
                <label className="form-field">Full name<input required maxLength={160} autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>
                <label className="form-field">Email address<input type="email" required maxLength={254} autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
                <label className="form-field">Initial password
                  <div className="password-input-wrap">
                    <input type={showInitialPassword ? 'text' : 'password'} required minLength={12} maxLength={72} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
                    <button className="password-visibility-toggle" type="button" aria-label={showInitialPassword ? 'Hide initial password' : 'Show initial password'} aria-pressed={showInitialPassword} onClick={() => setShowInitialPassword((visible) => !visible)}>
                      {showInitialPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                  <small className="field-note">Use at least 12 characters. Do not reuse your own password.</small>
                </label>
                <label className="form-field">Role<select required value={role} onChange={(event) => setRole(event.target.value)}>{roleOptions.filter((item) => item.id !== 'ADMINISTRATOR').map((item) => <option key={item.id} value={item.id}>{formatRole(item.name ?? item.id)}</option>)}</select></label>
                <label className="form-field">Department<select value={accountDepartmentId} onChange={(event) => setAccountDepartmentId(event.target.value)}><option value="">No department</option>{departments.filter((item) => item.active).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                <div className="user-create-dialog__actions">
                  <DialogClose asChild>
                    <button className="btn btn-outline" type="button" disabled={busy}>Cancel</button>
                  </DialogClose>
                  <button className="btn btn-primary" type="submit" disabled={busy || loading || !role}>
                    {busy ? <LoaderCircle size={15} className="spin" /> : <UserPlus size={15} />}
                    {busy ? 'Creating account…' : 'Create account'}
                  </button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
          <button className="btn btn-outline" disabled={loading} onClick={async () => {
            if (await loadData()) toast.success('Staff directory refreshed');
          }}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} />Refresh
          </button>
          </div>
        </div>
        <div className="inbox-hero-art" aria-hidden="true">
          <div className="inbox-orbit inbox-orbit-one" />
          <div className="inbox-orbit inbox-orbit-two" />
          <div className="inbox-hero-bell"><Users size={30} strokeWidth={1.5} /></div>
          <div className="inbox-float-card">
            <span className="inbox-float-icon"><Sparkles size={14} /></span>
            <span><b>{users.length}</b><small>staff accounts</small></span>
          </div>
          <span className="inbox-spark inbox-spark-one">✦</span>
          <span className="inbox-spark inbox-spark-two">✧</span>
        </div>
      </section>
      {error && <div className="api-error api-error-banner" role="alert"><CircleAlert size={17} />{error}</div>}
      {notice && <p className="management-notice" role="status">{notice}</p>}

      <section className="live-panel management-panel management-directory-panel">
        <div className="live-panel-heading">
          <div>
            <p className="eyebrow">STAFF DIRECTORY</p>
            <h2>{userStatus === 'active' ? 'Active staff accounts' : 'Deactivated accounts'}</h2>
          </div>
        </div>
        <p className="management-help">Change a staff member’s role or department, or deactivate/reactivate their account. Deactivation preserves account history.</p>
        <div className="management-directory-toolbar">
          <div id="user-management-account-categories" className="management-account-categories" role="group" aria-label="Account category">
            <button type="button" className={userStatus === 'active' ? 'is-selected' : ''} aria-pressed={userStatus === 'active'} onClick={() => {
              setUserStatus('active');
              setStatusFilter('');
            }}>Active <span>{users.filter((user) => user.active).length}</span></button>
            <button type="button" className={userStatus === 'deactivated' ? 'is-selected' : ''} aria-pressed={userStatus === 'deactivated'} onClick={() => {
              setUserStatus('deactivated');
              setStatusFilter('');
            }}>Deactivated <span>{users.filter((user) => !user.active).length}</span></button>
          </div>
        </div>
        <div className="management-directory-filters">
          <label id="user-management-search" className="form-field management-search">
            Search staff
            <input type="search" value={userFilter} onChange={(event) => setUserFilter(event.target.value)} placeholder="Name, email, or role" />
          </label>
          <div className="management-directory-filter">
            <CurvedSelect
              ariaLabel="Filter by role"
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
              options={[
                { value: '', label: 'All roles' },
                ...availableRoles.map((roleId) => ({ value: roleId, label: formatRole(roleId) })),
              ]}
            />
          </div>
          <div className="management-directory-filter">
            <CurvedSelect
              ariaLabel="Filter by department"
              value={departmentFilter}
              onChange={(event) => setDepartmentFilter(event.target.value)}
              options={[
                { value: '', label: 'All departments' },
                { value: '__unassigned__', label: 'No department' },
                ...departments.map((department) => ({
                  value: department.id,
                  label: `${department.name}${department.active ? '' : ' (inactive)'}`,
                })),
              ]}
            />
          </div>
          <div className="management-directory-filter">
            <CurvedSelect
              ariaLabel="Filter by account status"
              value={statusFilter}
              onChange={(event) => {
                const nextStatus = event.target.value;
                setStatusFilter(nextStatus);
                if (nextStatus === 'active') setUserStatus('active');
                if (nextStatus === 'deactivated') setUserStatus('deactivated');
              }}
              options={[
                { value: '', label: 'All statuses' },
                { value: 'active', label: 'Active' },
                { value: 'deactivated', label: 'Deactivated' },
              ]}
            />
          </div>
        </div>
        {loading
          ? <div className="live-loading"><LoaderCircle className="spin" size={18} />Loading staff and access settings…</div>
          : <div id="user-management-directory-table" className="live-table-wrap">
            <TooltipProvider delayDuration={0}>
            <table className="live-table management-table">
              <thead><tr><th>Staff member</th><th>Role</th><th>Department</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {filteredUsers.map((user) => {
                  const draft = userDrafts[user.id] ?? { role: user.role, departmentId: user.departmentId ?? '' };
                  const changed = draft.role !== user.role || draft.departmentId !== (user.departmentId ?? '');
                  const protectedUser = user.role === 'ADMINISTRATOR';
                  const staffIdentity = (
                    <div className={user.active ? '' : 'management-deactivated-identity'} tabIndex={user.active ? undefined : 0}>
                      <span className="management-staff-name">{user.fullName}</span>
                      <small>{user.email}</small>
                    </div>
                  );
                  return <tr key={user.id}>
                    <td>{user.active
                      ? staffIdentity
                      : <Tooltip>
                        <TooltipTrigger asChild>{staffIdentity}</TooltipTrigger>
                        <TooltipContent className="management-deactivated-tooltip" side="top">
                          Sign-in and staff access are disabled. Reactivate this account to restore access.
                        </TooltipContent>
                      </Tooltip>}</td>
                    <td><CurvedSelect ariaLabel={`Role for ${user.email}`} disabled={busy || protectedUser} value={draft.role} onChange={(event) => setUserDrafts((current) => ({ ...current, [user.id]: { ...draft, role: event.target.value } }))} options={roleOptions.filter((item) => item.id !== 'ADMINISTRATOR').map((item) => ({ value: item.id, label: formatRole(item.name ?? item.id) }))} /></td>
                    <td><CurvedSelect ariaLabel={`Department for ${user.email}`} disabled={busy || protectedUser} value={draft.departmentId} placeholder="No department" onChange={(event) => setUserDrafts((current) => ({ ...current, [user.id]: { ...draft, departmentId: event.target.value } }))} options={departments.filter((item) => item.active || item.id === draft.departmentId).map((item) => ({ value: item.id, label: `${item.name}${item.active ? '' : ' (inactive)'}` }))} /></td>
                    <td>{user.active
                      ? <span className="stage-pill stage-completed">Active</span>
                      : <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="stage-pill stage-draft management-deactivated-status" tabIndex={0}>Deactivated</span>
                        </TooltipTrigger>
                        <TooltipContent className="management-deactivated-tooltip" side="top">
                          Sign-in and staff access are disabled. Reactivate this account to restore access.
                        </TooltipContent>
                      </Tooltip>}</td>
                    <td><div className="management-row-actions">
                      <button className="btn btn-outline" type="button" disabled={busy || protectedUser || !changed} onClick={() => void saveUser(user)}>{busy ? <LoaderCircle size={14} className="spin" /> : <Save size={14} />}Save</button>
                      <button className="btn btn-outline" type="button" disabled={busy || protectedUser} onClick={() => {
                        if (user.active) {
                          setDeactivationError('');
                          setUserToDeactivate(user);
                        } else {
                          void toggleUserActive(user);
                        }
                      }}>{user.active ? 'Deactivate' : 'Reactivate'}</button>
                      {protectedUser && <small className="field-note">Protected</small>}
                    </div></td>
                  </tr>;
                })}
                {filteredUsers.length === 0 && <tr><td colSpan="5" className="management-empty">{userFilter || roleFilter || departmentFilter || statusFilter
                  ? 'No staff accounts match these filters.'
                  : userStatus === 'active' ? 'No active staff accounts.' : 'No deactivated accounts.'}</td></tr>}
              </tbody>
            </table>
            </TooltipProvider>
          </div>}
      </section>
      <AlertDialog
        open={Boolean(userToDeactivate)}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setUserToDeactivate(null);
            setDeactivationError('');
          }
        }}
      >
        <AlertDialogContent className="user-deactivation-dialog">
          <AlertDialogHeader className="user-deactivation-dialog__header">
            <span className="user-deactivation-dialog__icon"><ShieldAlert size={20} aria-hidden="true" /></span>
            <AlertDialogTitle className="user-deactivation-dialog__title">Deactivate this account?</AlertDialogTitle>
            <AlertDialogDescription className="user-deactivation-dialog__description">
              {userToDeactivate
                ? <>{userToDeactivate.fullName && userToDeactivate.fullName !== userToDeactivate.email
                  ? <><strong>{userToDeactivate.fullName}</strong> ({userToDeactivate.email})</>
                  : <strong>{userToDeactivate.email}</strong>} will lose staff access. Their account history will be preserved, and you can reactivate them later.</>
                : 'The staff member will lose access, but their account history will be preserved.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deactivationError && <p className="user-deactivation-dialog__error" role="alert">{deactivationError}</p>}
          <AlertDialogFooter className="user-deactivation-dialog__footer">
            <AlertDialogCancel
              className="user-deactivation-dialog__cancel"
              disabled={busy}
              onClick={() => setDeactivationError('')}
            >
              Keep account
            </AlertDialogCancel>
            <button
              type="button"
              className="user-deactivation-dialog__confirm"
              disabled={busy || !userToDeactivate}
              onClick={() => void confirmDeactivation()}
            >
              {busy ? <LoaderCircle size={15} className="spin" /> : <ShieldAlert size={15} />}
              {busy ? 'Deactivating…' : 'Deactivate account'}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {guideOpen && spotlightRect && createPortal(
        <div className="page-guide" aria-label="User management guide">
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
            aria-labelledby="user-management-tour-title"
            aria-describedby="user-management-tour-description"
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
              <span>USER MANAGEMENT GUIDE · {guideStep + 1} OF {USER_MANAGEMENT_GUIDE_STEPS.length}</span>
              <button type="button" onClick={closeGuide} aria-label="Close user management guide">
                <X size={16} aria-hidden="true" />
              </button>
            </header>
            <h2 id="user-management-tour-title">{USER_MANAGEMENT_GUIDE_STEPS[guideStep].title}</h2>
            <p id="user-management-tour-description">{USER_MANAGEMENT_GUIDE_STEPS[guideStep].description}</p>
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
                <button
                  type="button"
                  className="page-guide__next"
                  onClick={() => moveGuide(1)}
                >
                  {guideStep === USER_MANAGEMENT_GUIDE_STEPS.length - 1 ? 'Finish' : 'Next'}
                  {guideStep < USER_MANAGEMENT_GUIDE_STEPS.length - 1 && <ArrowRight size={14} aria-hidden="true" />}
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
