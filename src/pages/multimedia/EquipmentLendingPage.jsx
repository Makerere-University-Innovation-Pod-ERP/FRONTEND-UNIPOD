import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowLeftRight, Check, CheckCircle, Clock, LoaderCircle, Package, Plus, Search, Sparkles, TriangleAlert, X } from 'lucide-react';
import { useBookings, useCreateBooking, useDecideAllocation, useFacilities, useReturnAllocation } from '@/hooks/useBookings';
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
const LOAN_MANAGER_ROLES = [
  'ROLE_ADMINISTRATOR',
  'ROLE_INNOVATION_COORDINATOR',
  'ROLE_DEPARTMENT_COORDINATOR',
  'ROLE_SECTOR_OFFICER',
];
const LOAN_FILTERS = [
  { key: 'ALL', label: 'All loans' },
  { key: 'PENDING', label: 'Pending' },
  { key: 'OUT', label: 'Out' },
  { key: 'RETURNED', label: 'Returned' },
  { key: 'REJECTED', label: 'Declined' },
];

const EMPTY_LOAN_FORM = {
  facilityId: '',
  equipmentName: '',
  borrowerName: '',
  borrowerType: 'Student',
  borrowerContact: '',
  reason: '',
  dateOut: todayIso(),
  dateBack: '',
};

const RETURN_CONDITION_LABELS = { WORKING: 'Working', BEING_REPAIRED: 'Needs repair', DAMAGED: 'Damaged' };

function formatDay(value) {
  return value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
}

function isOverdue(loan) {
  return loan.status === 'OUT' && new Date(loan.endsAt) < new Date();
}

