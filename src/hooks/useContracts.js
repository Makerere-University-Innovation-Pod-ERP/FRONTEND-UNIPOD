import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { contractsApi } from '@/services/contracts';
import { invoicesApi } from '@/services/invoices';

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

export function useTransitionContract(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }) => contractsApi.transition(id, status, token),
    onSuccess: (updated) => {
      queryClient.setQueryData(CONTRACTS_KEY, (old) =>
        (old ?? []).map((item) => (item.id === updated.id ? updated : item)));
    },
  });
}

export function useUploadContractDocument(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, file }) => contractsApi.uploadSignedDocument(id, file, token),
    onSuccess: (updated) => {
      queryClient.setQueryData(CONTRACTS_KEY, (old) =>
        (old ?? []).map((item) => (item.id === updated.id ? updated : item)));
      queryClient.setQueryData(['contracts', 'detail', updated.id], updated);
    },
  });
}

/**
 * Reads each invoice raised for a contract from Finance. Used only while the backend does not
 * return milestoneInvoices on the contract, and only for roles allowed to read invoices.
 */
export function useContractInvoices(token, invoiceIds, enabled) {
  return useQueries({
    queries: (enabled ? invoiceIds : []).map((id) => ({
      queryKey: ['invoices', 'detail', id],
      queryFn: ({ signal }) => invoicesApi.getInvoice(id, token, signal),
      enabled: Boolean(token),
      staleTime: 30_000,
      retry: false,
    })),
  });
}
