import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rulesApi } from '@/services/rules';
import { ApiError } from '@/services/api-client';

const RULES_KEY = ['rules', 'list'];
const shouldRetryRulesQuery = (failureCount, error) =>
  !(error instanceof ApiError && [401, 403].includes(error.status)) && failureCount < 2;

export function useRules(token) {
  return useQuery({
    queryKey: RULES_KEY,
    queryFn: () => rulesApi.list(token),
    enabled: Boolean(token),
    retry: shouldRetryRulesQuery,
  });
}

export function useCreateRule(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => rulesApi.create(token, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: RULES_KEY });
    },
  });
}

export function useUpdateRule(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }) => rulesApi.update(token, id, body),
    onSuccess: (updated) => {
      queryClient.setQueryData(RULES_KEY, (old) => (old ?? []).map((item) => (item.id === updated.id ? updated : item)));
    },
  });
}

export function useRetireRule(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => rulesApi.retire(token, id),
    onSuccess: (updated) => {
      queryClient.setQueryData(RULES_KEY, (old) => (old ?? []).map((item) => (item.id === updated.id ? updated : item)));
    },
  });
}
