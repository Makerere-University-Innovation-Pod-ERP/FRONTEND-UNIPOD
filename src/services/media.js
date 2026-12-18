import { z } from 'zod';
import { request } from './api-client';

// COMPLETED and CANCELLED are real lifecycle states (set elsewhere, not via the
// board's status-change endpoint, which 400s on them) — included so parsing a
// request already in one of those states doesn't throw. The board only ever
// renders the 4 active columns.
export const mediaStatusSchema = z.enum([
  'REQUESTED',
  'SCHEDULED',
  'IN_PRODUCTION',
  'DELIVERED',
  'COMPLETED',
  'CANCELLED',
]);

// schema module is self-contained; src/lib/media.js re-exports a matching enum.
const mediaPaymentStatusSchema = z.enum(['NOT_REQUESTED', 'AWAITING_PROOF', 'PROOF_SUBMITTED', 'CONFIRMED', 'REJECTED', 'FREE']);

export const mediaRequestSchema = z.object({
  id: z.string(),
  title: z.string(),
  studio: z.string().nullable().optional(),
  assignee: z.string(),
  status: mediaStatusSchema,
  quotedPriceUgx: z.number().int().nonnegative().nullable().optional(),
  paymentExempt: z.boolean().optional(),
  date: z.string().optional(),
  slaDueAt: z.string().optional(),
  description: z.string().optional(),
  payment: z.object({ status: mediaPaymentStatusSchema }).nullable().optional(),
  invoiceId: z.string().nullable().optional(),
});

const mediaDeliveryRequestSchema = z.object({
  id: z.string(),
  code: z.string(),
  title: z.string(),
  status: z.string(),
  deliveredAt: z.string().nullable().optional(),
  deliveryPayload: z.object({
    delivery_links: z.array(z.unknown()).optional(),
    file_ids: z.array(z.unknown()).optional(),
    note_to_submitter: z.string().nullable().optional(),
  }).nullable().optional(),
}).passthrough();

export const mediaQuoteOptionSchema = z.object({
  id: z.string().uuid(),
  departmentId: z.string().optional(),
  service: z.string(),
  unit: z.string(),
  priceUgx: z.number().int().nonnegative(),
  status: z.string().optional(),
  active: z.boolean().optional(),
}).passthrough();

export const mediaQuoteResponseSchema = z.object({
  request: z.unknown(),
  invoice: z.unknown().nullable(),
  paymentStatus: z.enum(['AWAITING_PROOF', 'FREE']),
}).passthrough();

export const mediaOverviewSchema = z.object({
  requestedCount: z.number(),
  scheduledCount: z.number(),
  inProductionCount: z.number(),
  deliveredCount: z.number(),
  requests: z.array(mediaRequestSchema),
});

export const mediaApi = {
  async getRequest(id, token, signal) {
    const data = await request(`/media/requests/${encodeURIComponent(id)}`, { token, signal });
    return mediaDeliveryRequestSchema.parse(data);
  },

  async getOverview(token, signal) {
    const data = await request('/operations/media/overview', { token, signal });
    return mediaOverviewSchema.parse(data);
  },

  async getRequests(token, signal) {
    const data = await request('/operations/media/requests', { token, signal });
    return z.array(mediaRequestSchema).parse(data);
  },

  async updateRequestStatus(id, status, token, signal) {
    const data = await request(`/operations/media/requests/${id}/status`, {
      token,
      signal,
      method: 'PATCH',
      body: { status },
    });
    return mediaRequestSchema.parse(data);
  },

  async deliverRequest(id, payload, token, signal) {
    const data = await request(`/operations/media/requests/${encodeURIComponent(id)}/deliver`, {
      token,
      signal,
      method: 'POST',
      body: payload,
    });
    return mediaRequestSchema.parse(data);
  },

  async completeRequest(id, token, signal) {
    const data = await request(`/operations/media/requests/${encodeURIComponent(id)}/complete`, {
      token,
      signal,
      method: 'POST',
    });
    return mediaRequestSchema.parse(data);
  },

  async getStudios(token, signal) {
    const data = await request('/operations/media/requests/studios', { token, signal });
    return z.array(z.object({ id: z.string(), name: z.string() })).parse(data);
  },

  async updateRequestDetails(id, details, token, signal) {
    const data = await request(`/operations/media/requests/${encodeURIComponent(id)}/details`, {
      token,
      signal,
      method: 'PATCH',
      body: details,
    });
    return mediaRequestSchema.parse(data);
  },

  async cancelRequest(id, token, signal) {
    await request(`/operations/media/requests/${encodeURIComponent(id)}`, {
      token,
      signal,
      method: 'DELETE',
    });
  },

  async getQuoteOptions(token, signal) {
    const data = await request('/media/requests/quote-options', { token, signal });
    return z.array(mediaQuoteOptionSchema).parse(data);
  },

  async quoteRequest(id, priceListItemId, token, signal) {
    const data = await request(`/media/requests/${encodeURIComponent(id)}/quote`, {
      token,
      signal,
      method: 'POST',
      body: { priceListItemId },
    });
    return mediaQuoteResponseSchema.parse(data);
  },
};

