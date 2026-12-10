import { useEffect, useRef, useState } from 'react';
import { Ban, CalendarDays, Check, CheckCircle2, ChevronRight, Download, FileSignature, FileText, LoaderCircle, MapPin, Pencil, Play, Plus, Receipt, Search, Sparkles, Trash2, Upload, Users, Wallet, X } from 'lucide-react';
import { useContractInvoices, useContracts, useCreateContract, useDeleteContract, useTransitionContract, useUpdateContract, useUploadContractDocument } from '@/hooks/useContracts';
import { CONTRACT_MANAGE_REASON, canManageContracts, canReadFinanceInvoices } from '@/lib/permissions';
import { CONTRACT_DOCUMENT_ACCEPT, CONTRACT_TRANSITIONS, contractDocumentProblem, contractsApi } from '@/services/contracts';
import { ApiError } from '@/services/api-client';
import { ContractStatusBadge, ErrorBanner, Loading } from './shared';
import '../notifications.css';
import './ContractsPage.css';
import { PageGuide, PageGuideTrigger, usePageGuide } from '@/components/PageGuide';

const GUIDE_KEY = 'contracts-guide-dismissed';
const GUIDE_STEPS = [
  {
    target: '#contracts-hero-actions',
    title: 'Start a contract',
    description: 'Use New contract to record a client, the event, the agreed price and payment milestones. The question-mark button replays this guide any time.',
  },
  {
    target: '#contracts-filters',
    title: 'Filter the register',
    description: 'Narrow the register by status, from Draft through Signed, In progress and Completed.',
  },
  {
    target: '#contracts-register',
    title: 'Open any contract',
    description: 'Select a row to see its details, move it to the next stage, attach the signed document or edit it.',
  },
];

const EMPTY_MILESTONE = { label: '', date: '', amount: '' };
const EMPTY_FORM = { client: '', eventName: '', eventDate: '', venue: '', agreedPrice: '', assignedStaff: '', milestones: [] };
const CONTRACT_FILTERS = [
  { key: 'ALL', label: 'All contracts' },
  { key: 'DRAFT', label: 'Draft' },
  { key: 'SIGNED', label: 'Signed' },
  { key: 'IN_PROGRESS', label: 'In progress' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'CANCELLED', label: 'Cancelled' },
];

const TRANSITION_BUTTON = {
  SIGNED: { label: 'Mark signed', icon: FileSignature, className: 'btn-primary' },
  IN_PROGRESS: { label: 'Start coverage', icon: Play, className: 'btn-primary' },
  COMPLETED: { label: 'Mark completed', icon: CheckCircle2, className: 'btn-primary' },
  CANCELLED: { label: 'Cancel contract', icon: Ban, className: 'btn-outline' },
};

function formatMoney(amount, currency = 'UGX') {
  return `${currency} ${Number(amount ?? 0).toLocaleString('en-US')}`;
}

const STAGES = [
  { key: 'DRAFT', label: 'Draft' },
  { key: 'SIGNED', label: 'Signed' },
  { key: 'IN_PROGRESS', label: 'In progress' },
  { key: 'COMPLETED', label: 'Completed' },
];

const STATUS_TONE = { DRAFT: 'neutral', SIGNED: 'blue', IN_PROGRESS: 'amber', COMPLETED: 'green', CANCELLED: 'rose' };

function initials(name) {
  return String(name ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('') || '—';
}

function dateParts(value) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return { day: '—', month: '', year: '' };
  return {
    day: date.toLocaleDateString('en-GB', { day: 'numeric' }),
    month: date.toLocaleDateString('en-GB', { month: 'short' }),
    year: date.toLocaleDateString('en-GB', { year: 'numeric' }),
  };
}

function longDate(value) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? (value || '—') : date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

function hasSignedDocument(contract) {
  return Boolean(contract?.signedContractDocument || contract?.signedContractDocId);
}

