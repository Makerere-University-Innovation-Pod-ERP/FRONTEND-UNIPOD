import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mediaApi } from '@/services/media';

const MEDIA_OVERVIEW_KEY = ['media', 'overview'];

export function useMediaOverview(token) {
  return useQuery({
    queryKey: MEDIA_OVERVIEW_KEY,
    queryFn: ({ signal }) => mediaApi.getOverview(token, signal),
  });
}

export function useMediaRequests(token) {
  return useQuery({
    queryKey: ['media', 'requests'],
    queryFn: ({ signal }) => mediaApi.getRequests(token, signal),
  });
}

export function useMediaQuoteOptions(token, enabled = Boolean(token)) {
  return useQuery({
    queryKey: ['media', 'quote-options'],
    queryFn: ({ signal }) => mediaApi.getQuoteOptions(token, signal),
    enabled: Boolean(token && enabled),
  });
}

export function useQuoteMediaRequest(token) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, priceListItemId }) => mediaApi.quoteRequest(id, priceListItemId, token),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: MEDIA_OVERVIEW_KEY });
      queryClient.invalidateQueries({ queryKey: ['media', 'requests'] });
    },
  });
}

export function useCancelMediaRequest(token) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id) => mediaApi.cancelRequest(id, token),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: MEDIA_OVERVIEW_KEY });
      queryClient.invalidateQueries({ queryKey: ['media', 'requests'] });
    },
  });
}

export function useUpdateMediaStatus(token) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, status }) => mediaApi.updateRequestStatus(id, status, token),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: MEDIA_OVERVIEW_KEY });
      queryClient.invalidateQueries({ queryKey: ['media', 'requests'] });
    },
  });
}

export function useDeliverMediaRequest(token) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }) => mediaApi.deliverRequest(id, payload, token),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: MEDIA_OVERVIEW_KEY });
      queryClient.invalidateQueries({ queryKey: ['media', 'requests'] });
    },
  });
}

export function useCompleteMediaRequest(token) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id) => mediaApi.completeRequest(id, token),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: MEDIA_OVERVIEW_KEY });
      queryClient.invalidateQueries({ queryKey: ['media', 'requests'] });
    },
  });
}


export function useMediaStudios(token, enabled) {
  return useQuery({
    queryKey: ['media', 'studios'],
    queryFn: ({ signal }) => mediaApi.getStudios(token, signal),
    enabled: Boolean(token && enabled),
  });
}

export function useUpdateMediaDetails(token) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, details }) => mediaApi.updateRequestDetails(id, details, token),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: MEDIA_OVERVIEW_KEY });
      queryClient.invalidateQueries({ queryKey: ['media', 'requests'] });
    },
  });
}
