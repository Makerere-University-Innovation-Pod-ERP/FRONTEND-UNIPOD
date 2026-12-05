import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { equipmentApi } from '@/services/equipment';

const EQUIPMENT_KEY = ['equipment', 'list'];
const equipmentFaultKey = (id) => ['equipment', 'faults', id];

export function useEquipmentList(token) {
  return useQuery({
    queryKey: EQUIPMENT_KEY,
    queryFn: ({ signal }) => equipmentApi.list(token, signal),
    enabled: Boolean(token),
  });
}

export function useReportEquipmentFault(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => equipmentApi.reportFault(body, token),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: EQUIPMENT_KEY });
    },
  });
}

export function useMarkEquipmentWorking(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => equipmentApi.markWorking(id, token),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: EQUIPMENT_KEY });
    },
  });
}

export function useEquipmentFaultHistory(token, equipmentId) {
  return useQuery({
    queryKey: equipmentFaultKey(equipmentId),
    queryFn: ({ signal }) => equipmentApi.faultHistory(equipmentId, token, signal),
    enabled: Boolean(token && equipmentId),
  });
}

export function useUpdateEquipmentRepair(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ faultId, body }) => equipmentApi.updateRepair(faultId, body, token),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: EQUIPMENT_KEY });
      if (variables.equipmentId) {
        queryClient.invalidateQueries({ queryKey: equipmentFaultKey(variables.equipmentId) });
      }
    },
  });
}
