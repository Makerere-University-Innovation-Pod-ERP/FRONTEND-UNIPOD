import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  Receipt,
  Clock,
  CheckCircle,
  FileText,
  X,
  Check,
  AlertCircle,
  Download,
  DollarSign,
  RefreshCw,
  Sparkles,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  useInvoicesOverview,
  useVerifyInvoice,
  useRejectInvoice,
  useReleaseReceipt,
  useDownloadPaymentProof,
  useDownloadInvoiceReceipt,
  useCreatePriceListItem,
  useRetirePriceListItem,
  useUpdatePriceListItem,
} from '@/hooks/useInvoices';
import { useTrainingDepartments } from '@/hooks/useTraining';
import { PageGuide, PageGuideTrigger, usePageGuide } from '@/components/PageGuide';
import { invoicesApi } from '@/services/invoices';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import '../notifications.css';
import './PriceListsInvoicesPage.css';

const INVOICES_GUIDE_KEY = 'finance-invoices-guide-dismissed';
const INVOICES_GUIDE_STEPS = [
  {
    target: '#invoices-hero-actions',
    title: 'Refresh data or open this guide',
    description: 'Use Refresh to load the latest finance information, or reopen this walkthrough any time with How to use this page.',
  },
  {
    target: '#finance-summary-metrics',
    title: 'Read the finance snapshot',
    description: 'Track invoice volume, payment evidence awaiting review, receipted payments, and outstanding or collected income.',
  },
  {
    target: '#finance-price-list',
    title: 'Check authorised service rates',
    description: 'Review the published rates and select a service to see its billing unit and full rate details.',
  },
  {
    target: '#finance-invoice-queue',
    title: 'Review payments and issue receipts',
    description: 'Select an invoice to review its details and payment proof. Verify eligible payments, reject proof with a reason, and release a receipt after verification.',
  },
];
const INVOICES_GUIDE_LOADING_STEPS = INVOICES_GUIDE_STEPS.slice(0, 1);

const PRICE_UNIT_OPTIONS = [
  ['PER_SESSION', 'Per session'],
  ['PER_ITEM', 'Per item'],
  ['PER_HOUR', 'Per hour'],
  ['PER_DAY', 'Per day'],
];

const emptyPriceForm = {
  departmentId: '',
  service: '',
  unit: 'PER_SESSION',
  priceUgx: '',
  effectiveFrom: '',
};

function downloadBlob(file, filename) {
  const downloadUrl = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0);
}

/**
 * Finance Officer - Price Lists & Invoices
 * Allows viewing authorised service rates, reviewing invoice payment evidence,
 * verifying client bank payments, and issuing official gated receipts.
 */
const METRIC_ICONS = { Receipt, Clock, CheckCircle, FileText, AlertCircle, DollarSign };
const METRIC_TONES = ['green', 'amber', 'blue', 'rose'];

