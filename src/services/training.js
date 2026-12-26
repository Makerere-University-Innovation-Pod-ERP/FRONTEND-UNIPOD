import { z } from 'zod';
import { request } from './api-client';

export const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'EXCUSED', 'UNMARKED'];
export const REGISTRATION_STATUSES = ['PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED'];
export const TRAINING_STATUSES = ['DRAFT', 'UPCOMING', 'IN_PROGRESS', 'COMPLETED'];
export const FOLLOW_UP_STATUSES = ['PENDING_FOLLOW_UP', 'ACTION_REQUIRED', 'SCHEDULED', 'COMPLETED'];
export const FOLLOW_UP_PRIORITIES = ['NORMAL', 'HIGH', 'URGENT'];
export const TRAINING_TRACKS = [
  'PHOTOGRAPHY',
  'VIDEOGRAPHY',
  'CAMERA_OPERATIONS',
  'PODCAST_PRODUCTION',
  'CONTENT_CREATION',
  'MARKETING_BRANDING',
  'MUSIC_PRODUCTION',
  'SOUND_MIXING',
  'BUSINESS_MENTORSHIP',
  'OTHER',
];

export const participantSchema = z.object({
  id: z.string(),
  name: z.string(),
  regNumber: z.string(),
  department: z.string(),
  contactEmail: z.string().nullish(),
  userId: z.string().nullish(),
  submitterId: z.string().nullish(),
  participantType: z.enum(['STUDENT', 'PUBLIC', 'ORGANISATION']).default('PUBLIC'),
  fee: z.number().int().nonnegative().default(0),
  status: z.enum(REGISTRATION_STATUSES),
  attendance: z.enum(ATTENDANCE_STATUSES).nullish().transform((value) => value ?? 'UNMARKED'),
  passed: z.boolean(),
  passedAt: z.string().nullish(),
  registeredAt: z.string(),
});

export const trainingSessionSchema = z.object({
  id: z.string(),
  title: z.string(),
  facilitator: z.string(),
  date: z.string(),
  endsAt: z.string().nullish(),
  enrolledCount: z.number(),
  capacity: z.number(),
  venue: z.string(),
  status: z.enum(TRAINING_STATUSES),
  description: z.string().nullish(),
  participants: z.array(participantSchema).default([]),
  departmentId: z.string().nullish(),
  fee: z.number().default(0),
  studentFee: z.number().int().nonnegative().default(0),
  publicFee: z.number().int().nonnegative().default(0),
  track: z.enum(TRAINING_TRACKS).default('OTHER'),
  modules: z.string().default(''),
  certificateTitle: z.string().nullish(),
  safetyCourse: z.boolean().default(false),
  published: z.boolean().default(true),
  facilityId: z.string().nullish(),
});

export const mentorshipFollowUpSchema = z.object({
  id: z.string(),
  title: z.string(),
  mentee: z.string(),
  mentor: z.string(),
  scheduledDate: z.string(),
  focus: z.string(),
  status: z.enum(FOLLOW_UP_STATUSES),
  notes: z.string().nullish().transform((value) => value ?? ''),
  priority: z.enum(FOLLOW_UP_PRIORITIES).nullish().transform((value) => value ?? 'NORMAL'),
  version: z.number(),
  programName: z.string().default(''),
  cohort: z.string().default(''),
  outcome: z.string().default(''),
  nextSteps: z.string().default(''),
  progressPercent: z.number().int().min(0).max(100).default(0),
  createdAt: z.string().nullish(),
  menteeUserId: z.string().nullish(),
});

export const trainingOverviewSchema = z.object({
  upcomingSessions: z.number(),
  seatsFilled: z.number(),
  totalSeats: z.number(),
  mentorshipFollowUps: z.number(),
  sessions: z.array(trainingSessionSchema),
  followUps: z.array(mentorshipFollowUpSchema),
});

