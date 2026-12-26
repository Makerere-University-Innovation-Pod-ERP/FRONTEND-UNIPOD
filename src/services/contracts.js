import { z } from 'zod';
import { request, requestFile } from './api-client';

export const CONTRACT_STATUSES = ['DRAFT', 'SIGNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];

export const CONTRACT_TRANSITIONS = {
  DRAFT: ['SIGNED', 'CANCELLED'],
  SIGNED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

const milestoneSchema = z.object({
  label: z.string().nullish(),
  date: z.string().nullish(),
  amount: z.number().nullish(),
});

const milestonePaymentDatesSchema = z.preprocess(
  (value) => {
    if (value == null) return [];
    if (Array.isArray(value)) return value;
    if (
      typeof value === 'object' &&
      ['label', 'date', 'amount'].some((key) => Object.prototype.hasOwnProperty.call(value, key))
    ) {
      return [value];
    }
    if (typeof value === 'object') return [JSON.stringify(value)];
    return value;
  },
  z.array(z.union([milestoneSchema, z.string()])),
);

export const contractDocumentSchema = z.object({
  id: z.string(),
  name: z.string(),
  originalFilename: z.string().nullish(),
  contentType: z.string().nullish(),
  fileSize: z.number().nullish(),
  uploadedAt: z.string(),
  uploadedBy: z.string().nullish(),
  downloadUrl: z.string().nullish(),
});

const milestoneCheckSchema = z.object({
  scheduledTotal: z.number().default(0),
  agreedPrice: z.number().default(0),
  overScheduled: z.boolean().default(false),
  overBy: z.number().default(0),
  message: z.string().nullish(),
});

export const SIGNED_DOCUMENT_TYPES = '.pdf,.doc,.docx,.jpg,.jpeg,.png';

export const eventContractSchema = z.object({
  id: z.string(),
  code: z.string(),
  client: z.string(),
  eventName: z.string(),
  eventDate: z.string(),
  venue: z.string().nullish(),
  agreedPrice: z.number(),
  currency: z.string().default('UGX'),
  milestonePaymentDates: milestonePaymentDatesSchema,
  signedContractDocId: z.string().nullish(),
  signedBy: z.string().nullish(),
  signedAt: z.string().nullish(),
  clientEmail: z.string().nullish(),
  milestoneCheck: milestoneCheckSchema.nullish(),
  signedContractDocument: contractDocumentSchema.nullish(),
  assignedStaff: z.array(z.unknown()).nullish().transform((value) => (value ?? []).map(String)),
  status: z.enum(CONTRACT_STATUSES),
  invoiceIds: z.array(z.string()).nullish().transform((value) => value ?? []),
  createdBy: z.string().nullish(),
  createdAt: z.string(),
  updatedAt: z.string().nullish(),
});

export const contractsApi = {
  async list(token, signal) {
    return z.array(eventContractSchema).parse(await request('/media/contracts', { token, signal }));
  },

  /**
   * @param {{client: string, eventName: string, eventDate: string, venue?: string, agreedPrice: number,
   *   milestones?: {label: string, date: string, amount?: number}[], assignedStaff?: string[],
   *   signedContractDocId?: string}} contract
   */
  async create(contract, token, signal) {
    const body = {
      client: contract.client,
      event_name: contract.eventName,
      event_date: contract.eventDate,
      venue: contract.venue || undefined,
      agreed_price: contract.agreedPrice,
      currency: 'UGX',
      milestone_payment_dates: contract.milestones?.length ? contract.milestones : undefined,
      assigned_staff: contract.assignedStaff?.length ? contract.assignedStaff : undefined,
      signed_contract_doc_id: contract.signedContractDocId || undefined,
    };
    return eventContractSchema.parse(await request('/media/contracts', { method: 'POST', body, token, signal }));
  },

  async get(id, token, signal) {
    return eventContractSchema.parse(
      await request(`/media/contracts/${encodeURIComponent(id)}`, { token, signal }),
    );
  },

  async update(id, contract, token, signal) {
    const body = {
      client: contract.client,
      event_name: contract.eventName,
      event_date: contract.eventDate,
      venue: contract.venue || null,
      agreed_price: contract.agreedPrice,
      currency: contract.currency || 'UGX',
      milestone_payment_dates: contract.milestones?.length ? contract.milestones : null,
      assigned_staff: contract.assignedStaff?.length ? contract.assignedStaff : null,
      signed_contract_doc_id: contract.signedContractDocId || null,
    };
    return eventContractSchema.parse(
      await request(`/media/contracts/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body,
        token,
        signal,
      }),
    );
  },

  async remove(id, token, signal) {
    await request(`/media/contracts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
      signal,
    });
  },

  /** Uploads the signed contract and moves the DRAFT contract to SIGNED in one step. */
  async uploadSignedDocument(id, { file, name }, token, signal) {
    const body = new FormData();
    body.append('file', file, file.name);
    if (name?.trim()) body.append('name', name.trim());
    return contractDocumentSchema.parse(
      await request(`/media/contracts/${encodeURIComponent(id)}/document`, { method: 'POST', body, token, signal }),
    );
  },

  /** The signed contract as a Blob, ready to save or open. */
  async downloadSignedDocument(id, token, signal) {
    return requestFile(`/media/contracts/${encodeURIComponent(id)}/document/file`, token, signal);
  },

  async transition(id, status, signedContractDocId, token, signal) {
    return eventContractSchema.parse(
      await request(`/media/contracts/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: { status, ...(signedContractDocId ? { signed_contract_doc_id: signedContractDocId } : {}) },
        token,
        signal,
      }),
    );
  },
};
