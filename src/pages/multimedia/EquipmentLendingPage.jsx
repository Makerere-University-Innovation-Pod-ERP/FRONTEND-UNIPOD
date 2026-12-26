import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowLeftRight, Check, CheckCircle, Clock, LoaderCircle, Package, Plus, Search, Sparkles, TriangleAlert, X } from 'lucide-react';
import { useApproveEquipmentLoan, useDeclineEquipmentLoan, useEquipmentList, useEquipmentLoans, useRequestEquipmentLoan, useReturnEquipmentLoan } from '@/hooks/useEquipment';
import { AllocationStatusBadge, ErrorBanner, Loading } from './shared';
import '../notifications.css';
import './EquipmentLendingPage.css';
import { PageGuide, PageGuideTrigger, usePageGuide } from '@/components/PageGuide';

const GUIDE_KEY = 'equipment-lending-guide-dismissed';
const GUIDE_STEPS = [
  {
    target: '#lending-hero-actions',
    title: 'Request equipment',
    description: 'Jump back to the equipment register, or request equipment to be taken out. Every checkout needs manager approval first.',
  },
  {
    target: '.equipment-loan-metrics',
    title: 'Watch the numbers',
    description: 'See at a glance how many items are out, waiting for approval or overdue.',
  },
  {
    target: '.equipment-loan-filters',
    title: 'Filter the loans',
    description: 'Switch between loan statuses to focus on what needs your attention.',
  },
  {
    target: '.equipment-lending-page .tx-table-panel',
    title: 'Track every loan',
    description: 'Approve or decline requests and confirm returns from the loan records below.',
  },
];

const todayIso = () => new Date().toISOString().slice(0, 10);
// who the backend lets decide and record returns (EquipmentRoles.MANAGE); requests are open to the same people here
const LOAN_MANAGER_ROLES = [
  'ROLE_ADMINISTRATOR',
  'ROLE_DEPARTMENT_COORDINATOR',
  'ROLE_MULTIMEDIA_OFFICER',
];
const LOAN_FILTERS = [
  { key: 'ALL', label: 'All loans' },
  { key: 'PENDING_APPROVAL', label: 'Pending' },
  { key: 'ACTIVE', label: 'Out' },
  { key: 'OVERDUE', label: 'Overdue' },
  { key: 'RETURNED', label: 'Returned' },
  { key: 'DECLINED', label: 'Declined' },
];
// the shared badge speaks in booking terms
const BADGE_STATUS = { PENDING_APPROVAL: 'PENDING', ACTIVE: 'OUT', RETURNED: 'RETURNED', DECLINED: 'REJECTED', OVERDUE: 'OUT' };

const EMPTY_LOAN_FORM = {
  equipmentId: '',
  quantity: '1',
  borrowerName: '',
  borrowerType: 'Student',
  borrowerContact: '',
  outgoingCondition: '',
  dateOut: todayIso(),
  dateBack: '',
};

const RETURN_CONDITION_LABELS = { WORKING: 'Working', BEING_REPAIRED: 'Needs repair', DAMAGED: 'Damaged' };

function formatDay(value) {
  return value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
}

