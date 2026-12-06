import {
  applyDepartmentRoles,
  clearSession,
  createSession,
  loadSession,
  saveSession,
} from '../lib/auth';

const configuredApiUrl = import.meta.env.VITE_API_BASE_URL?.trim();
export const API_BASE_URL = (
  configuredApiUrl || 'https://backend-unipod.onrender.com/api'
).replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

let activeRefreshPromise = null;

function notifySessionUpdated(nextSession) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('unipod:session-refreshed', { detail: nextSession }));
  }
}

async function refreshSessionToken() {
  if (activeRefreshPromise) return activeRefreshPromise;
  activeRefreshPromise = (async () => {
    const current = loadSession();
    if (!current?.refreshToken) return null;
    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: current.refreshToken }),
        credentials: 'omit',
      });
      if (!response.ok) {
        clearSession();
        notifySessionUpdated(null);
        return null;
      }
      const payload = await response.json();
      if (!payload?.accessToken) {
        clearSession();
        notifySessionUpdated(null);
        return null;
      }
      const refreshed = applyDepartmentRoles(createSession(payload), current.departments);
      saveSession(refreshed);
      notifySessionUpdated(refreshed);
      return refreshed.accessToken;
    } catch {
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();
  return activeRefreshPromise;
}

export async function request(
  path,
  { token, signal, body, headers: extraHeaders, method = body === undefined ? 'GET' : 'POST', skipRefresh = false } = {},
) {
  const isFormData = body instanceof FormData;
  const headers = new Headers(extraHeaders ?? {});
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  if (body !== undefined && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const timeoutController = new AbortController();
  const timeout = setTimeout(() => timeoutController.abort(), 30_000);
  const abortRequest = () => timeoutController.abort();
  if (signal?.aborted) abortRequest();
  else signal?.addEventListener('abort', abortRequest, { once: true });

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
      signal: timeoutController.signal,
      credentials: 'omit',
    });
  } catch (reason) {
    if (signal?.aborted) throw reason;
    if (timeoutController.signal.aborted) {
      throw new ApiError('The backend did not respond in time. Please try again.', 0);
    }
    throw new ApiError(
      'Could not reach the backend. Check the service status and its allowed CORS origins.',
      0,
    );
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abortRequest);
  }

  if (
    response.status === 401 &&
    !skipRefresh &&
    token &&
    path !== '/auth/login' &&
    path !== '/auth/refresh'
  ) {
    const freshToken = await refreshSessionToken();
    if (freshToken) {
      return request(path, {
        token: freshToken,
        signal,
        body,
        headers: extraHeaders,
        method,
        skipRefresh: true,
      });
    }
  }

  if (response.status === 204) return undefined;
  const contentType = response.headers.get('content-type') ?? '';
  const payload = contentType.includes('json')
    ? await response.json().catch(() => null)
    : await response.text().catch(() => '');

  if (!response.ok) {
    const bodyMessage =
      typeof payload === 'object' && payload !== null
        ? ('detail' in payload && typeof payload.detail === 'string'
            ? payload.detail
            : 'message' in payload && typeof payload.message === 'string'
              ? payload.message
              : 'title' in payload && typeof payload.title === 'string'
                ? payload.title
                : null)
        : null;
    const message =
      bodyMessage ||
      (response.status === 401
        ? 'Your session has expired. Sign in again.'
        : response.status === 403
          ? 'Your account does not have permission to perform this action.'
          : `The API request failed (${response.status}).`);
    throw new ApiError(message, response.status);
  }

  return payload;
}

/** Fetches a binary file (e.g. a document download) as a Blob, with the same auth/error handling as request(). */
export async function requestFile(path, token, signal, skipRefresh = false) {
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { headers, signal, credentials: 'omit' });
  } catch (reason) {
    if (signal?.aborted) throw reason;
    throw new ApiError('Could not reach the backend to download this file.', 0);
  }

  if (response.status === 401 && !skipRefresh && token) {
    const freshToken = await refreshSessionToken();
    if (freshToken) {
      return requestFile(path, freshToken, signal, true);
    }
  }

  if (!response.ok) {
    throw new ApiError(
      response.status === 401
        ? 'Your session has expired. Sign in again.'
        : response.status === 403
          ? 'Your account does not have permission to download this file.'
          : `The file download failed (${response.status}).`,
      response.status,
    );
  }

  return response.blob();
}
