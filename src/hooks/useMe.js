import { useQuery } from '@tanstack/react-query';
import { getAccountIdentity } from '@/lib/auth';
import { backendApi } from '@/services/backend-api';

const EMAIL_PATTERN = /@/;

/**
 * GET /me — the signed-in account, including its `profile.fullName`. Staff
 * accounts created by an administrator can have a null profile, so callers
 * must keep a sensible fallback for when no name is returned.
 */
export function useMe(token) {
  return useQuery({
    queryKey: ['me', getAccountIdentity(token)],
    queryFn: ({ signal }) => backendApi.me(token, signal),
    enabled: Boolean(token),
    retry: false,
    staleTime: 1000 * 60 * 5,
  });
}

/** The account's human-readable name, never an email address. */
export function accountFullName(me) {
  const candidates = [
    me?.profile?.fullName,
    me?.profile?.displayFirstName,
    me?.fullName,
    me?.name,
  ];
  for (const candidate of candidates) {
    const name = typeof candidate === 'string' ? candidate.trim() : '';
    if (name && !EMAIL_PATTERN.test(name)) return name;
  }
  return '';
}
