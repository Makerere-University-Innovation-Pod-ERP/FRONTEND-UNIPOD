import { z } from 'zod';
import { request } from './api-client';

export const submitterSummarySchema = z.object({
  id: z.string(),
  email: z.string(),
  fullName: z.string().nullish(),
  accountKind: z.enum(['STUDENT', 'PUBLIC', 'ORGANISATION']).nullish(),
  studentNumber: z.string().nullish(),
  organisationName: z.string().nullish(),
});

export const bookingParticipantSchema = z.object({
  id: z.string(),
  email: z.string(),
  fullName: z.string().nullish(),
});

export const myTrainingAndMentorshipSchema = z.object({
  followUps: z.array(z.object({
    id: z.string(),
    title: z.string(),
    mentor: z.string(),
    scheduledDate: z.string(),
    focus: z.string(),
    status: z.string(),
    priority: z.string().nullish(),
    programName: z.string().nullish(),
    cohort: z.string().nullish(),
    outcome: z.string().nullish(),
    nextSteps: z.string().nullish(),
    progressPercent: z.number().default(0),
    updatedAt: z.string().nullish(),
  })).default([]),
  trainingSessions: z.array(z.object({
    participantId: z.string(),
    sessionId: z.string(),
    title: z.string(),
    facilitator: z.string().nullish(),
    startsAt: z.string(),
    endsAt: z.string().nullish(),
    venue: z.string().nullish(),
    status: z.string(),
    attendance: z.string().nullish(),
    passed: z.boolean().default(false),
    fee: z.number().default(0),
  })).default([]),
  bookings: z.array(z.object({
    id: z.string(),
    reference: z.string(),
    facilityName: z.string(),
    purpose: z.string().nullish(),
    startsAt: z.string(),
    endsAt: z.string(),
    status: z.string(),
  })).default([]),
});

/** Display name for a submitter: full name, else organisation, else email. */
export function submitterLabel(submitter) {
  return submitter?.fullName?.trim() || submitter?.organisationName?.trim() || submitter?.email || '';
}

export const submittersApi = {
  async search(query, token, signal) {
    const params = new URLSearchParams({ limit: '8' });
    if (query?.trim()) params.set('q', query.trim());
    return z.array(submitterSummarySchema).parse(
      await request(`/operations/submitters?${params}`, { token, signal }),
    );
  },

  async bookingParticipants(bookingId, token, signal) {
    return z.array(bookingParticipantSchema).parse(
      await request(`/bookings/${encodeURIComponent(bookingId)}/participants`, { token, signal }),
    );
  },

  async setBookingParticipants(bookingId, submitterIds, token, signal) {
    return z.array(bookingParticipantSchema).parse(
      await request(`/bookings/${encodeURIComponent(bookingId)}/participants`, {
        method: 'PUT',
        body: { submitterIds },
        token,
        signal,
      }),
    );
  },

  async mine(token, signal) {
    return myTrainingAndMentorshipSchema.parse(
      await request('/me/training-and-mentorship', { token, signal }),
    );
  },
};
