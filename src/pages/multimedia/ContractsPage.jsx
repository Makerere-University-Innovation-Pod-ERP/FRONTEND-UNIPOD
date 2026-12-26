import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Ban, CalendarDays, Check, CheckCircle2, ChevronRight, Download, FileSignature, MapPin, Pencil, Play, Plus, Receipt, Search, Sparkles, Trash2, Upload, Users, Wallet, X } from 'lucide-react';
import { useContract, useContractInvoices, useContracts, useCreateContract, useDeleteContract, useTransitionContract, useUpdateContract, useUploadContractDocument } from '@/hooks/useContracts';
import { contractsApi, CONTRACT_TRANSITIONS, SIGNED_DOCUMENT_TYPES } from '@/services/contracts';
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
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const todayIso = () => new Date().toLocaleDateString('en-CA');
const fileSize = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const CONTRACT_FILTERS = [
  { key: 'ALL', label: 'All contracts' },
  { key: 'DRAFT', label: 'Draft' },
  { key: 'SIGNED', label: 'Signed' },
  { key: 'IN_PROGRESS', label: 'In progress' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'CANCELLED', label: 'Cancelled' },
  // contracts that need chasing, worked out from what the register already knows
  { key: 'UNSIGNED_LATE', label: 'Unsigned, event passed', test: (contract) => contract.status === 'DRAFT' && contract.eventDate < todayIso() },
  { key: 'MILESTONE_DUE', label: 'Payment date passed', test: (contract) => ['SIGNED', 'IN_PROGRESS'].includes(contract.status)
    && contract.milestonePaymentDates.some((milestone) => typeof milestone === 'object' && milestone.date && milestone.date < todayIso()) },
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

function milestoneText(milestone) {
  if (typeof milestone === 'string') return milestone;
  return [milestone.label, milestone.date, milestone.amount ? formatMoney(milestone.amount) : null].filter(Boolean).join(' · ');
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

function milestoneAmount(milestone) {
  return typeof milestone === 'object' && milestone?.amount ? Number(milestone.amount) : 0;
}

export function ContractsPage({ token }) {
  const contractsQuery = useContracts(token);
  const createContract = useCreateContract(token);
  const updateContract = useUpdateContract(token);
  const deleteContract = useDeleteContract(token);
  const transitionContract = useTransitionContract(token);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [signedFile, setSignedFile] = useState(null);
  const uploadDocument = useUploadContractDocument(token);
  const [dialogError, setDialogError] = useState('');
  const [activeStatus, setActiveStatus] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const createCloseRef = useRef(null);

  const contracts = contractsQuery.data ?? [];
  const activeContracts = contracts.filter((contract) => !['COMPLETED', 'CANCELLED'].includes(contract.status)).length;
  const filteredContracts = contracts.filter((contract) => {
    const filter = CONTRACT_FILTERS.find((item) => item.key === activeStatus);
    const matchesStatus = activeStatus === 'ALL' || (filter?.test ? filter.test(contract) : contract.status === activeStatus);
    const query = searchText.trim().toLowerCase();
    const matchesSearch = !query || `${contract.code} ${contract.client} ${contract.eventName} ${contract.venue}`.toLowerCase().includes(query);
    return matchesStatus && matchesSearch;
  });
  const listed = contracts.find((contract) => contract.id === selectedId) ?? null;
  const detailQuery = useContract(token, selectedId);
  // the list leaves out the signed document, so the single-contract response fills it in
  const selected = listed ? { ...listed, ...(detailQuery.data ?? {}) } : null;
  const invoiceQueries = useContractInvoices(token, selected?.invoiceIds);
  const scheduledAmount = form.milestones.reduce((sum, milestone) => sum + (Number(milestone.amount) || 0), 0);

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
    setSignedFile(null);
    setDialogError('');
  }

  function chooseFile(file) {
    setDialogError('');
    if (!file) { setSignedFile(null); return; }
    if (file.size === 0) { setDialogError('That file is empty. Choose the signed contract again.'); return; }
    if (file.size > MAX_DOCUMENT_BYTES) { setDialogError(`That file is ${fileSize(file.size)}. The limit is ${fileSize(MAX_DOCUMENT_BYTES)}.`); return; }
    setSignedFile(file);
  }

  async function downloadDocument() {
    if (!selected) return;
    setDialogError('');
    try {
      const blob = await contractsApi.downloadSignedDocument(selected.id, token);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = selected.signedContractDocument?.originalFilename || `${selected.code}-signed-contract`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      setDialogError(reason instanceof Error ? reason.message : 'Could not download the signed contract.');
    }
  }

  async function moveTo(status) {
    if (!selected) return;
    setDialogError('');
    try {
      if (status === 'SIGNED' && !selected.signedContractDocId) {
        if (!signedFile) {
          setDialogError('Choose the signed contract file first. A contract is marked signed when its document is uploaded.');
          return;
        }
        await uploadDocument.mutateAsync({ id: selected.id, file: signedFile });
        setSignedFile(null);
        return;
      }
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
            <button type="button" className="btn btn-primary" onClick={openCreate}>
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
            <span><b>{contracts.filter((contract) => contract.signedContractDocId).length}</b><small>signed on file</small></span>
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
                  {scheduledAmount > 0 && (
                    <span className={`contracts-form-total${scheduledAmount > Number(form.agreedPrice || 0) ? ' is-over' : ''}`}>
                      {formatMoney(scheduledAmount)} of {formatMoney(form.agreedPrice || 0)} scheduled
                      {scheduledAmount > Number(form.agreedPrice || 0) && ` — over by ${formatMoney(scheduledAmount - Number(form.agreedPrice || 0))}. You can still save, but check the amounts.`}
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
                      <input type="number" min="1" value={milestone.amount} onChange={setMilestone(index, 'amount')} />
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
                  : contracts.filter((contract) => (filter.test ? filter.test(contract) : contract.status === filter.key)).length;
                const filterClass = filter.key.toLowerCase().replace(/_/g, '-');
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
        const scheduledTotal = selected.milestonePaymentDates.reduce((sum, milestone) => sum + milestoneAmount(milestone), 0);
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
                  <div className="is-wide"><dt><Receipt size={13} aria-hidden="true" />Invoices raised</dt>
                    <dd>
                      {selected.invoiceIds.length === 0 ? '0' : (
                        <ul className="contracts-invoices">
                          {invoiceQueries.map((query, index) => (
                            <li key={selected.invoiceIds[index]}>
                              {query.data
                                ? <><b>{query.data.invoiceNumber}</b><span>{query.data.amount}</span><em className={`contracts-pay is-${String(query.data.status).toLowerCase()}`}>{String(query.data.status).replace(/_/g, ' ').toLowerCase()}</em></>
                                : <span>{query.isError ? 'Invoice unavailable' : 'Loading invoice…'}</span>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </dd></div>
                  <div className="is-wide"><dt><Users size={13} aria-hidden="true" />Assigned staff</dt>
                    <dd>{selected.assignedStaff.length
                      ? <span className="contracts-chips">{selected.assignedStaff.map((name) => <span key={name}>{name}</span>)}</span>
                      : '—'}</dd>
                  </div>
                  <div className="is-wide"><dt><FileSignature size={13} aria-hidden="true" />Signed paperwork</dt>
                    <dd>
                      {selected.signedContractDocId ? (
                        <span className="contracts-doc-file">
                          <span className="contracts-doc is-on">{selected.signedContractDocument?.name ?? 'On file'}</span>
                          {selected.signedContractDocument && (
                            <small>
                              {selected.signedContractDocument.fileSize ? `${fileSize(selected.signedContractDocument.fileSize)} · ` : ''}
                              uploaded {longDate(selected.signedContractDocument.uploadedAt)}
                              {selected.signedBy ? ` · signed by ${selected.signedBy}` : ''}
                            </small>
                          )}
                          <button type="button" className="btn btn-outline btn-sm" onClick={downloadDocument}><Download size={13} />Download</button>
                        </span>
                      ) : <span className="contracts-doc">Not attached yet</span>}
                    </dd>
                  </div>
                </dl>

                <section className="contracts-details__block" aria-label="Payment dates">
                  <h4>Payment dates<span>{selected.milestonePaymentDates.length}</span></h4>
                  {selected.milestonePaymentDates.length === 0 ? (
                    <p className="contracts-details__muted">No payment milestones were set.</p>
                  ) : (
                    <ol className="contracts-timeline">
                      {selected.milestonePaymentDates.map((milestone, index) => (
                        <li key={index}>
                          <i aria-hidden="true" />
                          <span><b>{typeof milestone === 'string' ? milestone : (milestone.label || 'Payment')}</b>
                            <small>{typeof milestone === 'string' ? '' : (milestone.date ? longDate(milestone.date) : '')}</small></span>
                          {milestoneAmount(milestone) > 0 && <em>{formatMoney(milestoneAmount(milestone), selected.currency)}</em>}
                        </li>
                      ))}
                    </ol>
                  )}
                  {selected.milestoneCheck?.overScheduled && (
                    <p className="contracts-warn" role="status"><AlertTriangle size={14} aria-hidden="true" />{selected.milestoneCheck.message || `Milestones exceed the agreed price by ${formatMoney(selected.milestoneCheck.overBy, selected.currency)}.`}</p>
                  )}
                  {scheduledTotal > 0 && (
                    <p className="contracts-details__muted">Scheduled {formatMoney(scheduledTotal, selected.currency)} of {formatMoney(selected.agreedPrice, selected.currency)}.</p>
                  )}
                </section>

                {selected.status === 'DRAFT' && !selected.signedContractDocId && (
                  <div className="tx-field form-field contracts-details__doc">
                    <label className="tx-label" htmlFor="contract-document-file">Signed contract</label>
                    <input
                      id="contract-document-file"
                      type="file"
                      accept={SIGNED_DOCUMENT_TYPES}
                      onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
                    />
                    {signedFile && <small className="live-note"><Upload size={12} aria-hidden="true" /> {signedFile.name} · {fileSize(signedFile.size)}</small>}
                    <small className="live-note">Upload the signed copy (PDF, Word, JPG or PNG). The contract is marked signed as soon as it is uploaded.</small>
                  </div>
                )}

                {dialogError && <p className="tx-field-error" role="alert">{dialogError}</p>}
              </div>

              <footer className="contracts-details__foot">
                <button type="button" className="btn btn-outline" onClick={() => setSelectedId(null)}>Close</button>
                {selected.status === 'DRAFT' && selected.invoiceIds.length === 0 && (
                  <>
                    <button type="button" className="btn btn-outline" onClick={() => openEdit(selected)}>
                      <Pencil size={14} />Edit contract
                    </button>
                    <button type="button" className="btn btn-outline contracts-danger" onClick={removeContract} disabled={deleteContract.isPending}>
                      <Trash2 size={14} />{deleteContract.isPending ? 'Deleting…' : 'Delete contract'}
                    </button>
                  </>
                )}
                {CONTRACT_TRANSITIONS[selected.status].map((status) => {
                  const { label, icon: Icon, className } = TRANSITION_BUTTON[status];
                  return (
                    <button key={status} type="button" className={`btn ${className}`} onClick={() => moveTo(status)} disabled={transitionContract.isPending || uploadDocument.isPending || (status === 'SIGNED' && !selected.signedContractDocId && !signedFile)}>
                      <Icon size={14} />{uploadDocument.isPending && status === 'SIGNED' ? 'Uploading…' : (status === 'SIGNED' && !selected.signedContractDocId ? 'Upload & mark signed' : label)}
                    </button>
                  );
                })}
              </footer>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
