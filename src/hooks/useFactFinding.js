import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { factFindingApi } from '@/services/fact-finding';

export const factFindingKeys = {
  queue: (token) => ['fact-finding', 'queue', token],
  case: (token, id) => ['fact-finding', 'case', token, id],
};

export function useFactFindingQueue(token) {
  return useQuery({
    queryKey: factFindingKeys.queue(token),
    queryFn: ({ signal }) => factFindingApi.queue(token, signal),
    enabled: Boolean(token),
  });
}

export function useFactFindingCase(token, id) {
  return useQuery({
    queryKey: factFindingKeys.case(token, id),
    queryFn: ({ signal }) => factFindingApi.caseFile(token, id, signal),
    enabled: Boolean(token && id),
  });
}

function onCaseActionSettled(queryClient, token, id) {
  return (updated) => {
    queryClient.setQueryData(factFindingKeys.case(token, id), updated);
    void queryClient.invalidateQueries({ queryKey: factFindingKeys.queue(token) });
  };
}

export function useStartFactFinding(token, id) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (caseFile) => factFindingApi.startFactFinding(token, id, caseFile),
    onSuccess: onCaseActionSettled(queryClient, token, id),
  });
}

export function useCompleteFactFinding(token, id) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => factFindingApi.completeFactFinding(token, id, body),
    onSuccess: onCaseActionSettled(queryClient, token, id),
  });
}

export function useRequestImprovement(token, id) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => factFindingApi.requestImprovement(token, id, body),
    onSuccess: onCaseActionSettled(queryClient, token, id),
  });
}
