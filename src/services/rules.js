import { z } from 'zod';
import { request } from './api-client';

export const ruleScopeSchema = z.enum(['GENERAL', 'SECTOR']);

export const ruleSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  scope: ruleScopeSchema,
  scopeId: z.string().nullable(),
  mustAccept: z.boolean(),
  version: z.number(),
  published: z.boolean(),
  updatedAt: z.string(),
});

const storageKey = 'unipod.rules.v1';
let testRules = null;

async function loadTestRules() {
  if (!testRules) {
    const { initialRules } = await import('@/mocks/fixtures/rules');
    testRules = initialRules.map((rule) => ({ ...rule }));
  }
  return testRules;
}

async function currentTestRules() {
  const rules = await loadTestRules();
  if (import.meta.env.MODE === 'test' && typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) return z.array(ruleSchema).parse(JSON.parse(raw));
    } catch {
      return rules;
    }
  }
  return rules;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function parseList(value) {
  return z.array(ruleSchema).parse(value);
}

function parseOne(value) {
  return ruleSchema.parse(value);
}

export async function resetTestRules() {
  const { initialRules } = await import('@/mocks/fixtures/rules');
  testRules = initialRules.map((rule) => ({ ...rule }));
}

export const rulesApi = {
  async list(token) {
    if (import.meta.env.MODE !== 'test') return parseList(await request('/rules', { token }));
    return (await currentTestRules()).map((rule) => ({ ...rule }));
  },

  async create(token, body) {
    if (import.meta.env.MODE !== 'test') {
      return parseOne(await request('/rules', { token, body }));
    }
    const currentRules = await loadTestRules();
    const newRule = ruleSchema.parse({
      id: `rule-${Date.now()}`,
      scope: 'GENERAL',
      scopeId: null,
      mustAccept: false,
      published: false,
      version: 1,
      updatedAt: today(),
      ...body,
    });
    testRules = [...currentRules, newRule];
    return newRule;
  },

  async update(token, id, body) {
    if (import.meta.env.MODE !== 'test') {
      return parseOne(await request(`/rules/${encodeURIComponent(id)}`, { token, method: 'PATCH', body }));
    }
    const currentRules = await loadTestRules();
    const index = currentRules.findIndex((rule) => rule.id === id);
    if (index === -1) throw new Error('This rule no longer exists.');
    const updatedRule = ruleSchema.parse({
      ...currentRules[index],
      ...body,
      version: currentRules[index].version + 1,
      updatedAt: today(),
    });
    testRules = currentRules.map((rule, currentIndex) => currentIndex === index ? updatedRule : rule);
    return updatedRule;
  },

  async retire(token, id) {
    if (import.meta.env.MODE !== 'test') {
      return parseOne(await request(`/rules/${encodeURIComponent(id)}/retire`, { token, body: {} }));
    }
    const currentRules = await loadTestRules();
    const index = currentRules.findIndex((rule) => rule.id === id);
    if (index === -1) throw new Error('This rule no longer exists.');
    const updatedRule = { ...currentRules[index], published: false, updatedAt: today() };
    testRules = currentRules.map((rule, currentIndex) => currentIndex === index ? updatedRule : rule);
    return updatedRule;
  },
};
