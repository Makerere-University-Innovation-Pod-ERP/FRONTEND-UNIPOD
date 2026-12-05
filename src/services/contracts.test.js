import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_BASE_URL } from './api-client';
import { contractsApi } from './contracts';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('event contracts API', () => {
  it('normalizes a single returned payment milestone to the expected list shape', async () => {
    const contract = {
      id: '00000000-0000-4000-8000-000000000101',
      code: 'MCTR-2026-0001',
      client: 'Test client',
      eventName: 'Test event',
      eventDate: '2026-12-10',
      venue: null,
      agreedPrice: 500000,
      currency: 'UGX',
      milestonePaymentDates: {
        label: 'Deposit',
        date: '2026-12-05',
        amount: 250000,
      },
      signedContractDocId: null,
      assignedStaff: [],
      status: 'DRAFT',
      invoiceIds: [],
      createdBy: 'test@unipod.test',
      createdAt: '2026-12-05T12:00:00Z',
      updatedAt: '2026-12-05T12:00:00Z',
    };
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'Content-Type': 'application/json' }),
      json: async () => [contract],
    }));
    vi.stubGlobal('fetch', fetchMock);

    const contracts = await contractsApi.list('test-token');

    expect(contracts[0].milestonePaymentDates).toEqual([contract.milestonePaymentDates]);
    expect(fetchMock).toHaveBeenCalledWith(
      `${API_BASE_URL}/media/contracts`,
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('preserves an unrecognized single milestone object instead of failing the whole list', async () => {
    const contract = {
      id: '00000000-0000-4000-8000-000000000102',
      code: 'MCTR-2026-0002',
      client: 'Test client',
      eventName: 'Test event',
      eventDate: '2026-12-10',
      agreedPrice: 500000,
      milestonePaymentDates: { deposit: '2026-12-05' },
      status: 'DRAFT',
      createdAt: '2026-12-05T12:00:00Z',
    };
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'Content-Type': 'application/json' }),
      json: async () => [contract],
    })));

    const contracts = await contractsApi.list('test-token');

    expect(contracts[0].milestonePaymentDates).toEqual(['{"deposit":"2026-12-05"}']);
  });
});
