import { afterEach, describe, expect, it } from 'vitest';
import {
  applyDepartmentRoles,
  canCreateSubmission,
  clearSession,
  createSession,
  getAccountIdentity,
  isSameAccount,
  loadSession,
  saveSession,
} from './auth';
import { makeMockToken } from '@/mocks/jwt';

afterEach(() => {
  clearSession();
});

describe('canCreateSubmission', () => {
  it('allows submitters and intake staff to create briefs', () => {
    expect(canCreateSubmission(['ROLE_SUBMITTER'])).toBe(true);
    expect(canCreateSubmission(['ROLE_RECEPTIONIST'])).toBe(true);
  });

  describe('createSession', () => {
    it('keeps the full email address for the sidebar profile', () => {
      const email = 'alvin69david@gmail.com';
      const session = createSession({
        accessToken: makeMockToken(['ROLE_SUBMITTER'], 'alvin69david', email),
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });

      expect(session.subject).toBe('alvin69david');
      expect(session.email).toBe(email);
    });

    it('uses the login email when the token has no email claim', () => {
      const email = 'alvin69david@gmail.com';
      const session = createSession({
        accessToken: makeMockToken(['ROLE_SUBMITTER'], 'alvin69david'),
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      }, email);

      expect(session.email).toBe(email);
    });

    it('preserves refresh credentials for a persistent session', () => {
      const session = createSession({
        accessToken: makeMockToken(['ROLE_SUBMITTER'], 'submitter'),
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        refreshToken: 'refresh-token',
        refreshExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      });

      expect(session.refreshToken).toBe('refresh-token');
      expect(session.refreshExpiresAt).toBeDefined();
    });
  });

  it('restores a tab-scoped session after its access token expires', () => {
    const tokenParts = makeMockToken(['ROLE_SUBMITTER'], 'submitter').split('.');
    const expiredPayload = JSON.parse(atob(tokenParts[1].replace(/-/g, '+').replace(/_/g, '/')));
    expiredPayload.exp = Math.floor(Date.now() / 1000) - 60;
    tokenParts[1] = btoa(JSON.stringify(expiredPayload)).replace(/\+/g, '-').replace(/\//g, '_');
    const session = createSession({
      accessToken: tokenParts.join('.'),
      refreshToken: 'refresh-token',
      refreshExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    });

    saveSession(session);

    expect(loadSession()).toEqual(expect.objectContaining({
      accessToken: session.accessToken,
      refreshToken: 'refresh-token',
    }));
  });

  it('keeps sessions scoped to the current tab', () => {
    const key = 'unipod.access-token';
    const session = createSession({
      accessToken: makeMockToken(['ROLE_SUBMITTER'], 'submitter'),
    });
    localStorage.setItem(key, JSON.stringify(session));

    saveSession(session);

    expect(sessionStorage.getItem(key)).toBe(JSON.stringify(session));
    expect(localStorage.getItem(key)).toBeNull();
    localStorage.setItem(key, JSON.stringify(session));
    clearSession();
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(localStorage.getItem(key)).toBeNull();
  });

  it('uses stable token identity before normalized email', () => {
    const first = makeMockToken([], 'account-1', ' USER@Example.test ');
    const sameAccount = makeMockToken([], 'account-1', 'different@example.test');
    const otherAccount = makeMockToken([], 'account-2', 'user@example.test');
    const emailOnly = makeMockToken([], '', ' USER@Example.test ');

    expect(getAccountIdentity(first)).toBe('sub:account-1');
    expect(isSameAccount(first, sameAccount)).toBe(true);
    expect(isSameAccount(first, otherAccount)).toBe(false);
    expect(getAccountIdentity(emailOnly)).toBe('email:user@example.test');
    expect(isSameAccount(emailOnly, makeMockToken([], '', 'user@example.test'))).toBe(true);
  });

  it('does not grant submission creation to unrelated roles', () => {
    expect(canCreateSubmission(['ROLE_REVIEWER'])).toBe(false);
  });
});

describe('applyDepartmentRoles', () => {
  it('folds a real DEPARTMENT_COORDINATOR\'s resolved department into the matching domain-owner literal', () => {
    const session = { roles: ['ROLE_DEPARTMENT_COORDINATOR'] };

    const resolved = applyDepartmentRoles(session, ['TEXTILE']);

    expect(resolved.roles).toEqual(['ROLE_DEPARTMENT_COORDINATOR', 'ROLE_TEXTILE_DOMAIN_OWNER']);
    expect(resolved.departments).toEqual(['TEXTILE']);
  });

  it('adds one literal per resolved department', () => {
    const session = { roles: ['ROLE_DEPARTMENT_COORDINATOR'] };

    const resolved = applyDepartmentRoles(session, ['CNC', 'TELECOMS']);

    expect(resolved.roles).toEqual(
      expect.arrayContaining(['ROLE_CNC_DOMAIN_OWNER', 'ROLE_TELECOMS_DOMAIN_OWNER']),
    );
  });

  it('leaves non-coordinator sessions untouched', () => {
    const session = { roles: ['ROLE_REVIEWER'] };

    expect(applyDepartmentRoles(session, ['TEXTILE'])).toBe(session);
  });

  it('leaves a coordinator session untouched when no departments resolve (mock accounts never hit this path)', () => {
    const session = { roles: ['ROLE_DEPARTMENT_COORDINATOR'] };

    expect(applyDepartmentRoles(session, [])).toBe(session);
    expect(applyDepartmentRoles(session, undefined)).toBe(session);
  });

  it('never duplicates a domain-owner literal the mock account already carries', () => {
    const session = { roles: ['ROLE_DEPARTMENT_COORDINATOR', 'ROLE_TEXTILE_DOMAIN_OWNER'] };

    const resolved = applyDepartmentRoles(session, ['TEXTILE']);

    expect(resolved).toBe(session);
  });
});
