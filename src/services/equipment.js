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

export const LOAN_STATUSES = ['PENDING_APPROVAL', 'DECLINED', 'ACTIVE', 'RETURNED', 'OVERDUE'];

export const equipmentLoanSchema = z.object({
  id: z.string(),
  equipmentId: z.string(),
  equipmentName: z.string(),
  quantity: z.number().default(1),
  borrowerName: z.string(),
  borrowerType: z.string().nullish(),
  borrowerContact: z.string().nullish(),
  dateOut: z.string(),
  dateBack: z.string(),
  outgoingCondition: z.string().nullish(),
  incomingCondition: z.string().nullish(),
  status: z.enum(LOAN_STATUSES),
  managerApproval: z.unknown().nullish(),
  createdAt: z.string().nullish(),
});

export const equipmentApi = {
  /** Multimedia equipment loans, newest first. OVERDUE is worked out by the server on every read. */
  async loans(token, signal) {
    const data = await request('/operations/equipment/loans', { token, signal });
    return z.object({ items: z.array(equipmentLoanSchema) }).parse(data).items;
  },

  async requestLoan(body, token, signal) {
    return equipmentLoanSchema.parse(await request('/operations/equipment/loans', { method: 'POST', body, token, signal }));
  },

  /** Approving puts the loan straight on loan (ACTIVE) and takes the units out of stock. */
  async approveLoan(id, note, token, signal) {
    return equipmentLoanSchema.parse(await request(`/operations/equipment/loans/${encodeURIComponent(id)}/approve`, {
      method: 'POST', body: note ? { note } : {}, token, signal,
    }));
  },

  async declineLoan(id, reason, token, signal) {
    return equipmentLoanSchema.parse(await request(`/operations/equipment/loans/${encodeURIComponent(id)}/decline`, {
      method: 'POST', body: reason ? { reason } : {}, token, signal,
    }));
  },

  async returnLoan(id, condition, token, signal) {
    return equipmentLoanSchema.parse(await request(`/operations/equipment/loans/${encodeURIComponent(id)}/return`, {
      method: 'POST', body: { condition }, token, signal,
    }));
  },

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
