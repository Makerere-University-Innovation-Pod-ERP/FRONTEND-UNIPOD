import { z } from 'zod';
import { request } from './api-client';

export const equipmentStateSchema = z.enum([
  'AVAILABLE', 'IN_USE', 'LOANED', 'UNDER_MAINTENANCE', 'FAULTY',
]);

export const faultRepairStatusSchema = z.enum(['OPEN', 'IN_REPAIR', 'RESOLVED']);

export const equipmentItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  assetTag: z.string(),
  totalQuantity: z.number(),
  availableQuantity: z.number(),
  state: equipmentStateSchema,
  location: z.string(),
  note: z.string(),
  updatedAt: z.string(),
});

export const equipmentFaultSchema = z.object({
  id: z.string(),
  equipmentId: z.string(),
  description: z.string(),
  reportedBy: z.string(),
  reportedAt: z.string(),
  repairStatus: faultRepairStatusSchema,
  assignedTo: z.string().nullable(),
  repairDueAt: z.string().nullable(),
  repairCostUgx: z.number().nullable(),
  resolvedAt: z.string().nullable(),
  resolutionNote: z.string().nullable(),
  slaBreached: z.boolean(),
});

export const equipmentApi = {
  async list(token, signal) {
    const data = await request('/operations/equipment', { token, signal });
    return z.array(equipmentItemSchema).parse(data);
  },

  async get(id, token, signal) {
    const data = await request(`/operations/equipment/${encodeURIComponent(id)}`, { token, signal });
    return equipmentItemSchema.parse(data);
  },

  async create(body, token, signal) {
    const data = await request('/operations/equipment', {
      method: 'POST',
      body,
      token,
      signal,
    });
    return equipmentItemSchema.parse(data);
  },

  async update(id, body, token, signal) {
    const data = await request(`/operations/equipment/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body,
      token,
      signal,
    });
    return equipmentItemSchema.parse(data);
  },

  async remove(id, token, signal) {
    await request(`/operations/equipment/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
      signal,
    });
  },

  async reportFault(body, token, signal) {
    const data = await request('/operations/equipment/report-fault', {
      method: 'POST',
      body,
      token,
      signal,
    });
    return equipmentItemSchema.parse(data);
  },

  async markWorking(id, token, signal) {
    const data = await request(`/operations/equipment/${encodeURIComponent(id)}/mark-working`, {
      method: 'POST',
      body: {},
      token,
      signal,
    });
    return equipmentItemSchema.parse(data);
  },

  async faultHistory(id, token, signal) {
    const data = await request(`/operations/equipment/${encodeURIComponent(id)}/faults`, { token, signal });
    return z.array(equipmentFaultSchema).parse(data);
  },

  async updateRepair(faultId, body, token, signal) {
    const data = await request(`/operations/equipment/faults/${encodeURIComponent(faultId)}`, {
      method: 'PATCH',
      body,
      token,
      signal,
    });
    return equipmentFaultSchema.parse(data);
  },
};