export function EquipmentLendingPage({ token, roles = [] }) {
  const bookingsQuery = useBookings(token);
  const facilitiesQuery = useFacilities(token);
  const createBooking = useCreateBooking(token);
  const decideAllocation = useDecideAllocation(token);
  const returnAllocation = useReturnAllocation(token);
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

  const loans = (bookingsQuery.data ?? []).filter((booking) => booking.isEquipmentRequest);
  const facilities = facilitiesQuery.data ?? [];
  const bookableFacilities = facilities.filter((facility) => facility.status !== 'MAINTENANCE');

  const outCount = loans.filter((loan) => loan.status === 'OUT').length;
  const pendingCount = loans.filter((loan) => loan.status === 'PENDING').length;
  const overdueCount = loans.filter(isOverdue).length;
  const returnedCount = loans.filter((loan) => loan.status === 'RETURNED').length;
  const filteredLoans = loans.filter((loan) => {
    const matchesStatus = activeLoanStatus === 'ALL' || loan.status === activeLoanStatus;
    const query = loanSearch.trim().toLowerCase();
    const matchesSearch = !query || `${loan.reference} ${loan.equipmentName} ${loan.operator} ${loan.facilityName}`.toLowerCase().includes(query);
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
    if (!form.facilityId || !form.equipmentName.trim() || !form.borrowerName.trim() || !form.dateOut || !form.dateBack) {
      setFormError('Location, equipment, borrower, date out and return date are required.');
      return;
    }
    if (form.dateBack < form.dateOut) {
      setFormError('The return date cannot be before the date out.');
      return;
    }
    try {
      await createBooking.mutateAsync({
        facilityId: form.facilityId,
        requestType: 'EQUIPMENT',
        isEquipmentRequest: true,
        equipmentName: form.equipmentName.trim(),
        purpose: form.reason.trim() || `Equipment loan for ${form.borrowerName.trim()}`,
        purposeDetail: `Borrower: ${form.borrowerName.trim()} (${form.borrowerType})${form.borrowerContact.trim() ? ` · Contact: ${form.borrowerContact.trim()}` : ''}`,
        operator: form.borrowerName.trim(),
        attendees: 1,
        startsAt: new Date(`${form.dateOut}T08:00:00`).toISOString(),
        endsAt: new Date(`${form.dateBack}T18:00:00`).toISOString(),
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
      () => decideAllocation.mutateAsync({ id: declineId, decision: 'DECLINED', note: declineReason.trim() }),
      'Loan declined.',
    );
    if (ok) {
      setDeclineId(null);
      setDeclineReason('');
    }
  }

  async function onCompleteReturn(event) {
    event.preventDefault();
    const ok = await run(
      () => returnAllocation.mutateAsync({
        id: returnId,
        returnedAt: new Date().toISOString(),
        condition: returnCondition,
        notes: returnNotes.trim(),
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

  const guide = usePageGuide({ storageKey: GUIDE_KEY, steps: GUIDE_STEPS, ready: !bookingsQuery.isPending });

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

      <ErrorBanner error={bookingsQuery.error || facilitiesQuery.error || actionError} fallback="Could not complete this equipment loan action." />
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
          <h3 className="tx-panel-title">Record return: {returnLoan.equipmentName} ({returnLoan.reference})</h3>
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
              <button type="submit" className="btn btn-primary" disabled={returnAllocation.isPending}>
                {returnAllocation.isPending ? <LoaderCircle className="spin" size={15} /> : <CheckCircle size={15} />}Confirm return
              </button>
              <button type="button" className="btn btn-outline" onClick={() => setReturnId(null)}>Cancel</button>
            </div>
          </form>
        </section>
      )}

      {declineLoan && canManageLoans && (
        <section className="live-panel tx-narrow equipment-loan-form-panel">
          <h3 className="tx-panel-title">Decline loan: {declineLoan.equipmentName} ({declineLoan.reference})</h3>
          <form className="tx-form" onSubmit={onDecline}>
            <div className="form-field">
              <label htmlFor="eq-decline-reason">Reason*</label>
              <textarea id="eq-decline-reason" required rows={2} value={declineReason} onChange={(event) => setDeclineReason(event.target.value)} />
            </div>
            <div className="tx-actions">
              <button type="submit" className="btn btn-primary" disabled={!declineReason.trim() || decideAllocation.isPending}>Decline loan</button>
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
              <label className="form-field">Kept at (studio / facility)*
                <select required value={form.facilityId} onChange={onFormChange('facilityId')}>
                  <option value="" disabled>{facilitiesQuery.isPending ? 'Loading…' : 'Choose where the item is kept'}</option>
                  {bookableFacilities.map((facility) => <option key={facility.id} value={facility.id}>{facility.name}</option>)}
                </select>
              </label>
              <label className="form-field">Equipment*
                <input required value={form.equipmentName} onChange={onFormChange('equipmentName')} placeholder="e.g. Canon R6 camera kit" />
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
              <label className="form-field">Contact
                <input value={form.borrowerContact} onChange={onFormChange('borrowerContact')} placeholder="0772-XXXXXX or name@mak.ac.ug" />
              </label>
              <label className="form-field">Reason
                <input value={form.reason} onChange={onFormChange('reason')} placeholder="e.g. Event coverage at Main Hall" />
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
              <button type="submit" className="btn btn-primary" disabled={createBooking.isPending}>
                {createBooking.isPending ? <LoaderCircle className="spin" size={15} /> : null}Submit for approval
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
              <p className="field-note equipment-loans-role-note">Loan requests, approvals and returns are handled by coordinators and administrators.</p>
            )}
          </div>
          <span className="equipment-loans-count">{filteredLoans.length} of {loans.length} loans</span>
        </div>
        {bookingsQuery.isPending ? (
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
                  const overdue = isOverdue(loan);
                  return (
                    <tr key={loan.id} data-testid={`loan-row-${loan.id}`} className={overdue ? 'tx-attention' : ''}>
                      <td className="tx-mono">{loan.reference}</td>
                      <td><b className="tx-strong">{loan.equipmentName || '—'}</b> <small>{loan.facilityName}</small></td>
                      <td>{loan.operator || '—'}{loan.purposeDetail ? <small> {loan.purposeDetail}</small> : null}</td>
                      <td>{formatDay(loan.startsAt)} → {formatDay(loan.endsAt)}</td>
                      <td>
                        {loan.conditionOut ? `Out: ${RETURN_CONDITION_LABELS[loan.conditionOut] ?? loan.conditionOut}` : '—'}
                        {loan.conditionReturned ? ` · Back: ${RETURN_CONDITION_LABELS[loan.conditionReturned] ?? loan.conditionReturned}` : ''}
                      </td>
                      <td><AllocationStatusBadge status={loan.status} overdue={overdue} /></td>
                      <td>
                        {loan.status === 'PENDING' && (canManageLoans ? (
                          <div className="tx-actions">
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              disabled={decideAllocation.isPending}
                              onClick={() => run(() => decideAllocation.mutateAsync({ id: loan.id, decision: 'APPROVED', note: 'Approved for checkout.' }), `Loan ${loan.reference} approved — item is now out.`)}
                            >
                              <Check size={14} />Approve
                            </button>
                            <button type="button" className="btn btn-sm btn-outline" onClick={() => { setDeclineId(loan.id); setDeclineReason(''); }}><X size={14} />Decline</button>
                          </div>
                        ) : <span className="live-note">Awaiting manager review</span>)}
                        {loan.status === 'OUT' && (canManageLoans ? (
                          <button type="button" className="btn btn-sm btn-outline" onClick={() => setReturnId(loan.id)}><CheckCircle size={14} />Mark returned</button>
                        ) : <span className="live-note">On loan</span>)}
                        {loan.status === 'REJECTED' && <span className="live-note">{loan.rejectionReason || 'Declined'}</span>}
                        {loan.status === 'RETURNED' && <span className="live-note">Closed</span>}
                      </td>
                    </tr>
                  );
                })}
                {filteredLoans.length === 0 && !bookingsQuery.error && (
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