export const departmentOptionSchema = z.object({ id: z.string(), name: z.string() });
export const instructorAvailabilitySchema = z.object({
  id: z.string(),
  facilitator: z.string(),
  dayOfWeek: z.enum(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']),
  startsAt: z.string(),
  endsAt: z.string(),
  effectiveFrom: z.string(),
  effectiveTo: z.string().nullable(),
});

const base = '/operations/training';

export const trainingApi = {
  async getOverview(token, signal) {
    return trainingOverviewSchema.parse(await request(`${base}/overview`, { token, signal }));
  },

  async getSession(id, token, signal) {
    return trainingSessionSchema.parse(
      await request(`${base}/sessions/${encodeURIComponent(id)}`, { token, signal }),
    );
  },

  /**
   * @param {{title: string, facilitator: string, date: string, endsAt?: string, capacity: number,
   *   venue: string, description?: string, departmentId: string, fee?: number,
   *   safetyCourse?: boolean, publish?: boolean, studentFee?: number, publicFee?: number,
   *   track?: string, modules?: string, certificateTitle?: string, facilityId?: string}} body
   */
  async createSession(body, token, signal) {
    return trainingSessionSchema.parse(
      await request(`${base}/sessions`, { method: 'POST', body, token, signal }),
    );
  },

  async updateSession(id, body, token, signal) {
    return trainingSessionSchema.parse(
      await request(`${base}/sessions/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body,
        token,
        signal,
      }),
    );
  },

  async deleteSession(id, token, signal) {
    await request(`${base}/sessions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
      signal,
    });
  },

  async registerParticipant(sessionId, participant, token, signal) {
    return trainingSessionSchema.parse(
      await request(`${base}/sessions/${encodeURIComponent(sessionId)}/participants`, {
        method: 'POST',
        body: participant,
        token,
        signal,
      }),
    );
  },

  async removeParticipant(sessionId, participantId, token, signal) {
    await request(
      `${base}/sessions/${encodeURIComponent(sessionId)}/participants/${encodeURIComponent(participantId)}`,
      { method: 'DELETE', token, signal },
    );
  },

  async markAttendance(sessionId, participantId, attendance, token, signal) {
    return trainingSessionSchema.parse(
      await request(`${base}/sessions/${encodeURIComponent(sessionId)}/attendance`, {
        method: 'PATCH',
        body: { participantId, attendance },
        token,
        signal,
      }),
    );
  },

  async confirmPayment(sessionId, participantId, token, signal) {
    return trainingSessionSchema.parse(
      await request(
        `${base}/sessions/${encodeURIComponent(sessionId)}/participants/${encodeURIComponent(participantId)}/confirm-payment`,
        { method: 'POST', token, signal },
      ),
    );
  },

  async markPassed(sessionId, participantId, token, signal) {
    return trainingSessionSchema.parse(
      await request(
        `${base}/sessions/${encodeURIComponent(sessionId)}/participants/${encodeURIComponent(participantId)}/pass`,
        { method: 'POST', token, signal },
      ),
    );
  },

  /**
   * @param {{title: string, mentee: string, mentor: string, scheduledDate: string, focus: string,
   *   priority?: string, notes?: string, menteeUserId?: string}} body
   */
  async createFollowUp(body, token, signal) {
    return mentorshipFollowUpSchema.parse(
      await request(`${base}/mentorship`, { method: 'POST', body, token, signal }),
    );
  },

  async updateFollowUp(id, { status, notes, version }, token, signal) {
    return mentorshipFollowUpSchema.parse(
      await request(`${base}/mentorship/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: { status, notes, version },
        token,
        signal,
      }),
    );
  },

  async departments(token, signal) {
    return z.array(departmentOptionSchema).parse(await request('/departments', { token, signal }));
  },

  async instructorAvailability(token, signal) {
    return z.array(instructorAvailabilitySchema).parse(
      await request(`${base}/instructor-availability`, { token, signal }),
    );
  },

  async createInstructorAvailability(body, token, signal) {
    return instructorAvailabilitySchema.parse(
      await request(`${base}/instructor-availability`, { method: 'POST', body, token, signal }),
    );
  },

  async updateInstructorAvailability(id, body, token, signal) {
    return instructorAvailabilitySchema.parse(
      await request(`${base}/instructor-availability/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body,
        token,
        signal,
      }),
    );
  },

  async deleteInstructorAvailability(id, token, signal) {
    await request(`${base}/instructor-availability/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
      signal,
    });
  },

  /** Opt-in: phrases the assistant could not understand, so its language rules can improve. */
  async reportNaviFeedback(entries, token, signal) {
    await request(`${base}/navi-feedback`, { method: 'POST', body: { entries }, token, signal });
  },

  async deleteFollowUp(id, token, signal) {
    await request(`${base}/mentorship/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
      signal,
    });
  },
};
