import { z } from 'zod';
import { request } from './api-client';

export const mediaStatusSchema = z.enum([
  'REQUESTED',
  'SCHEDULED',
  'IN_PRODUCTION',
  'DELIVERED',
]);

// Same 5 values as Textile's and Telecoms' payment status (src/lib/textile.js,
// src/lib/telecoms.js) — kept local rather than imported since each domain's
// schema module is self-contained; src/lib/media.js re-exports a matching enum.
const mediaPaymentStatusSchema = z.enum(['NOT_REQUESTED', 'AWAITING_PROOF', 'PROOF_SUBMITTED', 'CONFIRMED', 'REJECTED', 'FREE']);

const mediaQuoteOptionSchema = z.object({
  id: z.string().uuid(),
  service: z.string(),
  unit: z.string(),
  priceUgx: z.number().int().nonnegative(),
  status: z.string(),
});

export const mediaRequestSchema = z.object({
  id: z.string(),
  title: z.string(),
  studio: z.string().nullable().optional(),
  assignee: z.string(),
  status: mediaStatusSchema,
  quotedPriceUgx: z.number().int().nonnegative().nullable().optional(),
  paymentExempt: z.boolean().optional(),
  date: z.string().optional(),
  description: z.string().optional(),
  payment: z.object({ status: mediaPaymentStatusSchema }).nullable().optional(),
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
  id: z.string(),
  departmentId: z.string().optional(),
  service: z.string(),
  unit: z.string(),
  priceUgx: z.number(),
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
  async getQuoteOptions(token, signal) {
    return z.array(mediaQuoteOptionSchema).parse(
      await request('/media/requests/quote-options', { token, signal }),
    );
  },

  async quoteRequest(id, priceListItemId, token, signal) {
    return request(`/media/requests/${encodeURIComponent(id)}/quote`, {
      method: 'POST',
      body: { priceListItemId },
      token,
      signal,
    });
  },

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