export function EquipmentLendingPage({ token, roles = [] }) {
  const loansQuery = useEquipmentLoans(token);
  const equipmentQuery = useEquipmentList(token);
  const requestLoan = useRequestEquipmentLoan(token);
  const approveLoan = useApproveEquipmentLoan(token);
  const declineLoanMutation = useDeclineEquipmentLoan(token);
  const returnLoanMutation = useReturnEquipmentLoan(token);
  const canManageLoans = roles.some((role) => LOAN_MANAGER_ROLES.includes(role));

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_LOAN_FORM);
  const [formError, setFormError] = useState('');
  const [declineId, setDeclineId] = useState(null);
  const [declineReason, setDeclineReason] = useState('');
  const [returnId, setReturnId] = useState(null);
  const [returnCondition, setReturnCondition] = useState('WORKING');
  const [returnNotes, setReturnNotes] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [actionError, setActionError] = useState(null);
  const [activeLoanStatus, setActiveLoanStatus] = useState('ALL');
  const [loanSearch, setLoanSearch] = useState('');
  const loanRequestCloseRef = useRef(null);

  const loans = loansQuery.data ?? [];
  // only items that can actually go out: working, and with a unit left
  const lendable = (equipmentQuery.data ?? []).filter((item) => ['AVAILABLE', 'IN_USE', 'LOANED'].includes(item.state) && item.availableQuantity > 0);
  const chosen = lendable.find((item) => item.id === form.equipmentId);

  const outCount = loans.filter((loan) => ['ACTIVE', 'OVERDUE'].includes(loan.status)).length;
  const pendingCount = loans.filter((loan) => loan.status === 'PENDING_APPROVAL').length;
  const overdueCount = loans.filter((loan) => loan.status === 'OVERDUE').length;
  const returnedCount = loans.filter((loan) => loan.status === 'RETURNED').length;
  const filteredLoans = loans.filter((loan) => {
    const matchesStatus = activeLoanStatus === 'ALL' || loan.status === activeLoanStatus;
    const query = loanSearch.trim().toLowerCase();
    const matchesSearch = !query || `${loan.id} ${loan.equipmentName} ${loan.borrowerName}`.toLowerCase().includes(query);
    return matchesStatus && matchesSearch;
  });

  useEffect(() => {
    if (!showForm) return undefined;
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    loanRequestCloseRef.current?.focus();
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setShowForm(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', closeOnEscape);
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [showForm]);

  function onFormChange(field) {
    return (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));
  }

  async function run(action, notice) {
    setActionError(null);
    setActionNotice('');
    try {
      await action();
      setActionNotice(notice);
      return true;
    } catch (reason) {
      setActionError(reason);
      return false;
    }
  }

  async function onSubmitNewLoan(event) {
    event.preventDefault();
    setFormError('');
    const quantity = Number(form.quantity);
    if (!form.equipmentId || !form.borrowerName.trim() || !form.borrowerContact.trim() || !form.dateOut || !form.dateBack) {
      setFormError('Equipment, borrower, contact, date out and return date are required.');
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      setFormError('Enter how many units are being borrowed.');
      return;
    }
    if (chosen && quantity > chosen.availableQuantity) {
      setFormError(`Only ${chosen.availableQuantity} of ${chosen.name} ${chosen.availableQuantity === 1 ? 'is' : 'are'} available.`);
      return;
    }
    if (form.dateBack < form.dateOut) {
      setFormError('The return date cannot be before the date out.');
      return;
    }
    try {
      await requestLoan.mutateAsync({
        equipmentId: form.equipmentId,
        quantity,
        borrowerName: form.borrowerName.trim(),
        borrowerType: form.borrowerType,
        borrowerContact: form.borrowerContact.trim(),
        dateOut: form.dateOut,
        dateBack: form.dateBack,
        ...(form.outgoingCondition.trim() ? { outgoingCondition: form.outgoingCondition.trim() } : {}),
      });
      setActionNotice('Loan request submitted for manager approval.');
      setForm(EMPTY_LOAN_FORM);
      setShowForm(false);
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : 'Could not submit the loan request.');
    }
  }

  async function onDecline(event) {
    event.preventDefault();
    if (!declineReason.trim()) return;
    const ok = await run(
      () => declineLoanMutation.mutateAsync({ id: declineId, reason: declineReason.trim() }),
      'Loan declined.',
    );
    if (ok) {
      setDeclineId(null);
      setDeclineReason('');
    }
  }

  async function onCompleteReturn(event) {
    event.preventDefault();
    const note = returnNotes.trim();
    const ok = await run(
      () => returnLoanMutation.mutateAsync({
        id: returnId,
        condition: `${RETURN_CONDITION_LABELS[returnCondition]}${note ? `: ${note}` : ''}`,
      }),
      'Return recorded.',
    );
    if (ok) {
      setReturnId(null);
      setReturnCondition('WORKING');
      setReturnNotes('');
    }
  }

  const returnLoan = loans.find((loan) => loan.id === returnId);
  const declineLoan = loans.find((loan) => loan.id === declineId);

  const guide = usePageGuide({ storageKey: GUIDE_KEY, steps: GUIDE_STEPS, ready: !loansQuery.isPending });

  return (
    <div className="live-page page-enter equipment-lending-page">
      <PageGuide guide={guide} steps={GUIDE_STEPS} label='Equipment lending' titleId='lending-guide' />
      <section className="inbox-hero equipment-lending-hero" aria-labelledby="equipment-lending-title">
        <div className="inbox-hero-copy">
          <p className="inbox-eyebrow"><Sparkles size={13} aria-hidden="true" /> MULTIMEDIA · EQUIPMENT LOANS</p>
          <h1 id="equipment-lending-title">Take equipment <em>out</em></h1>
          <p className="inbox-hero-description">
            Manage checkout requests, manager approvals and safe returns from one clear lending desk.
          </p>
          <div className="inbox-hero-meta">
            <span><i /> {loans.length} loan records</span>
            <span>Manager approval before checkout</span>
          </div>
          <div className="equipment-lending-hero-actions" id="lending-hero-actions">
            <PageGuideTrigger guide={guide} />
            <Link className="btn btn-outline" to="/multimedia/equipment"><ArrowLeft size={14} />Equipment register</Link>
            {canManageLoans && (
              <button type="button" className="btn btn-primary" onClick={() => { setFormError(''); setShowForm(true); }}>
                <Plus size={15} />Request equipment loan
              </button>
            )}
          </div>
        </div>
        <div className="inbox-hero-art" aria-hidden="true">
          <div className="inbox-orbit inbox-orbit-one" />
          <div className="inbox-orbit inbox-orbit-two" />
          <div className="equipment-lending-hero-mark"><Package size={35} strokeWidth={1.5} /></div>
          <div className="inbox-float-card equipment-lending-hero-float">
            <span className="inbox-float-icon"><TriangleAlert size={14} /></span>
            <span><b>{overdueCount}</b><small>overdue returns</small></span>
          </div>
          <span className="inbox-spark inbox-spark-one">✦</span>
          <span className="inbox-spark inbox-spark-two">✧</span>
        </div>
      </section>

      <ErrorBanner error={loansQuery.error || equipmentQuery.error || actionError} fallback="Could not complete this equipment loan action." />
      {actionNotice && <p className="tx-success equipment-lending-notice">{actionNotice}</p>}

      <section className="live-metrics tx-metrics equipment-loan-metrics" aria-label="Equipment lending KPI metrics">
        <article className="live-metric equipment-loan-metric equipment-loan-metric--out">
          <span className="equipment-loan-metric-icon"><ArrowLeftRight size={17} /></span>
          <div><p>OUT ON LOAN</p><strong>{outCount}</strong><small>Currently checked out</small></div>
        </article>
        <article className="live-metric equipment-loan-metric equipment-loan-metric--pending">
          <span className="equipment-loan-metric-icon"><Clock size={17} /></span>
          <div><p>PENDING APPROVAL</p><strong>{pendingCount}</strong><small>Awaiting manager review</small></div>
        </article>
        <article className="live-metric equipment-loan-metric equipment-loan-metric--overdue">
          <span className="equipment-loan-metric-icon"><TriangleAlert size={17} /></span>
          <div><p>OVERDUE RETURNS</p><strong>{overdueCount}</strong><small>Past expected return date</small></div>
        </article>
        <article className="live-metric equipment-loan-metric equipment-loan-metric--returned">
          <span className="equipment-loan-metric-icon"><CheckCircle size={17} /></span>
          <div><p>RETURNED</p><strong>{returnedCount}</strong><small>Completed loan records</small></div>
        </article>
      </section>

      {returnLoan && canManageLoans && (
        <section className="live-panel tx-narrow equipment-loan-form-panel">
          <h3 className="tx-panel-title">Record return: {returnLoan.equipmentName} ({returnLoan.id})</h3>
          <form className="tx-form" onSubmit={onCompleteReturn}>
            <div className="form-field">
              <label htmlFor="eq-return-condition">Condition on return*</label>
              <select id="eq-return-condition" value={returnCondition} onChange={(event) => setReturnCondition(event.target.value)}>
                {Object.entries(RETURN_CONDITION_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="eq-return-notes">Condition note</label>
              <textarea id="eq-return-notes" rows={3} value={returnNotes} onChange={(event) => setReturnNotes(event.target.value)} placeholder="e.g. All accessories returned, lens cap missing." />
            </div>
            <div className="tx-actions">
              <button type="submit" className="btn btn-primary" disabled={returnLoanMutation.isPending}>
                {returnLoanMutation.isPending ? <LoaderCircle className="spin" size={15} /> : <CheckCircle size={15} />}Confirm return
              </button>
              <button type="button" className="btn btn-outline" onClick={() => setReturnId(null)}>Cancel</button>
            </div>
          </form>
        </section>
      )}

      {declineLoan && canManageLoans && (
        <section className="live-panel tx-narrow equipment-loan-form-panel">
          <h3 className="tx-panel-title">Decline loan: {declineLoan.equipmentName} ({declineLoan.id})</h3>
          <form className="tx-form" onSubmit={onDecline}>
            <div className="form-field">
              <label htmlFor="eq-decline-reason">Reason*</label>
              <textarea id="eq-decline-reason" required rows={2} value={declineReason} onChange={(event) => setDeclineReason(event.target.value)} />
            </div>
            <div className="tx-actions">
              <button type="submit" className="btn btn-primary" disabled={!declineReason.trim() || declineLoanMutation.isPending}>Decline loan</button>
              <button type="button" className="btn btn-outline" onClick={() => setDeclineId(null)}>Cancel</button>
            </div>
          </form>
        </section>
      )}

      {showForm && canManageLoans && (
        <div
          className="equipment-loan-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="equipment-loan-modal-title"
          aria-describedby="equipment-loan-modal-description"
          onClick={() => setShowForm(false)}
        >
          <section className="equipment-loan-modal" onClick={(event) => event.stopPropagation()}>
            <div className="equipment-loan-modal-heading">
              <div>
                <p className="eyebrow">NEW CHECKOUT REQUEST</p>
                <h2 id="equipment-loan-modal-title">Request equipment loan</h2>
                <p id="equipment-loan-modal-description">Provide the item, borrower and expected return date for manager approval.</p>
              </div>
              <button
                ref={loanRequestCloseRef}
                type="button"
                className="equipment-loan-modal-close"
                aria-label="Close equipment loan request"
                onClick={() => setShowForm(false)}
              >
                <X size={17} />
              </button>
            </div>
            <form className="tx-form equipment-loan-modal-form" onSubmit={onSubmitNewLoan}>
            <div className="form-grid">
              <label className="form-field">Equipment*
                <select required value={form.equipmentId} onChange={onFormChange('equipmentId')}>
                  <option value="" disabled>{equipmentQuery.isPending ? 'Loading…' : 'Choose the item to lend'}</option>
                  {lendable.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.availableQuantity} available)</option>)}
                </select>
              </label>
              <label className="form-field">Quantity*
                <input type="number" min="1" max={chosen?.availableQuantity ?? undefined} required value={form.quantity} onChange={onFormChange('quantity')} />
              </label>
              <label className="form-field">Borrower type
                <select value={form.borrowerType} onChange={onFormChange('borrowerType')}>
                  <option value="Student">Student</option>
                  <option value="Multimedia staff">Multimedia staff</option>
                  <option value="Partner organisation">Partner organisation</option>
                </select>
              </label>
              <label className="form-field">Borrower name*
                <input required value={form.borrowerName} onChange={onFormChange('borrowerName')} placeholder="e.g. Kato Ivan (22/U/1042)" />
              </label>
              <label className="form-field">Contact*
                <input required value={form.borrowerContact} onChange={onFormChange('borrowerContact')} placeholder="0772-XXXXXX or name@mak.ac.ug" />
              </label>
              <label className="form-field">Condition going out
                <input value={form.outgoingCondition} onChange={onFormChange('outgoingCondition')} placeholder="e.g. Good, lens cap included" />
              </label>
              <label className="form-field">Date out*
                <input type="date" required min={todayIso()} value={form.dateOut} onChange={onFormChange('dateOut')} />
              </label>
              <label className="form-field">Expected return date*
                <input type="date" required min={form.dateOut || todayIso()} value={form.dateBack} onChange={onFormChange('dateBack')} />
              </label>
            </div>
            {formError && <p className="tx-field-error" role="alert">{formError}</p>}
            <div className="tx-actions">
              <button type="submit" className="btn btn-primary" disabled={requestLoan.isPending}>
                {requestLoan.isPending ? <LoaderCircle className="spin" size={15} /> : null}Submit for approval
              </button>
              <button type="button" className="btn btn-outline" onClick={() => { setForm(EMPTY_LOAN_FORM); setShowForm(false); }}>Cancel</button>
            </div>
            </form>
          </section>
        </div>
      )}

      <section className="live-panel tx-table-panel">
        <div className="equipment-loans-heading">
          <div className="equipment-loans-heading-copy">
            <p className="eyebrow">CHECKOUT ACTIVITY</p>
            <h2>Active & historical loans</h2>
            <p className="equipment-loans-description">Review request status, loan periods and return conditions.</p>
            {!canManageLoans && (
              <p className="field-note equipment-loans-role-note">Loan requests, approvals and returns are handled by the Multimedia officer, coordinators and administrators.</p>
            )}
          </div>
          <span className="equipment-loans-count">{filteredLoans.length} of {loans.length} loans</span>
        </div>
        {loansQuery.isPending ? (
          <Loading label="Loading equipment loans…" variant="table" />
        ) : (
          <>
            <div className="equipment-loans-toolbar">
              <div className="equipment-loan-filters" role="group" aria-label="Filter loans by status">
                {LOAN_FILTERS.map((filter) => {
                  const count = filter.key === 'ALL'
                    ? loans.length
                    : loans.filter((loan) => loan.status === filter.key).length;
                  return (
                    <button
                      key={filter.key}
                      type="button"
                      className={`equipment-loan-filter equipment-loan-filter--${filter.key.toLowerCase()} ${activeLoanStatus === filter.key ? 'is-active' : ''}`}
                      aria-pressed={activeLoanStatus === filter.key}
                      onClick={() => setActiveLoanStatus(filter.key)}
                    >
                      <span>{filter.label}</span><b>{count}</b>
                    </button>
                  );
                })}
              </div>
              <label className="equipment-loan-search">
                <Search size={15} aria-hidden="true" />
                <span className="sr-only">Search loans</span>
                <input type="search" value={loanSearch} onChange={(event) => setLoanSearch(event.target.value)} placeholder="Search reference, item or borrower" />
              </label>
            </div>
            <div className="equipment-loans-table-wrap">
            <table className="equipment-loans-table" aria-label="Equipment loan records">
              <thead>
                <tr>
                  <th scope="col">Loan ref</th>
                  <th scope="col">Equipment</th>
                  <th scope="col">Borrower</th>
                  <th scope="col">Loan period</th>
                  <th scope="col">Condition</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredLoans.map((loan) => {
                  const overdue = loan.status === 'OVERDUE';
                  const isOut = loan.status === 'ACTIVE' || overdue;
                  return (
                    <tr key={loan.id} data-testid={`loan-row-${loan.id}`} className={overdue ? 'tx-attention' : ''}>
                      <td className="tx-mono">{loan.id}</td>
                      <td><b className="tx-strong">{loan.equipmentName || '—'}</b>{loan.quantity > 1 ? <small> × {loan.quantity}</small> : null}</td>
                      <td>{loan.borrowerName || '—'}<small> {[loan.borrowerType, loan.borrowerContact].filter(Boolean).join(' · ')}</small></td>
                      <td>{formatDay(loan.dateOut)} → {formatDay(loan.dateBack)}</td>
                      <td>
                        {loan.outgoingCondition ? `Out: ${loan.outgoingCondition}` : '—'}
                        {loan.incomingCondition ? ` · Back: ${loan.incomingCondition}` : ''}
                      </td>
                      <td><AllocationStatusBadge status={BADGE_STATUS[loan.status] ?? loan.status} overdue={overdue} /></td>
                      <td>
                        {loan.status === 'PENDING_APPROVAL' && (canManageLoans ? (
                          <div className="tx-actions">
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              disabled={approveLoan.isPending}
                              onClick={() => run(() => approveLoan.mutateAsync({ id: loan.id }), `Loan ${loan.id} approved — item is now out.`)}
                            >
                              <Check size={14} />Approve
                            </button>
                            <button type="button" className="btn btn-sm btn-outline" onClick={() => { setDeclineId(loan.id); setDeclineReason(''); }}><X size={14} />Decline</button>
                          </div>
                        ) : <span className="live-note">Awaiting manager review</span>)}
                        {isOut && (canManageLoans ? (
                          <button type="button" className="btn btn-sm btn-outline" onClick={() => setReturnId(loan.id)}><CheckCircle size={14} />Mark returned</button>
                        ) : <span className="live-note">On loan</span>)}
                        {loan.status === 'DECLINED' && <span className="live-note">Declined</span>}
                        {loan.status === 'RETURNED' && <span className="live-note">Closed</span>}
                      </td>
                    </tr>
                  );
                })}
                {filteredLoans.length === 0 && !loansQuery.error && (
                  <tr><td colSpan={7} className="equipment-loans-empty">
                    {loans.length === 0 ? 'No loan records yet.' : 'No loans match these filters.'}
                  </td></tr>
                )}
              </tbody>
            </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
