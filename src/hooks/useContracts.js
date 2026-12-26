import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { invoicesApi } from '@/services/invoices';
import { contractsApi } from '@/services/contracts';

const CONTRACTS_KEY = ['contracts', 'list'];

export function useContracts(token) {
  return useQuery({
    queryKey: CONTRACTS_KEY,
    queryFn: ({ signal }) => contractsApi.list(token, signal),
    enabled: Boolean(token),
  });
}

export function useCreateContract(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (contract) => contractsApi.create(contract, token),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CONTRACTS_KEY }),
  });
}

export function useContract(token, id) {
  return useQuery({
    queryKey: ['contracts', 'detail', id],
    queryFn: ({ signal }) => contractsApi.get(id, token, signal),
    enabled: Boolean(token && id),
  });
}

export function useUpdateContract(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, contract }) => contractsApi.update(id, contract, token),
    onSuccess: (updated) => {
      queryClient.setQueryData(CONTRACTS_KEY, (old) =>
        (old ?? []).map((item) => (item.id === updated.id ? updated : item)));
    },
  });
}

export function useDeleteContract(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => contractsApi.remove(id, token),
    onSuccess: (_result, id) => {
      queryClient.setQueryData(CONTRACTS_KEY, (old) => (old ?? []).filter((item) => item.id !== id));
      queryClient.removeQueries({ queryKey: ['contracts', 'detail', id] });
    },
  });
}

export function useUploadContractDocument(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, file, name }) => contractsApi.uploadSignedDocument(id, { file, name }, token),
    onSuccess: (_document, { id }) => {
      queryClient.invalidateQueries({ queryKey: CONTRACTS_KEY });
      queryClient.invalidateQueries({ queryKey: ['contracts', 'detail', id] });
    },
  });
}

export function useContractInvoices(token, ids) {
  return useQueries({
    queries: (ids ?? []).map((id) => ({
      queryKey: ['contracts', 'invoice', id],
      queryFn: ({ signal }) => invoicesApi.getInvoice(id, token, signal),
      enabled: Boolean(token && id),
      staleTime: 30_000,
    })),
  });
}

export function useTransitionContract(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, signedContractDocId }) => contractsApi.transition(id, status, signedContractDocId, token),
    onSuccess: (updated) => {
      queryClient.setQueryData(CONTRACTS_KEY, (old) =>
        (old ?? []).map((item) => (item.id === updated.id ? updated : item)));
    },
  });
}
