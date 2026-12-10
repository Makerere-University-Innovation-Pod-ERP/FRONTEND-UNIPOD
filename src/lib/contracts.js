import { CONTRACT_MANAGE_REASON } from '@/lib/permissions';

export function hasSignedDocument(contract) {
  return Boolean(contract?.signedContractDocument || contract?.signedContractDocId);
}

/**
 * How the payment dates compare with the agreed price. Decision 5 is still open, so going
 * over is a warning, not a block; the backend has the final word when the form is saved.
 */
export function scheduleCheck(agreedPrice, amounts) {
  const price = Number(agreedPrice) || 0;
  const scheduled = amounts.reduce((sum, amount) => sum + (Number(amount) || 0), 0);
  return {
    price,
    scheduled,
    remaining: price - scheduled,
    over: price > 0 && scheduled > price,
    exact: price > 0 && scheduled === price,
  };
}

const STATUS_LABEL = { DRAFT: 'a draft', SIGNED: 'signed', IN_PROGRESS: 'in progress', COMPLETED: 'completed', CANCELLED: 'cancelled' };

/** Why Edit and Delete are unavailable for this contract and account, or null when they are allowed. */
export function contractLockReason(contract, canManage) {
  if (!canManage) return CONTRACT_MANAGE_REASON;
  if (contract.invoiceIds.length > 0) return 'Invoices have been raised for this contract, so it can no longer be edited or deleted.';
  if (contract.status !== 'DRAFT') return `Only draft contracts can be edited or deleted. This contract is ${STATUS_LABEL[contract.status] ?? contract.status}.`;
  return null;
}

// Backend invoice statuses (milestoneInvoices) and Finance's view-model labels (GET /invoices/{id}) mapped to one display.
const INVOICE_STATE = {
  WAITING_FOR_PROOF: { label: 'Awaiting payment', tone: 'amber', paid: false },
  'Pending evidence': { label: 'Awaiting payment', tone: 'amber', paid: false },
  WAITING_FOR_CHECK: { label: 'Payment being checked', tone: 'blue', paid: false },
  'Awaiting verification': { label: 'Payment being checked', tone: 'blue', paid: false },
  PAID: { label: 'Paid', tone: 'green', paid: true },
  Verified: { label: 'Paid', tone: 'green', paid: true },
  RECEIPTED: { label: 'Paid · receipted', tone: 'green', paid: true },
  Receipted: { label: 'Paid · receipted', tone: 'green', paid: true },
};

export function invoiceState(status) {
  return INVOICE_STATE[status] ?? null;
}

/**
 * One entry per milestone: { invoiceId, number, state, loading, restricted } or null when no invoice
 * was raised for it. Prefers the contract's own milestoneInvoices; otherwise matches invoiceIds to
 * milestones by order (the backend raises milestone invoices in milestone order).
 */
export function milestoneInvoiceRows(contract, invoiceQueries, canReadInvoices) {
  if (contract.milestoneInvoices) {
    return contract.milestonePaymentDates.map((_milestone, index) => {
      const entry = contract.milestoneInvoices.find((item) => item.milestoneIndex === index);
      return entry ? { invoiceId: entry.invoiceId, number: entry.invoiceNumber, state: invoiceState(entry.status) } : null;
    });
  }
  return contract.milestonePaymentDates.map((_milestone, index) => {
    const invoiceId = contract.invoiceIds[index];
    if (!invoiceId) return null;
    if (!canReadInvoices) return { invoiceId, number: null, state: null, restricted: true };
    const query = invoiceQueries[index];
    return {
      invoiceId,
      number: query?.data?.invoiceNumber ?? null,
      state: invoiceState(query?.data?.status),
      loading: Boolean(query?.isPending),
      failed: Boolean(query?.isError),
    };
  });
}

export function milestoneAmount(milestone) {
  return typeof milestone === 'object' && milestone?.amount ? Number(milestone.amount) : 0;
}

/** Today's date as YYYY-MM-DD in the officer's own time zone. */
export function localToday(now = new Date()) {
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function milestonePaid(contract, index) {
  const entry = contract.milestoneInvoices?.find((item) => item.milestoneIndex === index);
  return Boolean(entry && invoiceState(entry.status)?.paid);
}

/**
 * Payment dates that have passed without a confirmed payment. Payment is only known when the
 * backend sends milestoneInvoices; until then a passed date counts as overdue so it is chased.
 */
export function overdueMilestones(contract, today) {
  if (contract.status === 'CANCELLED') return [];
  return contract.milestonePaymentDates
    .map((milestone, index) => ({ milestone, index }))
    .filter(({ milestone, index }) => typeof milestone === 'object'
      && milestone?.date && milestone.date < today && !milestonePaid(contract, index));
}

/** A draft whose event has already happened: coverage was given (or missed) with no signed contract. */
export function unsignedPastEvent(contract, today) {
  return contract.status === 'DRAFT' && Boolean(contract.eventDate) && contract.eventDate < today;
}

export const CHASE_FILTERS = [
  { key: 'OVERDUE', label: 'Overdue payments', matches: (contract, today) => overdueMilestones(contract, today).length > 0 },
  { key: 'UNSIGNED_PAST', label: 'Unsigned, event passed', matches: unsignedPastEvent },
];
