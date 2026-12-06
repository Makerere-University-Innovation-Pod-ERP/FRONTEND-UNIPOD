const SESSION_KEY = 'unipod.access-token';
export const SUBMISSION_INTAKE_ROLES = [
  'ROLE_ADMINISTRATOR',
  'ROLE_INNOVATION_COORDINATOR',
  'ROLE_RECEPTIONIST',
  'ROLE_FACT_FINDING_OFFICER',
];

const DEPARTMENT_ROLE_MAP = {
  TEXTILE: 'ROLE_TEXTILE_DOMAIN_OWNER',
  CNC: 'ROLE_CNC_DOMAIN_OWNER',
  TELECOMS: 'ROLE_TELECOMS_DOMAIN_OWNER',
  MULTIMEDIA: 'ROLE_MULTIMEDIA_OFFICER',
};

function decodePayload(token) {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const bytes = Uint8Array.from(
      atob(payload.replace(/-/g, '+').replace(/_/g, '/')),
      (character) => character.charCodeAt(0),
    );
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

export function createSession(response) {
  const payload = decodePayload(response.accessToken);
  const roles = Array.isArray(payload?.roles) ? payload.roles : [];
  return {
    accessToken: response.accessToken,
    refreshToken: response.refreshToken ?? null,
    expiresAt: response.expiresAt,
    refreshExpiresAt: response.refreshExpiresAt ?? null,
    email: payload?.email || null,
    subject: payload?.name || payload?.email || payload?.sub || 'Signed-in user',
    roles: roles.map((role) => role.startsWith('ROLE_') ? role : `ROLE_${role}`),
  };
}

/**
 * Merges department-scoped coordinator roles (e.g. TELECOMS -> ROLE_TELECOMS_DOMAIN_OWNER)
 * returned by GET /me so frontend routing and views match the user's assigned department.
 */
export function applyDepartmentRoles(session, departments) {
  if (!session || !Array.isArray(departments) || departments.length === 0) return session;
  const extraRoles = departments
    .map((dept) => DEPARTMENT_ROLE_MAP[String(dept).toUpperCase()])
    .filter(Boolean);
  if (extraRoles.length === 0) return session;
  return {
    ...session,
    departments,
    roles: Array.from(new Set([...(session.roles ?? []), ...extraRoles])),
  };
}

export function saveSession(session) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
}

export function loadSession() {
  try {
    const saved = sessionStorage.getItem(SESSION_KEY);
    if (!saved) return null;
    const session = JSON.parse(saved);
    const payload = decodePayload(session.accessToken);
    const accessValid = Boolean(payload?.exp && payload.exp * 1000 > Date.now());
    if (!accessValid) {
      const refreshDeadline = session.refreshExpiresAt ? Date.parse(session.refreshExpiresAt) : NaN;
      const canRefresh = Boolean(
        session.refreshToken && (Number.isNaN(refreshDeadline) || refreshDeadline > Date.now()),
      );
      if (!canRefresh) {
        clearSession();
        return null;
      }
    }
    return session;
  } catch {
    clearSession();
    return null;
  }
}

export function displayRole(role) {
  return role
    .replace(/^ROLE_/, '')
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