function formatBytes(size) {
  if (!(size > 0)) return null;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function formatStamp(value) {
  const date = new Date(value ?? '');
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function uploadErrorMessage(reason) {
  // 405, or a 404 without a server explanation, means this backend has no upload endpoint yet (B-BE1).
  if (reason instanceof ApiError && (reason.status === 405 || (reason.status === 404 && /request failed/i.test(reason.message)))) {
    return 'The server does not accept contract uploads yet. Try again once the contract-upload update is live.';
  }
  return reason instanceof Error ? reason.message : 'Could not upload the signed contract.';
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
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
function milestoneInvoiceRows(contract, invoiceQueries, canReadInvoices) {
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

function milestoneAmount(milestone) {
  return typeof milestone === 'object' && milestone?.amount ? Number(milestone.amount) : 0;
}

export function ContractsPage({ token, roles = [] }) {
  const contractsQuery = useContracts(token);
  const createContract = useCreateContract(token);
  const updateContract = useUpdateContract(token);
  const deleteContract = useDeleteContract(token);
  const transitionContract = useTransitionContract(token);
  const uploadDocument = useUploadContractDocument(token);
  const canManage = canManageContracts(roles);
  const canReadInvoices = canReadFinanceInvoices(roles);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [activeStatus, setActiveStatus] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const createCloseRef = useRef(null);

  const contracts = contractsQuery.data ?? [];
  const activeContracts = contracts.filter((contract) => !['COMPLETED', 'CANCELLED'].includes(contract.status)).length;
  const filteredContracts = contracts.filter((contract) => {
    const matchesStatus = activeStatus === 'ALL' || contract.status === activeStatus;
    const query = searchText.trim().toLowerCase();
    const matchesSearch = !query || `${contract.code} ${contract.client} ${contract.eventName} ${contract.venue}`.toLowerCase().includes(query);
    return matchesStatus && matchesSearch;
  });
  const selected = contracts.find((contract) => contract.id === selectedId) ?? null;
  const invoiceQueries = useContractInvoices(
    token,
    selected?.invoiceIds ?? [],
    Boolean(selected && !selected.milestoneInvoices && canReadInvoices),
  );
  const formSchedule = scheduleCheck(form.agreedPrice, form.milestones.map((milestone) => milestone.amount));
  const unpricedMilestones = form.milestones.filter((milestone) => (milestone.label.trim() || milestone.date) && !(Number(milestone.amount) > 0)).length;

  useEffect(() => {
    if (!showCreateForm) return undefined;
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    createCloseRef.current?.focus();
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') closeForm();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', closeOnEscape);
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [showCreateForm]);

  function closeForm() {
    setShowCreateForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError('');
  }

  function openCreate() {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setFormError('');
    setShowCreateForm(true);
  }

  function openEdit(contract) {
    setForm({
      client: contract.client,
      eventName: contract.eventName,
      eventDate: contract.eventDate,
      venue: contract.venue ?? '',
      agreedPrice: String(contract.agreedPrice ?? ''),
      assignedStaff: contract.assignedStaff.join(', '),
      milestones: contract.milestonePaymentDates.map((milestone) => (
        typeof milestone === 'string'
          ? { label: milestone, date: '', amount: '' }
          : {
            label: milestone.label ?? '',
            date: milestone.date ?? '',
            amount: milestone.amount == null ? '' : String(milestone.amount),
          }
      )),
    });
    setEditingId(contract.id);
    setFormError('');
    setShowCreateForm(true);
  }

  function set(field) {
    return (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));
  }

  function setMilestone(index, field) {
    return (event) => setForm((prev) => ({
      ...prev,
      milestones: prev.milestones.map((m, i) => (i === index ? { ...m, [field]: event.target.value } : m)),
    }));
  }

  async function onSubmitCreate(event) {
    event.preventDefault();
    setFormError('');
    const agreedPrice = Number(form.agreedPrice);
    if (!form.client.trim() || !form.eventName.trim() || !form.eventDate) {
      setFormError('Client, event and event date are required.');
      return;
    }
    if (!(agreedPrice > 0)) {
      setFormError('The agreed price must be more than zero.');
      return;
    }
    const milestones = form.milestones
      .filter((m) => m.label.trim() || m.date)
      .map((m) => ({ label: m.label.trim() || 'Payment', date: m.date, ...(m.amount ? { amount: Number(m.amount) } : {}) }));
    if (milestones.some((m) => !m.date)) {
      setFormError('Every payment milestone needs a date.');
      return;
    }
    const payload = {
      client: form.client.trim(),
      eventName: form.eventName.trim(),
      eventDate: form.eventDate,
      venue: form.venue.trim(),
      agreedPrice,
      milestones,
      assignedStaff: form.assignedStaff.split(',').map((name) => name.trim()).filter(Boolean),
    };
    try {
      if (editingId) {
        const current = contracts.find((contract) => contract.id === editingId);
        await updateContract.mutateAsync({
          id: editingId,
          contract: {
            ...payload,
            currency: current?.currency ?? 'UGX',
            signedContractDocId: current?.signedContractDocId ?? null,
          },
        });
      } else {
        await createContract.mutateAsync(payload);
      }
      closeForm();
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : `Could not ${editingId ? 'update' : 'create'} the contract.`);
    }
  }

  async function removeContract() {
    if (!selected) return;
    if (!window.confirm(`Delete draft contract ${selected.code}? This cannot be undone.`)) return;
    setDialogError('');
    try {
      await deleteContract.mutateAsync(selected.id);
      setSelectedId(null);
    } catch (reason) {
      setDialogError(reason instanceof Error ? reason.message : 'Could not delete this contract.');
    }
  }

  function openContract(contract) {
    setSelectedId(contract.id);
    setDialogError('');
  }

  async function onDocumentChosen(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!selected || !file) return;
    setDialogError('');
    const problem = contractDocumentProblem(file);
    if (problem) {
      setDialogError(problem);
      return;
    }
    try {
      await uploadDocument.mutateAsync({ id: selected.id, file });
    } catch (reason) {
      setDialogError(uploadErrorMessage(reason));
    }
  }

  async function downloadDocument(contract) {
    setDialogError('');
    setDownloading(true);
    try {
      const blob = await contractsApi.downloadSignedDocument(contract.id, token);
      saveBlob(blob, contract.signedContractDocument?.name || `${contract.code}-signed-contract`);
    } catch (reason) {
      setDialogError(reason instanceof Error ? reason.message : 'Could not download the signed contract.');
    } finally {
      setDownloading(false);
    }
  }

  async function moveTo(status) {
    if (!selected) return;
    setDialogError('');
    if (status === 'SIGNED' && !hasSignedDocument(selected)) {
      setDialogError('Attach the signed contract before marking it signed.');
      return;
    }
    try {
      await transitionContract.mutateAsync({ id: selected.id, status });
    } catch (reason) {
      setDialogError(reason instanceof Error ? reason.message : 'Could not update this contract.');
    }
  }

  const guide = usePageGuide({ storageKey: GUIDE_KEY, steps: GUIDE_STEPS, ready: !contractsQuery.isLoading });

  return (
    <div className="live-page page-enter contracts-page">
      <PageGuide guide={guide} steps={GUIDE_STEPS} label='Contracts' titleId='contracts-guide' />
      <section className="inbox-hero contracts-hero" aria-labelledby="contracts-page-title">
        <div className="inbox-hero-copy">
          <p className="inbox-eyebrow"><Sparkles size={13} aria-hidden="true" /> MULTIMEDIA · EVENT COVERAGE</p>
          <h1 id="contracts-page-title">Event-coverage <em>contracts</em></h1>
          <p className="inbox-hero-description">
            Keep client agreements, event details, payment milestones and signed paperwork in one production-ready register.
          </p>
          <div className="inbox-hero-meta">
            <span><i /> {contracts.length} contracts tracked</span>
            <span>{activeContracts} active · {contracts.length - activeContracts} closed</span>
          </div>
          <div className="contracts-hero-actions" id="contracts-hero-actions">
            <PageGuideTrigger guide={guide} />
            <button
              type="button"
              className="btn btn-primary"
              onClick={openCreate}
              disabled={!canManage}
              title={canManage ? undefined : CONTRACT_MANAGE_REASON}
            >
              <Plus size={15} />New contract
            </button>
          </div>
        </div>
        <div className="inbox-hero-art" aria-hidden="true">
          <div className="inbox-orbit inbox-orbit-one" />
          <div className="inbox-orbit inbox-orbit-two" />
          <div className="contracts-hero-mark"><FileSignature size={35} strokeWidth={1.5} /></div>
          <div className="inbox-float-card contracts-hero-float">
            <span className="inbox-float-icon"><CalendarDays size={14} /></span>
            <span><b>{contracts.filter(hasSignedDocument).length}</b><small>signed on file</small></span>
          </div>
          <span className="inbox-spark inbox-spark-one">✦</span>
          <span className="inbox-spark inbox-spark-two">✧</span>
        </div>
      </section>

      <ErrorBanner error={contractsQuery.error} fallback="Could not load contracts." />

      {showCreateForm && (
        <div
          className="contracts-create-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="contracts-create-title"
          aria-describedby="contracts-create-description"
          onClick={closeForm}
        >
          <section className="contracts-create-dialog" onClick={(event) => event.stopPropagation()}>
            <div className="contracts-form-heading">
              <div>
                <p className="eyebrow">CONTRACT DETAILS</p>
                <h2 id="contracts-create-title">{editingId ? 'Edit event-coverage contract' : 'New event-coverage contract'}</h2>
                <p id="contracts-create-description">Capture the client agreement and any scheduled payment milestones.</p>
              </div>
              <button
                ref={createCloseRef}
                type="button"
                className="contracts-create-close"
                aria-label={editingId ? 'Close edit contract' : 'Close new contract'}
                onClick={closeForm}
              >
                <X size={17} />
              </button>
            </div>
            <form className="tx-form contracts-create-form" onSubmit={onSubmitCreate}>
              <section className="contracts-form-block" aria-label="Client and event">
                <h4 className="contracts-form-block__title"><b>1</b>Client &amp; event</h4>
                <div className="form-grid">
                  <label className="form-field">Client*
                    <input required value={form.client} onChange={set('client')} placeholder="Who is the engagement for?" />
                  </label>
                  <label className="form-field">Event*
                    <input required value={form.eventName} onChange={set('eventName')} placeholder="e.g. Community Water Project Launch" />
                  </label>
                  <label className="form-field">Event date*
                    <input type="date" required value={form.eventDate} onChange={set('eventDate')} />
                  </label>
                  <label className="form-field">Place
                    <input value={form.venue} onChange={set('venue')} placeholder="Venue or address" />
                  </label>
                </div>
              </section>

              <section className="contracts-form-block" aria-label="Price and team">
                <h4 className="contracts-form-block__title"><b>2</b>Price &amp; team</h4>
                <div className="form-grid">
                  <label className="form-field">Agreed price (UGX)*
                    <input type="number" min="1" required value={form.agreedPrice} onChange={set('agreedPrice')} />
                  </label>
                  <label className="form-field">Assigned staff (comma separated)
                    <input value={form.assignedStaff} onChange={set('assignedStaff')} placeholder="e.g. Katia Birungi, Daniel Kato" />
                  </label>
                </div>
              </section>

              <section className="contracts-form-block" aria-label="Payment schedule">
                <h4 className="contracts-form-block__title"><b>3</b>Payment dates
                  {formSchedule.scheduled > 0 && (
                    <span
                      className={`contracts-form-total${formSchedule.over ? ' is-over' : formSchedule.exact ? '' : ' is-partial'}`}
                      data-testid="contracts-schedule-total"
                    >
                      {formatMoney(formSchedule.scheduled)} of {formatMoney(formSchedule.price)} scheduled
                      {formSchedule.price > 0 && !formSchedule.over && !formSchedule.exact && ` · ${formatMoney(formSchedule.remaining)} left`}
                    </span>
                  )}
                </h4>
                {form.milestones.length === 0 && <p className="contracts-details__muted">No payment dates yet. Add the deposit and balance dates if they are agreed.</p>}
                {form.milestones.map((milestone, index) => (
                  <div key={index} className="contracts-milestone" data-testid={`milestone-${index}`}>
                    <label className="form-field">Label
                      <input value={milestone.label} onChange={setMilestone(index, 'label')} placeholder="e.g. Deposit" />
                    </label>
                    <label className="form-field">Due date
                      <input type="date" value={milestone.date} onChange={setMilestone(index, 'date')} />
                    </label>
                    <label className="form-field">Amount (UGX, optional)
                      <input
                        type="number"
                        min="1"
                        value={milestone.amount}
                        onChange={setMilestone(index, 'amount')}
                        className={formSchedule.over && Number(milestone.amount) > 0 ? 'is-over' : undefined}
                        aria-describedby={formSchedule.over ? 'contracts-schedule-warning' : undefined}
                      />
                    </label>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline contracts-milestone__remove"
                      aria-label={`Remove payment ${index + 1}`}
                      onClick={() => setForm((prev) => ({ ...prev, milestones: prev.milestones.filter((_, i) => i !== index) }))}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                {formSchedule.over && (
                  <p id="contracts-schedule-warning" className="contracts-schedule-warning" role="status">
                    The payment dates add up to {formatMoney(formSchedule.scheduled)}, which is {formatMoney(-formSchedule.remaining)} more
                    than the agreed price. Check the amounts before saving.
                  </p>
                )}
                {!formSchedule.over && unpricedMilestones > 0 && formSchedule.price > 0 && (
                  <p className="contracts-details__muted">
                    {unpricedMilestones === 1 ? 'One payment date has' : `${unpricedMilestones} payment dates have`} no amount yet.
                  </p>
                )}
                <button
                  type="button"
                  className="btn btn-sm btn-outline contracts-add-payment"
                  onClick={() => setForm((prev) => ({ ...prev, milestones: [...prev.milestones, EMPTY_MILESTONE] }))}
                >
                  <Plus size={14} />Add payment date
                </button>
              </section>

              {formError && <p className="tx-field-error" role="alert">{formError}</p>}
              <div className="tx-actions">
                <button type="button" className="btn btn-outline" onClick={closeForm}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={createContract.isPending || updateContract.isPending}>
                  {createContract.isPending || updateContract.isPending
                    ? 'Saving…'
                    : editingId ? 'Save changes' : 'Create contract'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {contractsQuery.isLoading ? (
        <Loading label="Loading contracts…" variant="table" />
      ) : (
        <section className="contracts-register" id="contracts-register" aria-label="Event-coverage contract register">
          <div className="contracts-register-heading">
            <div>
              <p className="eyebrow">CONTRACT WORKSPACE</p>
              <h2>Contract register</h2>
              <p>Track every engagement from draft through completed coverage.</p>
            </div>
            <span className="contracts-result-count">{filteredContracts.length} of {contracts.length} contracts</span>
          </div>
          <div className="contracts-table-toolbar" id="contracts-filters">
            <div className="contracts-status-filters" role="group" aria-label="Filter contracts by status">
              {CONTRACT_FILTERS.map((filter) => {
                const count = filter.key === 'ALL'
                  ? contracts.length
                  : contracts.filter((contract) => contract.status === filter.key).length;
                const filterClass = filter.key.toLowerCase().replace('_', '-');
                return (
                  <button
                    key={filter.key}
                    type="button"
                    className={`contracts-status-filter contracts-status-filter--${filterClass} ${activeStatus === filter.key ? 'is-active' : ''}`}
                    aria-pressed={activeStatus === filter.key}
                    onClick={() => setActiveStatus(filter.key)}
                  >
                    <span>{filter.label}</span><b>{count}</b>
                  </button>
                );
              })}
            </div>
            <label className="contracts-search">
              <Search size={15} aria-hidden="true" />
              <span className="sr-only">Search contracts</span>
              <input
                type="search"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search code, client or event"
              />
            </label>
          </div>
          <div className="contracts-table-wrap">
            <table className="contracts-table" aria-label="Event-coverage contracts">
              <thead>
                <tr>
                  <th scope="col">Contract</th>
                  <th scope="col">Client</th>
                  <th scope="col">Event</th>
                  <th scope="col">Event date</th>
                  <th scope="col">Agreed price</th>
                  <th scope="col">Payments</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredContracts.map((contract) => {
                  const when = dateParts(contract.eventDate);
                  const tone = STATUS_TONE[contract.status] ?? 'neutral';
                  const count = contract.milestonePaymentDates.length;
                  return (
                    <tr
                      key={contract.id}
                      className="contract-row"
                      data-tone={tone}
                      data-testid={`contract-row-${contract.id}`}
                      onClick={() => openContract(contract)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          openContract(contract);
                        }
                      }}
                      tabIndex={0}
                    >
                      <td data-label="Contract"><span className="contract-code">{contract.code}<small>Open details <ChevronRight size={11} aria-hidden="true" /></small></span></td>
                      <td data-label="Client"><span className="contract-client-cell"><i aria-hidden="true">{initials(contract.client)}</i><b className="contract-client">{contract.client}</b></span></td>
                      <td data-label="Event"><span className="contract-event">{contract.eventName}<small><MapPin size={11} aria-hidden="true" />{contract.venue || 'Venue not set'}</small></span></td>
                      <td data-label="Event date" className="contract-date">
                        <span className="contract-date-tile" title={contract.eventDate}><b>{when.day}</b><small>{when.month}</small><em>{when.year}</em></span>
                      </td>
                      <td data-label="Agreed price" className="contract-price">{formatMoney(contract.agreedPrice, contract.currency)}</td>
                      <td data-label="Payments"><span className="contract-payment-count"><Wallet size={12} aria-hidden="true" />{count} milestone{count === 1 ? '' : 's'}</span></td>
                      <td data-label="Status"><ContractStatusBadge status={contract.status} /></td>
                    </tr>
                  );
                })}
                {filteredContracts.length === 0 && !contractsQuery.error && (
                  <tr><td colSpan={7} className="contracts-table-empty">
                    {contracts.length === 0 ? 'No event-coverage contracts yet.' : 'No contracts match these filters.'}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {selected && (() => {
        const tone = STATUS_TONE[selected.status] ?? 'neutral';
        const stageIndex = STAGES.findIndex((stage) => stage.key === selected.status);
        const schedule = scheduleCheck(selected.agreedPrice, selected.milestonePaymentDates.map(milestoneAmount));
        const scheduledTotal = schedule.scheduled;
        const overScheduled = schedule.over || Boolean(selected.milestonesOverPrice);
        const invoiceRows = milestoneInvoiceRows(selected, invoiceQueries, canReadInvoices);
        const lockReason = contractLockReason(selected, canManage);
        const unmatchedInvoices = selected.invoiceIds.length - invoiceRows.filter(Boolean).length;
        return (
          <div role="dialog" aria-modal="true" aria-labelledby="contract-details-title" className="contracts-details-overlay" onClick={() => setSelectedId(null)}>
            <div className="contracts-details" data-tone={tone} onClick={(event) => event.stopPropagation()}>
              <header className="contracts-details__head">
                <span className="contracts-details__icon" aria-hidden="true"><FileSignature size={22} /></span>
                <div>
                  <span className="contracts-details__eyebrow">Event-coverage contract · {selected.code}</span>
                  <h3 id="contract-details-title">{selected.eventName}</h3>
                  <ContractStatusBadge status={selected.status} />
                </div>
                <button type="button" onClick={() => setSelectedId(null)} className="contracts-details__close" aria-label="Close">
                  <X size={16} />
                </button>
              </header>

              <div className="contracts-details__body">
                {selected.status === 'CANCELLED' ? (
                  <p className="contracts-details__cancelled"><Ban size={15} aria-hidden="true" />This contract was cancelled.</p>
                ) : (
                  <ol className="contracts-stepper" aria-label="Contract progress">
                    {STAGES.map((stage, index) => (
                      <li key={stage.key} className={index < stageIndex ? 'is-done' : index === stageIndex ? 'is-current' : ''}>
                        <i aria-hidden="true">{index < stageIndex ? <Check size={12} /> : index + 1}</i>
                        <span>{stage.label}</span>
                      </li>
                    ))}
                  </ol>
                )}

                <dl className="contracts-details__facts">
                  <div className="is-wide"><dt>Client</dt><dd><span className="contract-client-cell"><i aria-hidden="true">{initials(selected.client)}</i>{selected.client}</span></dd></div>
                  <div><dt><CalendarDays size={13} aria-hidden="true" />Event date</dt><dd>{longDate(selected.eventDate)}</dd></div>
                  <div><dt><MapPin size={13} aria-hidden="true" />Place</dt><dd>{selected.venue || '—'}</dd></div>
                  <div><dt><Wallet size={13} aria-hidden="true" />Agreed price</dt><dd className="is-money">{formatMoney(selected.agreedPrice, selected.currency)}</dd></div>
                  <div><dt><Receipt size={13} aria-hidden="true" />Invoices</dt>
                    <dd>{selected.invoiceIds.length === 0
                      ? 'None raised yet'
                      : `${invoiceRows.filter((row) => row?.state?.paid).length} of ${selected.invoiceIds.length} paid`}</dd>
                  </div>
                  <div className="is-wide"><dt><Users size={13} aria-hidden="true" />Assigned staff</dt>
                    <dd>{selected.assignedStaff.length
                      ? <span className="contracts-chips">{selected.assignedStaff.map((name) => <span key={name}>{name}</span>)}</span>
                      : '—'}</dd>
                  </div>
                  <div className="is-wide"><dt><FileSignature size={13} aria-hidden="true" />Signed paperwork</dt>
                    <dd>
                      <span className={`contracts-doc${hasSignedDocument(selected) ? ' is-on' : ''}`}>
                        {selected.signedContractDocument?.name ?? (selected.signedContractDocId ? 'On file' : 'Not attached yet')}
                      </span>
                      {selected.signedAt && (
                        <small className="contracts-doc__audit">Signed {formatStamp(selected.signedAt)}{selected.signedBy ? ` by ${selected.signedBy}` : ''}</small>
                      )}
                    </dd>
                  </div>
                </dl>

                <section className="contracts-details__block" aria-label="Payment dates">
                  <h4>Payment dates<span>{selected.milestonePaymentDates.length}</span></h4>
                  {selected.milestonePaymentDates.length === 0 ? (
                    <p className="contracts-details__muted">No payment milestones were set.</p>
                  ) : (
                    <ol className="contracts-timeline">
                      {selected.milestonePaymentDates.map((milestone, index) => {
                        const invoice = invoiceRows[index];
                        return (
                          <li key={index} data-testid={`contract-milestone-${index}`}>
                            <i aria-hidden="true" />
                            <span><b>{typeof milestone === 'string' ? milestone : (milestone.label || 'Payment')}</b>
                              <small>{typeof milestone === 'string' ? '' : (milestone.date ? longDate(milestone.date) : '')}</small>
                              <MilestoneInvoice invoice={invoice} />
                            </span>
                            {milestoneAmount(milestone) > 0 && <em>{formatMoney(milestoneAmount(milestone), selected.currency)}</em>}
                          </li>
                        );
                      })}
                    </ol>
                  )}
                  {scheduledTotal > 0 && !overScheduled && (
                    <p className="contracts-details__muted">Scheduled {formatMoney(scheduledTotal, selected.currency)} of {formatMoney(selected.agreedPrice, selected.currency)}.</p>
                  )}
                  {unmatchedInvoices > 0 && (
                    <p className="contracts-details__muted">
                      {unmatchedInvoices === 1 ? 'One more invoice was' : `${unmatchedInvoices} more invoices were`} raised that is not tied to a payment date.
                    </p>
                  )}
                  {overScheduled && (
                    <p className="contracts-schedule-warning" role="status">
                      Payment dates add up to {formatMoney(scheduledTotal, selected.currency)}, more than the agreed price of {formatMoney(selected.agreedPrice, selected.currency)}.
                    </p>
                  )}
                </section>

                {(selected.status === 'DRAFT' || hasSignedDocument(selected)) && (
                  <section className="contracts-details__block contracts-signed-doc" aria-label="Signed contract">
                    <h4>Signed contract</h4>
                    {hasSignedDocument(selected) ? (
                      <div className="contracts-file" data-testid="contract-signed-file">
                        <span className="contracts-file__icon" aria-hidden="true"><FileText size={18} /></span>
                        <span className="contracts-file__meta">
                          <b>{selected.signedContractDocument?.name ?? 'Signed contract on file'}</b>
                          <small>
                            {selected.signedContractDocument
                              ? [formatBytes(selected.signedContractDocument.size), selected.signedContractDocument.uploadedAt && `uploaded ${formatStamp(selected.signedContractDocument.uploadedAt)}`].filter(Boolean).join(' · ')
                              : 'Attached before uploads were available.'}
                          </small>
                        </span>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => downloadDocument(selected)}
                          disabled={downloading}
                          aria-label={`Download ${selected.signedContractDocument?.name ?? 'signed contract'}`}
                        >
                          {downloading ? <LoaderCircle className="spin" size={14} /> : <Download size={14} />}Download
                        </button>
                        {selected.status === 'DRAFT' && (
                          <label className="btn btn-sm btn-outline contracts-file__replace" htmlFor="contract-signed-file-input">
                            <Upload size={14} />Replace
                          </label>
                        )}
                      </div>
                    ) : (
                      <label className="contracts-dropzone" htmlFor="contract-signed-file-input" aria-busy={uploadDocument.isPending}>
                        {uploadDocument.isPending ? <LoaderCircle className="spin" size={20} aria-hidden="true" /> : <Upload size={20} aria-hidden="true" />}
                        <b>{uploadDocument.isPending ? 'Uploading…' : 'Upload the signed contract'}</b>
                        <small>PDF, Word or image, up to 15 MB. Needed before the contract can be marked signed.</small>
                      </label>
                    )}
                    {selected.status === 'DRAFT' && (
                      <input
                        id="contract-signed-file-input"
                        className="sr-only"
                        type="file"
                        accept={CONTRACT_DOCUMENT_ACCEPT}
                        aria-label="Upload signed contract"
                        disabled={uploadDocument.isPending}
                        onChange={onDocumentChosen}
                      />
                    )}
                  </section>
                )}

                {dialogError && <p className="tx-field-error" role="alert">{dialogError}</p>}
              </div>

              <footer className="contracts-details__foot">
                <button type="button" className="btn btn-outline" onClick={() => setSelectedId(null)}>Close</button>
                {selected.status !== 'CANCELLED' && (
                  <>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => openEdit(selected)}
                      disabled={Boolean(lockReason)}
                      aria-describedby={lockReason ? 'contract-lock-reason' : undefined}
                    >
                      <Pencil size={14} />Edit contract
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline contracts-danger"
                      onClick={removeContract}
                      disabled={Boolean(lockReason) || deleteContract.isPending}
                      aria-describedby={lockReason ? 'contract-lock-reason' : undefined}
                    >
                      <Trash2 size={14} />{deleteContract.isPending ? 'Deleting…' : 'Delete contract'}
                    </button>
                  </>
                )}
                {CONTRACT_TRANSITIONS[selected.status].map((status) => {
                  const { label, icon: Icon, className } = TRANSITION_BUTTON[status];
                  const needsDocument = status === 'SIGNED' && !hasSignedDocument(selected);
                  return (
                    <button
                      key={status}
                      type="button"
                      className={`btn ${className}`}
                      onClick={() => moveTo(status)}
                      disabled={transitionContract.isPending || uploadDocument.isPending || needsDocument}
                      title={needsDocument ? 'Upload the signed contract first.' : undefined}
                      aria-describedby={needsDocument ? 'contract-sign-hint' : undefined}
                    >
                      <Icon size={14} />{label}
                    </button>
                  );
                })}
                {lockReason && selected.status !== 'CANCELLED' && (
                  <small id="contract-lock-reason" className="contracts-details__hint">{lockReason}</small>
                )}
                {selected.status === 'DRAFT' && !hasSignedDocument(selected) && (
                  <small id="contract-sign-hint" className="contracts-details__hint">Upload the signed contract to enable Mark signed.</small>
                )}
              </footer>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

function MilestoneInvoice({ invoice }) {
  if (!invoice) return <span className="contracts-invoice is-none">No invoice yet</span>;
  if (invoice.restricted) return <span className="contracts-invoice">Invoice raised · payment status is visible to Finance</span>;
  if (invoice.loading) return <span className="contracts-invoice">Checking invoice…</span>;
  if (invoice.failed) return <span className="contracts-invoice">Invoice raised · status could not be loaded</span>;
  return (
    <span className="contracts-invoice" data-tone={invoice.state?.tone ?? 'neutral'}>
      {invoice.number ?? 'Invoice'}{invoice.state ? ` · ${invoice.state.label}` : ''}
    </span>
  );
}