export function PriceListsInvoicesPage({ token, onUnauthorized }) {
  const [searchParams] = useSearchParams();
  const { data: overview, isLoading, error, refetch, isFetching } = useInvoicesOverview(token);
  const verifyMutation = useVerifyInvoice(token);
  const rejectMutation = useRejectInvoice(token);
  const receiptMutation = useReleaseReceipt(token);
  const proofDownloadMutation = useDownloadPaymentProof(token);
  const receiptDownloadMutation = useDownloadInvoiceReceipt(token);
  const { data: departments = [] } = useTrainingDepartments(token);
  const createPriceItemMutation = useCreatePriceListItem(token);
  const retirePriceItemMutation = useRetirePriceListItem(token);
  const updatePriceItemMutation = useUpdatePriceListItem(token);
  const [editingPriceItem, setEditingPriceItem] = useState(null);

  // Modal states
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [invoiceToVerify, setInvoiceToVerify] = useState(null);
  const [selectedPriceItem, setSelectedPriceItem] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [showPriceForm, setShowPriceForm] = useState(false);
  const [priceForm, setPriceForm] = useState(emptyPriceForm);
  const [priceFormError, setPriceFormError] = useState('');
  const [priceActionError, setPriceActionError] = useState('');
  const priceItemTriggerRef = useRef(null);
  const priceItemCloseButtonRef = useRef(null);
  const linkedInvoiceId = searchParams.get('invoice');
  const listedLinkedInvoice = overview?.invoices.find((item) => item.id === linkedInvoiceId);
  const deepLinkedInvoiceQuery = useQuery({
    queryKey: ['finance', 'invoice', linkedInvoiceId],
    queryFn: ({ signal }) => invoicesApi.getInvoice(linkedInvoiceId, token, signal),
    enabled: Boolean(overview && linkedInvoiceId && !listedLinkedInvoice),
    retry: false,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (error?.status === 401 || deepLinkedInvoiceQuery.error?.status === 401) onUnauthorized?.();
  }, [deepLinkedInvoiceQuery.error, error, onUnauthorized]);

  useEffect(() => {
    if (!linkedInvoiceId || !overview) return;
    const invoice = listedLinkedInvoice ?? deepLinkedInvoiceQuery.data;
    if (invoice) setSelectedInvoice(invoice);
  }, [deepLinkedInvoiceQuery.data, linkedInvoiceId, listedLinkedInvoice, overview]);

  const {
    eyebrow = 'FINANCE',
    subtitle = 'Authorised service charges, verification queue and receipts.',
    metrics = [],
    priceList = [],
    invoices = [],
  } = overview || {};
  const guideSteps = overview ? INVOICES_GUIDE_STEPS : INVOICES_GUIDE_LOADING_STEPS;
  const guide = usePageGuide({
    storageKey: INVOICES_GUIDE_KEY,
    steps: guideSteps,
    ready: Boolean(overview),
  });
  const totalInvoiceCount = overview
    ? metrics.find((metric) => metric.label === 'TOTAL INVOICES')?.value ?? invoices.length
    : null;

  useEffect(() => {
    if (!selectedPriceItem) return undefined;

    const dialog = document.querySelector('.invoices-price-dialog');
    const trigger = priceItemTriggerRef.current;
    const focusableElements = dialog?.querySelectorAll('button:not(:disabled)') ?? [];
    const firstFocusableElement = focusableElements[0];
    const lastFocusableElement = focusableElements[focusableElements.length - 1];
    priceItemCloseButtonRef.current?.focus();

    function handlePriceDialogKeyDown(event) {
      if (event.key === 'Escape') {
        setSelectedPriceItem(null);
      }

      if (event.key !== 'Tab' || focusableElements.length === 0) return;
      if (event.shiftKey && document.activeElement === firstFocusableElement) {
        event.preventDefault();
        lastFocusableElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastFocusableElement) {
        event.preventDefault();
        firstFocusableElement.focus();
      }
    }

    document.addEventListener('keydown', handlePriceDialogKeyDown);
    return () => {
      document.removeEventListener('keydown', handlePriceDialogKeyDown);
      trigger?.focus();
    };
  }, [selectedPriceItem]);

  const setPriceField = (field) => (event) => {
    setPriceForm((current) => ({ ...current, [field]: event.target.value }));
  };

  const handleCreatePriceItem = async (event) => {
    event.preventDefault();
    setPriceFormError('');
    const service = priceForm.service.trim();
    const priceUgx = Number(priceForm.priceUgx);
    if (!priceForm.departmentId || !service || priceForm.priceUgx === '' || !Number.isInteger(priceUgx) || priceUgx < 0) {
      setPriceFormError('Choose a department, name the service and enter a whole-number price.');
      return;
    }
    try {
      if (editingPriceItem) {
        await updatePriceItemMutation.mutateAsync({
          id: editingPriceItem.id,
          service,
          unit: priceForm.unit,
          priceUgx,
          ...(priceForm.effectiveFrom ? { effectiveFrom: priceForm.effectiveFrom } : {}),
        });
      } else {
        await createPriceItemMutation.mutateAsync({
          departmentId: priceForm.departmentId,
          service,
          unit: priceForm.unit,
          priceUgx,
          ...(priceForm.effectiveFrom ? { effectiveFrom: priceForm.effectiveFrom } : {}),
        });
      }
      setPriceForm(emptyPriceForm);
      setEditingPriceItem(null);
      setShowPriceForm(false);
    } catch (mutationError) {
      setPriceFormError(mutationError.message || (editingPriceItem ? 'Could not save this rate.' : 'Could not publish this rate.'));
    }
  };

  const openAddPriceForm = () => {
    setPriceFormError('');
    setEditingPriceItem(null);
    setPriceForm(emptyPriceForm);
    setShowPriceForm(true);
  };

  const openEditPriceForm = (item) => {
    setPriceFormError('');
    setPriceActionError('');
    setEditingPriceItem(item);
    setPriceForm({
      departmentId: item.departmentId ?? '',
      service: item.service,
      unit: item.unitCode ?? 'PER_SESSION',
      priceUgx: String(item.rateNumeric),
      effectiveFrom: item.effectiveFrom ?? '',
    });
    setSelectedPriceItem(null);
    setShowPriceForm(true);
  };

  const closePriceForm = () => {
    setShowPriceForm(false);
    setEditingPriceItem(null);
  };

  const handleRetirePriceItem = async () => {
    if (!selectedPriceItem) return;
    if (!window.confirm(`Retire “${selectedPriceItem.service}”? Existing invoices keep their history.`)) return;
    setPriceActionError('');
    try {
      await retirePriceItemMutation.mutateAsync(selectedPriceItem.id);
      setSelectedPriceItem(null);
    } catch (mutationError) {
      setPriceActionError(mutationError.message || 'Could not retire this rate.');
    }
  };

  // Handle Verify Confirmation
  const handleConfirmVerify = async (invoiceId) => {
    try {
      const proofId = invoiceToVerify?.paymentProof?.id;
      if (!proofId) {
        throw new Error('No uploaded payment proof exists for this invoice yet.');
      }

      await verifyMutation.mutateAsync({ id: invoiceId, proofId });
      setInvoiceToVerify(null);
      if (selectedInvoice?.id === invoiceId) {
        setSelectedInvoice((prev) => (prev ? { ...prev, status: 'Verified' } : null));
      }
    } catch (err) {
      alert(`Verification failed: ${err.message || 'Unknown error'}`);
    }
  };

  const handleRejectPayment = async (invoice) => {
    const reason = rejectionReason.trim();
    const proofId = invoice.paymentProof?.id;
    if (!proofId || !reason) return;

    try {
      const updated = await rejectMutation.mutateAsync({
        id: invoice.id,
        proofId,
        reason,
      });
      setSelectedInvoice(updated);
      setRejectionReason('');
    } catch (err) {
      alert(`Payment proof rejection failed: ${err.message || 'Unknown error'}`);
    }
  };

  const handleDownloadProof = async (invoice) => {
    try {
      const file = await proofDownloadMutation.mutateAsync({ id: invoice.id });
      downloadBlob(file, invoice.paymentProof?.originalFilename || `${invoice.invoiceNumber}-payment-proof`);
    } catch (err) {
      alert(`Payment proof download failed: ${err.message || 'Unknown error'}`);
    }
  };

  const handleDownloadReceipt = async (invoice) => {
    try {
      const file = await receiptDownloadMutation.mutateAsync({ id: invoice.id });
      downloadBlob(file, `${invoice.receiptNumber || invoice.invoiceNumber}-receipt.txt`);
    } catch (err) {
      alert(`Receipt download failed: ${err.message || 'Unknown error'}`);
    }
  };

  // Handle Receipt Release
  const handleReleaseReceipt = async (invoiceId) => {
    try {
      const updated = await receiptMutation.mutateAsync({ id: invoiceId });
      if (selectedInvoice?.id === invoiceId) {
        setSelectedInvoice(updated);
      }
    } catch (err) {
      alert(`Receipt generation failed: ${err.message || 'Payment must be verified first'}`);
    }
  };

  // Render Status Badge
  const renderStatusBadge = (status) => {
    let dotColor = '#1b5e43';
    let bgColor = '#e8f5ec';
    let textColor = '#1b5e43';

    if (status === 'Pending evidence') {
      dotColor = '#d97706';
      bgColor = '#fef3c7';
      textColor = '#b45309';
    } else if (status === 'Awaiting verification') {
      dotColor = '#d97706';
      bgColor = '#fef3c7';
      textColor = '#b45309';
    } else if (status === 'Verified' || status === 'Receipted') {
      dotColor = '#1b5e43';
      bgColor = '#e8f5ec';
      textColor = '#1b5e43';
    }

    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          padding: '2px 8px',
          borderRadius: '9999px',
          backgroundColor: bgColor,
          color: textColor,
          fontSize: '11px',
          fontWeight: 600,
          whiteSpace: 'nowrap',
        }}
      >
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            backgroundColor: dotColor,
            display: 'inline-block',
          }}
        />
        {status}
      </span>
    );
  };

  return (
    <div className="live-page page-enter invoices-page" style={{ maxWidth: '1440px', margin: '0 auto', paddingBottom: '32px' }}>
      <section className="inbox-hero invoices-hero" aria-labelledby="finance-invoices-title">
        <div className="inbox-hero-copy">
          <p className="inbox-eyebrow"><Sparkles size={13} /> {eyebrow} · BILLING &amp; RECEIPTS</p>
          <h1 id="finance-invoices-title">Price Lists <em>&amp; Invoices</em></h1>
          <p className="inbox-hero-description">{subtitle}</p>
          <div className="inbox-hero-meta" id="finance-invoices-hero-meta">
            <span>
              <i />
              {isLoading && !overview
                ? 'Loading finance data'
                : totalInvoiceCount === null
                  ? 'Invoice totals unavailable'
                  : `${totalInvoiceCount} total invoices`}
            </span>
            <span>Rates · payment verification · receipts</span>
          </div>
          <div className="inbox-hero-actions invoices-hero-actions" id="invoices-hero-actions">
            <PageGuideTrigger guide={guide} className="invoices-hero-guide-trigger" />
            <button
              type="button"
              className="inbox-hero-guide-trigger invoices-refresh-trigger"
              aria-label="Refresh invoice data"
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              <RefreshCw size={15} className={isFetching ? 'spin' : ''} aria-hidden="true" />
              <span>{isFetching ? 'Refreshing…' : 'Refresh'}</span>
            </button>
          </div>
        </div>
        <div className="inbox-hero-art" aria-hidden="true">
          <div className="inbox-orbit inbox-orbit-one" />
          <div className="inbox-orbit inbox-orbit-two" />
          <div className="inbox-hero-bell"><Receipt size={30} strokeWidth={1.5} /></div>
          <div className="inbox-float-card">
            <span className="inbox-float-icon"><DollarSign size={14} /></span>
            <span>
              <b>{totalInvoiceCount ?? '—'}</b>
              <small>
                {totalInvoiceCount === null
                  ? isLoading ? 'loading invoices' : 'data unavailable'
                  : 'total invoices'}
              </small>
            </span>
          </div>
          <span className="inbox-spark inbox-spark-one">✦</span>
          <span className="inbox-spark inbox-spark-two">✧</span>
        </div>
      </section>
      {error && overview && (
        <div role="alert" className="submitter-invoice-alert" style={{ marginBottom: '16px' }}>
          <span>{error.message || 'The latest finance data could not be refreshed.'}</span>
          <button type="button" onClick={() => refetch()} disabled={isFetching}>
            {isFetching ? 'Retrying…' : 'Retry'}
          </button>
        </div>
      )}

      {/* Finance summary metrics */}
      {overview ? (
      <>
      <section id="finance-summary-metrics" aria-label="Finance Summary Metrics" className="invoices-overview-grid invoices-stats">
        {metrics.map((card, index) => {
          const Icon = METRIC_ICONS[card.icon] ?? Receipt;
          return (
            <article key={card.id} className={`invoices-stat is-${METRIC_TONES[index % METRIC_TONES.length]}`}>
              <span className="invoices-stat__icon" aria-hidden="true"><Icon size={20} /></span>
              <p>{card.label}</p>
              <strong>{card.value}</strong>
            </article>
          );
        })}
      </section>

      {/* Row 2: Authorised price list & Invoices & payment verification */}
      <section aria-label="Price Lists and Invoices Management" className="invoices-bottom-grid">
        {/* Left: Authorised price list */}
        <div id="finance-price-list" className="invoices-panel-card rates-card">
          <div className="rates-head">
            <div>
              <h2>Authorised price list</h2>
              <p>{priceList.length} published {priceList.length === 1 ? 'rate' : 'rates'}</p>
            </div>
            <button
              type="button"
              className="rates-add"
              aria-haspopup="dialog"
              onClick={openAddPriceForm}
            >
              <Plus size={15} aria-hidden="true" />Add rate
            </button>
          </div>

          <div className="rates-list">
            {priceList.length === 0 ? (
              <div className="rates-empty">No authorised price list is currently published.</div>
            ) : (
              priceList.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className="price-list-row rates-row"
                  onClick={(event) => {
                    priceItemTriggerRef.current = event.currentTarget;
                    setPriceActionError('');
                    setSelectedPriceItem(item);
                  }}
                  aria-label={`View details for ${item.service}, ${item.rate}, ${item.unit}`}
                  title="Click to view rate breakdown"
                >
                  <span className="rates-row__icon" aria-hidden="true"><DollarSign size={16} /></span>
                  <span className="rates-row__copy">
                    <b>{item.service}</b>
                    <small>{item.unit}</small>
                  </span>
                  <span className="rates-row__price">{item.rate}</span>
                </button>
              ))
            )}
          </div>
        </div>

        {showPriceForm && (
          <div className="rate-overlay" onClick={closePriceForm}>
            <div
              className="rate-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="rate-modal-title"
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => {
                if (event.key === 'Escape') closePriceForm();
              }}
            >
              <header>
                <span aria-hidden="true"><DollarSign size={22} /></span>
                <div>
                  <h3 id="rate-modal-title">{editingPriceItem ? 'Edit rate' : 'Add a rate'}</h3>
                  <p>{editingPriceItem ? 'Change the service, unit, price or start date. Existing invoices keep their amounts.' : 'Publish a service charge that departments can quote.'}</p>
                </div>
                <button type="button" aria-label="Close rate form" onClick={closePriceForm}>
                  <X size={17} />
                </button>
              </header>
              <form onSubmit={handleCreatePriceItem}>
                {editingPriceItem ? (
                  <label className="is-wide">
                    Department
                    <input readOnly disabled value={departments.find((department) => department.id === priceForm.departmentId)?.name ?? 'Department'} />
                  </label>
                ) : (
                  <label className="is-wide">
                    Department
                    <select required autoFocus value={priceForm.departmentId} onChange={setPriceField('departmentId')}>
                      <option value="">Select department</option>
                      {departments.map((department) => (
                        <option key={department.id} value={department.id}>{department.name}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="is-wide">
                  Service
                  <input required maxLength={200} placeholder="e.g. Photography session" value={priceForm.service} onChange={setPriceField('service')} />
                </label>
                <label>
                  Billing unit
                  <select value={priceForm.unit} onChange={setPriceField('unit')}>
                    {PRICE_UNIT_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label>
                  Price (UGX)
                  <input type="number" min="0" step="1" required placeholder="0 = free" value={priceForm.priceUgx} onChange={setPriceField('priceUgx')} />
                </label>
                <label className="is-wide">
                  <span>Effective from <small>Optional</small></span>
                  <input type="date" value={priceForm.effectiveFrom} onChange={setPriceField('effectiveFrom')} />
                </label>
                {priceFormError && <p className="rate-modal__error is-wide" role="alert">{priceFormError}</p>}
                <footer className="is-wide">
                  <button type="button" className="rate-modal__cancel" onClick={closePriceForm}>Cancel</button>
                  <button type="submit" className="rates-add" disabled={createPriceItemMutation.isPending || updatePriceItemMutation.isPending}>
                    {editingPriceItem
                      ? (updatePriceItemMutation.isPending ? 'Saving…' : 'Save changes')
                      : (createPriceItemMutation.isPending ? 'Publishing…' : 'Publish rate')}
                  </button>
                </footer>
              </form>
            </div>
          </div>
        )}

        {/* Right: Invoices & payment verification */}
        <div id="finance-invoice-queue" className="invoices-panel-card">
          <h2 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--ink)', margin: '0 0 16px 0' }}>
            Invoices & payment verification
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {invoices.map((inv) => (
              <div
                key={inv.id}
                className="invoice-item-row"
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedInvoice(inv)}
              >
                {/* Left: Invoice Number & Subtitle */}
                <div style={{ minWidth: 0, paddingRight: '12px' }}>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink)' }}>
                    {inv.invoiceNumber}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '2px' }}>
                    {inv.title}
                  </div>
                </div>

                {/* Right: Amount, Status, and Action Button */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    flexShrink: 0,
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <span
                    style={{
                      fontSize: '13px',
                      fontFamily: 'monospace',
                      fontWeight: 700,
                      color: 'var(--ink)',
                    }}
                  >
                    {inv.amount}
                  </span>

                  {renderStatusBadge(inv.status)}

                  {inv.status === 'Awaiting verification' && (
                    <button
                      type="button"
                      className="btn-verify"
                      onClick={() => setInvoiceToVerify(inv)}
                      title="Verify client payment evidence"
                    >
                      Verify
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
      </>
      ) : isLoading ? (
        <LoadingSkeleton label="Loading authorised prices and invoice queue…" variant="invoices" />
      ) : error ? (
        <div className="live-panel" role="alert" style={{ padding: '24px' }}>
          <p className="eyebrow" style={{ color: 'var(--rose)' }}>PAYMENTS UNAVAILABLE</p>
          <p style={{ color: 'var(--muted)', marginTop: '8px' }}>
            {error.message || 'Could not load invoices and authorised prices from the backend.'}
          </p>
          <button type="button" className="btn btn-secondary" onClick={() => void refetch()} disabled={isFetching}>
            {isFetching ? 'Retrying…' : 'Retry'}
          </button>
        </div>
      ) : null}

      {/* Modal: Verify Payment Confirmation */}
      {invoiceToVerify && (
        <div className="modal-backdrop" onClick={() => setInvoiceToVerify(null)}>
          <div
            className="modal-content"
            style={{ maxWidth: '480px', borderRadius: '16px', padding: '24px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: 'var(--ink)' }}>
                  Verify Payment Evidence
                </h3>
                <small style={{ color: 'var(--muted)' }}>{invoiceToVerify.invoiceNumber}</small>
              </div>
              <button
                type="button"
                onClick={() => setInvoiceToVerify(null)}
                className="icon-button"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ background: 'var(--surface-raised)', borderRadius: '12px', padding: '16px', marginBottom: '18px' }}>
              <div style={{ marginBottom: '10px' }}>
                <span style={{ fontSize: '11px', color: 'var(--muted)', textTransform: 'uppercase', fontWeight: 600 }}>Service</span>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink)' }}>{invoiceToVerify.title}</div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <span style={{ fontSize: '11px', color: 'var(--muted)', textTransform: 'uppercase', fontWeight: 600 }}>Amount Due</span>
                  <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--green)' }}>{invoiceToVerify.amount}</div>
                </div>
                <div>
                  <span style={{ fontSize: '11px', color: 'var(--muted)', textTransform: 'uppercase', fontWeight: 600 }}>Bank Reference</span>
                  <div style={{ fontSize: '13px', fontFamily: 'monospace', fontWeight: 600, color: 'var(--ink)' }}>
                    {invoiceToVerify.paymentReference || 'No reference provided'}
                  </div>
                </div>
                <div>
                  <span style={{ fontSize: '11px', color: 'var(--muted)', textTransform: 'uppercase', fontWeight: 600 }}>Amount on Proof</span>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink)' }}>
                    {invoiceToVerify.paymentProof?.amount != null
                      ? `UGX ${Number(invoiceToVerify.paymentProof.amount).toLocaleString('en-US')}`
                      : 'Not provided'}
                  </div>
                </div>
                <div>
                  <span style={{ fontSize: '11px', color: 'var(--muted)', textTransform: 'uppercase', fontWeight: 600 }}>Paid On</span>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink)' }}>
                    {invoiceToVerify.paymentProof?.paidOn || 'Not provided'}
                  </div>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-start', marginBottom: '18px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleDownloadProof(invoiceToVerify)}
                disabled={!invoiceToVerify.paymentProof || proofDownloadMutation.isPending}
              >
                <Download size={14} style={{ marginRight: 4 }} />
                {proofDownloadMutation.isPending ? 'Downloading…' : 'Download Payment Proof'}
              </button>
            </div>

            <p style={{ fontSize: '12px', color: 'var(--muted)', margin: '0 0 18px 0', lineHeight: 1.45 }}>
              Confirm that the bank funds of <strong>{invoiceToVerify.amount}</strong> have cleared in the Makerere UniPod operating account. Verification unlocks official receipt release.
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setInvoiceToVerify(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleConfirmVerify(invoiceToVerify.id)}
                disabled={verifyMutation.isPending}
              >
                {verifyMutation.isPending ? 'Verifying…' : 'Confirm Verification'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Invoice & Receipt Details */}
      {selectedInvoice && (
        <div className="modal-backdrop" onClick={() => setSelectedInvoice(null)}>
          <div
            className="modal-content"
            style={{ maxWidth: '540px', borderRadius: '16px', padding: '24px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: 'var(--ink)' }}>
                    {selectedInvoice.invoiceNumber}
                  </h3>
                  {renderStatusBadge(selectedInvoice.status)}
                </div>
                <small style={{ color: 'var(--muted)' }}>Issued on {selectedInvoice.date}</small>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="icon-button"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ background: 'var(--surface-raised)', borderRadius: '12px', padding: '16px', marginBottom: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '13px' }}>
                <div>
                  <span style={{ color: 'var(--muted)', display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase' }}>
                    Service Charge
                  </span>
                  <strong style={{ color: 'var(--ink)' }}>{selectedInvoice.title}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--muted)', display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase' }}>
                    Invoice Amount
                  </span>
                  <strong style={{ color: 'var(--green)', fontSize: '15px' }}>{selectedInvoice.amount}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--muted)', display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase' }}>
                    Client / Beneficiary
                  </span>
                  <strong style={{ color: 'var(--ink)' }}>{selectedInvoice.client}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--muted)', display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase' }}>
                    Payment Reference
                  </span>
                  <strong style={{ color: 'var(--ink)', fontFamily: 'monospace' }}>
                    {selectedInvoice.paymentReference || 'None on record'}
                  </strong>
                </div>
              </div>

              {selectedInvoice.paymentProof && (
                <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '12px', marginBottom: '8px' }}>
                    <span style={{ color: 'var(--muted)' }}>
                      Proof amount: {selectedInvoice.paymentProof.amount != null
                        ? `UGX ${Number(selectedInvoice.paymentProof.amount).toLocaleString('en-US')}`
                        : 'Not provided'}
                    </span>
                    <span style={{ color: 'var(--muted)' }}>Paid on: {selectedInvoice.paymentProof.paidOn || 'Not provided'}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => handleDownloadProof(selectedInvoice)}
                    disabled={proofDownloadMutation.isPending}
                  >
                    <Download size={14} style={{ marginRight: 4 }} />
                    {proofDownloadMutation.isPending ? 'Downloading…' : 'Download Payment Proof'}
                  </button>
                </div>
              )}

              {selectedInvoice.receiptNumber && (
                <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '12px', color: 'var(--green)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <CheckCircle size={14} /> Official Receipt: {selectedInvoice.receiptNumber}
                  </span>
                  <span style={{ fontSize: '11px', color: 'var(--muted)' }}>Receipt Released</span>
                </div>
              )}
            </div>

            {/* State-specific guidance */}
            {selectedInvoice.status === 'Pending evidence' && (
              <div style={{ marginBottom: '16px', background: 'var(--amber-bg)', border: '1px solid color-mix(in srgb, var(--amber) 35%, var(--border))', borderRadius: '10px', padding: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--amber)', fontSize: '12px', fontWeight: 600, marginBottom: '6px' }}>
                  <AlertCircle size={14} /> Bank Evidence Required
                </div>
                <p style={{ fontSize: '11px', color: 'var(--amber)', margin: 0 }}>
                  {selectedInvoice.paymentProof?.status === 'REJECTED'
                    ? `Previous proof rejected${selectedInvoice.paymentProof.rejectionReason ? `: ${selectedInvoice.paymentProof.rejectionReason}` : '.'} Waiting for the client to upload new proof.`
                    : 'Waiting for the client to upload payment proof.'}
                </p>
              </div>
            )}

            {selectedInvoice.status === 'Awaiting verification' && (
              <div style={{ marginBottom: '16px', background: 'var(--amber-bg)', border: '1px solid color-mix(in srgb, var(--amber) 35%, var(--border))', borderRadius: '10px', padding: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--amber)', fontSize: '12px', fontWeight: 600, marginBottom: '8px' }}>
                  <AlertCircle size={14} /> Review Submitted Payment Proof
                </div>
                <label htmlFor="invoice-rejection-reason" style={{ display: 'block', fontSize: '11px', color: 'var(--muted)', marginBottom: '5px' }}>
                  Rejection reason (required to reject)
                </label>
                <textarea
                  id="invoice-rejection-reason"
                  value={rejectionReason}
                  onChange={(event) => setRejectionReason(event.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder="Explain what needs to be corrected"
                  style={{ width: '100%', padding: '8px 10px', fontSize: '12px', borderRadius: '6px', border: '1px solid var(--border)', resize: 'vertical' }}
                />
                {selectedInvoice.paymentProof?.status === 'REJECTED' && (
                  <p style={{ fontSize: '11px', color: 'var(--amber)', margin: '6px 0 0' }}>
                    Previous proof rejected{selectedInvoice.paymentProof.rejectionReason ? `: ${selectedInvoice.paymentProof.rejectionReason}` : '.'}
                  </p>
                )}
              </div>
            )}

            {selectedInvoice.status === 'Verified' && !selectedInvoice.receiptNumber && (
              <div style={{ marginBottom: '16px', background: 'var(--green-bg)', border: '1px solid color-mix(in srgb, var(--green) 25%, var(--border))', borderRadius: '10px', padding: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--green)', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                  <Check size={14} /> Payment Verified by Finance
                </div>
                <p style={{ fontSize: '11px', color: 'var(--green)', margin: 0 }}>
                  This payment is verified. You can now release the official stamped receipt.
                </p>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSelectedInvoice(null)}
              >
                Close
              </button>

              {selectedInvoice.status === 'Awaiting verification' && (
                <>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => handleRejectPayment(selectedInvoice)}
                    disabled={!selectedInvoice.paymentProof?.id || !rejectionReason.trim() || rejectMutation.isPending}
                  >
                    {rejectMutation.isPending ? 'Rejecting…' : 'Reject Proof'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setInvoiceToVerify(selectedInvoice);
                      setSelectedInvoice(null);
                    }}
                  >
                    Verify Payment
                  </button>
                </>
              )}

              {selectedInvoice.status === 'Verified' && !selectedInvoice.receiptNumber && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handleReleaseReceipt(selectedInvoice.id)}
                  disabled={receiptMutation.isPending}
                >
                  {receiptMutation.isPending ? 'Releasing…' : 'Release Official Receipt'}
                </button>
              )}

              {selectedInvoice.status === 'Receipted' && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handleDownloadReceipt(selectedInvoice)}
                  disabled={receiptDownloadMutation.isPending}
                >
                  <Download size={14} style={{ marginRight: 4 }} />
                  {receiptDownloadMutation.isPending ? 'Downloading…' : 'Download Receipt'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Price Item Details */}
      {selectedPriceItem && (
        <div
          className="invoices-price-dialog-backdrop"
          onClick={() => setSelectedPriceItem(null)}
        >
          <section
            className="invoices-price-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="invoices-price-dialog-title"
            aria-describedby="invoices-price-dialog-description"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="invoices-price-dialog-header">
              <div className="invoices-price-dialog-kicker">
                <span className="invoices-price-dialog-icon"><Receipt size={18} /></span>
                <div>
                  <span>AUTHORISED PRICE</span>
                  <small>{selectedPriceItem.category || 'Finance service'}</small>
                </div>
              </div>
              <button
                ref={priceItemCloseButtonRef}
                type="button"
                onClick={() => setSelectedPriceItem(null)}
                className="invoices-price-dialog-close"
                aria-label="Close authorised rate details"
              >
                <X size={18} />
              </button>
            </header>

            <div className="invoices-price-dialog-title">
              <h2 id="invoices-price-dialog-title">
                  {selectedPriceItem.service}
              </h2>
              <p id="invoices-price-dialog-description">
                Current published rate for this UniPod service.
              </p>
            </div>

            <div className="invoices-price-rate-card">
              <div className="invoices-price-rate-label">
                <CheckCircle size={16} />
                <span>Published authorised rate</span>
              </div>
              <strong className="invoices-price-rate">
                  {selectedPriceItem.rate}
              </strong>
              <div className="invoices-price-rate-unit">
                <span>Billing unit</span>
                <strong>{selectedPriceItem.unit || 'Not specified'}</strong>
              </div>
            </div>

            <div className="invoices-price-dialog-details">
              <div className="invoices-price-dialog-detail">
                <span>Category</span>
                <strong>{selectedPriceItem.category || 'General service'}</strong>
              </div>
              <div className="invoices-price-dialog-detail">
                <span>Effective from</span>
                <strong>{selectedPriceItem.effectiveFrom || 'Date not provided'}</strong>
              </div>
            </div>

            <div className="invoices-price-description">
              <span>Service details</span>
              <p>
                {selectedPriceItem.description || 'No additional service details are available for this rate.'}
              </p>
            </div>

            {priceActionError && <p className="tx-field-error" role="alert">{priceActionError}</p>}

            <footer className="invoices-price-dialog-footer">
              <span><CheckCircle size={15} /> Listed in the authorised finance schedule</span>
              <div style={{ display: 'flex', gap: '8px' }}>
                {(!selectedPriceItem.status || selectedPriceItem.status === 'ACTIVE') && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => openEditPriceForm(selectedPriceItem)}
                  >
                    <Pencil size={14} />Edit rate
                  </button>
                )}
                {(!selectedPriceItem.status || selectedPriceItem.status === 'ACTIVE') && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={handleRetirePriceItem}
                    disabled={retirePriceItemMutation.isPending}
                  >
                    <Trash2 size={14} />{retirePriceItemMutation.isPending ? 'Retiring…' : 'Retire rate'}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setSelectedPriceItem(null)}
                >
                  Done
                </button>
              </div>
            </footer>
          </section>
        </div>
      )}
      <PageGuide guide={guide} steps={guideSteps} label="Invoices" titleId="finance-invoices-guide-tour" />
    </div>
  );
}

