import { z } from 'zod';
import { request } from './api-client';

export const stageCountsSchema = z.object({
  total: z.number(),
  drafts: z.number(),
  byStage: z.record(z.string(), z.number()),
});

export const studentVsPublicSchema = z.object({
  student: z.number(),
  general: z.number(),
  serviceRequests: z.number(),
  total: z.number(),
});

export const completionRateSchema = z.object({
  submitted: z.number(),
  completed: z.number(),
  closed: z.number(),
  completionRate: z.number(),
  closedRate: z.number(),
});

export const incomeTrendSchema = z.object({
  weeks: z.number(),
  totalUgx: z.number(),
  series: z.array(z.object({
    weekStart: z.string(),
    incomeUgx: z.number(),
  })),
});

export const departmentWorkloadSchema = z.object({
  departments: z.array(z.object({
    departmentId: z.string(),
    departmentName: z.string(),
    openCases: z.number(),
    openInvoices: z.number(),
  })),
});

export const reportsApi = {
  submissionsByStage(token, signal) {
    return request('/reports/submissions-by-stage', { token, signal }).then((data) => stageCountsSchema.parse(data));
  },

  studentVsPublic(token, signal) {
    return request('/reports/student-vs-public', { token, signal }).then((data) => studentVsPublicSchema.parse(data));
  },

  completionRate(token, signal) {
    return request('/reports/completion-rate', { token, signal }).then((data) => completionRateSchema.parse(data));
  },

  incomeTrend(token, signal) {
    return request('/reports/income-trend', { token, signal }).then((data) => incomeTrendSchema.parse(data));
  },

  departmentWorkload(token, signal) {
    return request('/reports/department-workload', { token, signal })
      .then((data) => departmentWorkloadSchema.parse(data));
  },

  async getOverview(token, signal) {
    const [stages, split, completion, income, workload] = await Promise.all([
      this.submissionsByStage(token, signal),
      this.studentVsPublic(token, signal),
      this.completionRate(token, signal),
      this.incomeTrend(token, signal),
      this.departmentWorkload(token, signal),
    ]);
    return { stages, split, completion, income, workload };
  },
};
