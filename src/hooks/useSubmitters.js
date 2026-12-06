import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { submittersApi } from '@/services/submitters';

export function useSubmitterSearch(token, query, enabled = true) {
  const [debounced, setDebounced] = useState(query);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query), 250);
    return () => clearTimeout(timer);
  }, [query]);
  return useQuery({
    queryKey: ['submitters', 'search', debounced.trim().toLowerCase()],
    queryFn: ({ signal }) => submittersApi.search(debounced, token, signal),
    enabled,
    staleTime: 1000 * 30,
  });
}

export function useBookingParticipants(token, bookingId) {
  return useQuery({
    queryKey: ['bookings', bookingId, 'participants'],
    queryFn: ({ signal }) => submittersApi.bookingParticipants(bookingId, token, signal),
    enabled: Boolean(bookingId),
  });
}

export function useSetBookingParticipants(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ bookingId, submitterIds }) => submittersApi.setBookingParticipants(bookingId, submitterIds, token),
    onSuccess: (_data, { bookingId }) => queryClient.invalidateQueries({ queryKey: ['bookings', bookingId, 'participants'] }),
  });
}

export function useMyTrainingAndMentorship(token) {
  return useQuery({
    queryKey: ['me', 'training-and-mentorship'],
    queryFn: ({ signal }) => submittersApi.mine(token, signal),
    staleTime: 1000 * 30,
  });
}
