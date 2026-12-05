import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Ban, CalendarDays, CheckCircle2, FileSignature, Pencil, Play, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import { useContracts, useCreateContract, useDeleteContract, useTransitionContract, useUpdateContract } from '@/hooks/useContracts';
import { CONTRACT_TRANSITIONS } from '@/services/contracts';
import { ContractStatusBadge, ErrorBanner, Loading } from './shared';
import '../notifications.css';
import './ContractsPage.css';

const EMPTY_MILESTONE = { label: '', date: '', amount: '' };
const EMPTY_FORM = { client: '', eventName: '', eventDate: '', venue: '', agreedPrice: '', assignedStaff: '', milestones: [] };
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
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

function milestoneText(milestone) {
  if (typeof milestone === 'string') return milestone;
  return [milestone.label, milestone.date, milestone.amount ? formatMoney(milestone.amount) : null].filter(Boolean).join(' · ');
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
  const [documentId, setDocumentId] = useState('');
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
    setDocumentId(contract.signedContractDocId ?? '');
    setDialogError('');
  }

  async function moveTo(status) {
    if (!selected) return;
    setDialogError('');
    const docId = documentId.trim();
    if (status === 'SIGNED' && !selected.signedContractDocId && !UUID_PATTERN.test(docId)) {
      setDialogError('Enter the ID of the uploaded signed contract document before marking it signed.');
      return;
    }
    try {
      await transitionContract.mutateAsync({
        id: selected.id,
        status,
        signedContractDocId: status === 'SIGNED' && docId !== selected.signedContractDocId ? docId : undefined,
      });
    } catch (reason) {
      setDialogError(reason instanceof Error ? reason.message : 'Could not update this contract.');
    }
  }

  return (
    <div className="live-page page-enter contracts-page">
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
          <div className="contracts-hero-actions">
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
              <div className="form-grid">
                <label className="form-field">Client*
                  <input required value={form.client} onChange={set('client')} />
                </label>
                <label className="form-field">Event*
                  <input required value={form.eventName} onChange={set('eventName')} />
                </label>
                <label className="form-field">Event date*
                  <input type="date" required value={form.eventDate} onChange={set('eventDate')} />
                </label>
                <label className="form-field">Place
                  <input value={form.venue} onChange={set('venue')} />
                </label>
                <label className="form-field">Agreed price (UGX)*
                  <input type="number" min="1" required value={form.agreedPrice} onChange={set('agreedPrice')} />
                </label>
                <label className="form-field">Assigned staff (comma separated)
                  <input value={form.assignedStaff} onChange={set('assignedStaff')} placeholder="e.g. Katia Birungi, Daniel Kato" />
                </label>
              </div>

              <div className="tx-field form-field">
                <span className="tx-label">Payment dates</span>
                {form.milestones.map((milestone, index) => (
                  <div key={index} className="form-grid" data-testid={`milestone-${index}`}>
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
                      className="btn btn-sm btn-outline"
                      aria-label={`Remove payment ${index + 1}`}
                      onClick={() => setForm((prev) => ({ ...prev, milestones: prev.milestones.filter((_, i) => i !== index) }))}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => setForm((prev) => ({ ...prev, milestones: [...prev.milestones, EMPTY_MILESTONE] }))}
                >
                  <Plus size={14} />Add payment date
                </button>
              </div>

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
        <section className="contracts-register" aria-label="Event-coverage contract register">
          <div className="contracts-register-heading">
            <div>
              <p className="eyebrow">CONTRACT WORKSPACE</p>
              <h2>Contract register</h2>
              <p>Track every engagement from draft through completed coverage.</p>
            </div>
            <span className="contracts-result-count">{filteredContracts.length} of {contracts.length} contracts</span>
          </div>
          <div className="contracts-table-toolbar">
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
                {filteredContracts.map((contract) => (
                  <tr
                    key={contract.id}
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
                    <td><span className="contract-code">{contract.code}<small>Open details <ArrowUpRight size={11} aria-hidden="true" /></small></span></td>
                    <td><b className="contract-client">{contract.client}</b></td>
                    <td><span className="contract-event">{contract.eventName}<small>{contract.venue || 'Venue not set'}</small></span></td>
                    <td className="contract-date">{contract.eventDate}</td>
                    <td className="contract-price">{formatMoney(contract.agreedPrice, contract.currency)}</td>
                    <td><span className="contract-payment-count">{contract.milestonePaymentDates.length} milestone{contract.milestonePaymentDates.length === 1 ? '' : 's'}</span></td>
                    <td><ContractStatusBadge status={contract.status} /></td>
                  </tr>
                ))}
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

      {selected && (
        <div role="dialog" aria-modal="true" className="ops-modal-overlay" onClick={() => setSelectedId(null)}>
          <div className="ops-modal" onClick={(event) => event.stopPropagation()}>
            <div className="ops-modal-head">
              <div>
                <span className="ops-modal-eyebrow">Event-Coverage Contract · {selected.code}</span>
                <h3>{selected.eventName}</h3>
              </div>
              <button type="button" onClick={() => setSelectedId(null)} className="ops-modal-close" aria-label="Close">
                <X size={16} />
              </button>
            </div>

            <div className="ops-modal-facts">
              <div className="ops-modal-fact"><span><strong>Client:</strong> {selected.client}</span></div>
              <div className="ops-modal-fact"><span><strong>Date & place:</strong> {selected.eventDate} · {selected.venue || '—'}</span></div>
              <div className="ops-modal-fact"><span><strong>Agreed price:</strong> {formatMoney(selected.agreedPrice, selected.currency)}</span></div>
              <div className="ops-modal-fact"><span><strong>Payment dates:</strong> {selected.milestonePaymentDates.length ? selected.milestonePaymentDates.map(milestoneText).join('; ') : '—'}</span></div>
              <div className="ops-modal-fact"><span><strong>Assigned staff:</strong> {selected.assignedStaff.length ? selected.assignedStaff.join(', ') : '—'}</span></div>
              <div className="ops-modal-fact"><span><strong>Signed paperwork:</strong> {selected.signedContractDocId ? 'On file' : 'Not attached yet'}</span></div>
              <div className="ops-modal-fact"><span><strong>Invoices raised:</strong> {selected.invoiceIds.length}</span></div>
              <div className="ops-modal-fact"><span><strong>Status:</strong> <ContractStatusBadge status={selected.status} /></span></div>
            </div>

            {selected.status === 'DRAFT' && !selected.signedContractDocId && (
              <div className="tx-field form-field">
                <label className="tx-label" htmlFor="contract-document-id">Signed contract document ID</label>
                <input
                  id="contract-document-id"
                  value={documentId}
                  onChange={(event) => setDocumentId(event.target.value)}
                  placeholder="ID of the uploaded signed contract"
                />
                <small className="live-note">The backend requires an uploaded signed contract before the contract can be marked signed.</small>
              </div>
            )}

            {dialogError && <p className="tx-field-error" role="alert">{dialogError}</p>}

            <div className="ops-modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setSelectedId(null)}>Close</button>
              {selected.status === 'DRAFT' && selected.invoiceIds.length === 0 && (
                <>
                  <button type="button" className="btn btn-outline" onClick={() => openEdit(selected)}>
                    <Pencil size={14} />Edit contract
                  </button>
                  <button type="button" className="btn btn-outline" onClick={removeContract} disabled={deleteContract.isPending}>
                    <Trash2 size={14} />{deleteContract.isPending ? 'Deleting…' : 'Delete contract'}
                  </button>
                </>
              )}
              {CONTRACT_TRANSITIONS[selected.status].map((status) => {
                const { label, icon: Icon, className } = TRANSITION_BUTTON[status];
                return (
                  <button key={status} type="button" className={`btn ${className}`} onClick={() => moveTo(status)} disabled={transitionContract.isPending}>
                    <Icon size={14} />{label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
