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

// Same limits as submission document uploads, which the backend's contract
// upload reuses (docs/multimedia/larry-frontend-plan.md, B-BE1).
export const MAX_CONTRACT_DOCUMENT_SIZE = 15 * 1024 * 1024;
export const CONTRACT_DOCUMENT_ACCEPT = '.pdf,.doc,.docx,.png,.jpg,.jpeg,.webp';
const CONTRACT_DOCUMENT_EXTENSIONS = /\.(pdf|docx?|png|jpe?g|webp)$/i;

export function contractDocumentProblem(file) {
  if (!file) return 'Choose the signed contract file.';
  if (!CONTRACT_DOCUMENT_EXTENSIONS.test(file.name)) return 'Upload a PDF, Word document or image of the signed contract.';
  if (file.size > MAX_CONTRACT_DOCUMENT_SIZE) return 'The file is larger than 15 MB. Upload a smaller copy.';
  if (file.size === 0) return 'The file is empty.';
  return null;
}

const contractDocumentSchema = z.object({
  id: z.string(),
  name: z.string(),
  contentType: z.string().nullish(),
  size: z.number().nullish(),
  uploadedAt: z.string().nullish(),
  uploadedBy: z.string().nullish(),
  downloadUrl: z.string().nullish(),
});

export const MILESTONE_INVOICE_STATUSES = ['WAITING_FOR_PROOF', 'WAITING_FOR_CHECK', 'PAID', 'RECEIPTED'];

const milestoneInvoiceSchema = z.object({
  milestoneIndex: z.number().int().nonnegative(),
  invoiceId: z.string(),
  invoiceNumber: z.string().nullish(),
  amount: z.number().nullish(),
  status: z.string().nullish(),
});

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
  signedContractDocument: contractDocumentSchema.nullish(),
  signedAt: z.string().nullish(),
  signedBy: z.string().nullish(),
  milestoneInvoices: z.array(milestoneInvoiceSchema).nullish(),
  milestonesOverPrice: z.boolean().nullish(),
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

  /** Moving to SIGNED needs a document already attached via uploadSignedDocument; the server enforces it. */
  async transition(id, status, token, signal) {
    return eventContractSchema.parse(
      await request(`/media/contracts/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: { status },
        token,
        signal,
      }),
    );
  },

  /** Uploads the signed contract and attaches it in one step (B-BE1). Returns the updated contract. */
  async uploadSignedDocument(id, file, token, signal) {
    const body = new FormData();
    body.append('file', file);
    body.append('name', file.name);
    return eventContractSchema.parse(
      await request(`/media/contracts/${encodeURIComponent(id)}/document`, {
        method: 'POST',
        body,
        token,
        signal,
      }),
    );
  },

  async downloadSignedDocument(id, token, signal) {
    return requestFile(`/media/contracts/${encodeURIComponent(id)}/document/file`, token, signal);
  },
};
