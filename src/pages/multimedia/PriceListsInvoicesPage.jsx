import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  CircleHelp,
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
} from 'lucide-react';
import {
  useInvoicesOverview,
  useVerifyInvoice,
  useRejectInvoice,
  useReleaseReceipt,
  useDownloadPaymentProof,
  useDownloadInvoiceReceipt,
} from '@/hooks/useInvoices';
import { invoicesApi } from '@/services/invoices';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import '../../components/PageGuide.css';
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
export function PriceListsInvoicesPage({ token, onUnauthorized }) {
  const [searchParams] = useSearchParams();
  const { data: overview, isLoading, error, refetch, isFetching } = useInvoicesOverview(token);
  const verifyMutation = useVerifyInvoice(token);
  const rejectMutation = useRejectInvoice(token);
  const receiptMutation = useReleaseReceipt(token);
  const proofDownloadMutation = useDownloadPaymentProof(token);
  const receiptDownloadMutation = useDownloadInvoiceReceipt(token);

  // Modal states
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [invoiceToVerify, setInvoiceToVerify] = useState(null);
  const [selectedPriceItem, setSelectedPriceItem] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [guideOpen, setGuideOpen] = useState(
    () => window.localStorage.getItem(INVOICES_GUIDE_KEY) !== 'true',
  );
  const [guideDismissed, setGuideDismissed] = useState(
    () => window.localStorage.getItem(INVOICES_GUIDE_KEY) === 'true',
  );
  const [guideStep, setGuideStep] = useState(0);
  const [spotlightRect, setSpotlightRect] = useState(null);
  const guideTriggerRef = useRef(null);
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

  useLayoutEffect(() => {
    if (!guideOpen) return undefined;

    const target = document.querySelector(guideSteps[guideStep].target);
    if (!target) return undefined;

    target.scrollIntoView?.({ block: 'center', inline: 'nearest' });

    const updateSpotlight = () => {
      const bounds = target.getBoundingClientRect();
      const left = Math.min(Math.max(8, bounds.left - 7), window.innerWidth - 16);
      const top = Math.min(Math.max(8, bounds.top - 7), window.innerHeight - 16);
      const right = Math.max(left + 1, Math.min(window.innerWidth - 8, bounds.right + 7));
      const bottom = Math.max(top + 1, Math.min(window.innerHeight - 8, bounds.bottom + 7));
      const popoverWidth = Math.max(1, Math.min(380, window.innerWidth - 32));
      const popoverHeight = 230;

      setSpotlightRect({
        left,
        top,
        right,
        bottom,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        popoverLeft: Math.min(
          Math.max(16, left),
          Math.max(16, window.innerWidth - popoverWidth - 16),
        ),
        popoverTop: bottom + popoverHeight + 16 <= window.innerHeight
          ? bottom + 16
          : Math.max(16, top - popoverHeight - 16),
        popoverWidth,
      });
    };

    updateSpotlight();
    window.addEventListener('resize', updateSpotlight);
    document.addEventListener('scroll', updateSpotlight, true);
    return () => {
      window.removeEventListener('resize', updateSpotlight);
      document.removeEventListener('scroll', updateSpotlight, true);
    };
  }, [guideOpen, guideStep, guideSteps]);

  useEffect(() => {
    if (guideOpen && spotlightRect) {
      document.querySelector('.page-guide__next')?.focus();
    }
  }, [guideOpen, guideStep, spotlightRect]);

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

  function closeGuide() {
    window.localStorage.setItem(INVOICES_GUIDE_KEY, 'true');
    setGuideDismissed(true);
    setGuideOpen(false);
    setSpotlightRect(null);
    guideTriggerRef.current?.focus();
  }

  function openGuide() {
    setGuideStep(0);
    setGuideOpen(true);
  }

  function moveGuide(direction) {
    const nextStep = guideStep + direction;
    if (nextStep < 0) return;
    if (nextStep >= guideSteps.length) {
      closeGuide();
      return;
    }
    setGuideStep(nextStep);
  }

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
                : `${metrics.find((metric) => metric.label === 'TOTAL INVOICES')?.value ?? invoices.length} total invoices`}
            </span>
            <span>Rates · payment verification · receipts</span>
          </div>
          <div className="inbox-hero-actions invoices-hero-actions" id="invoices-hero-actions">
            <button
              ref={guideTriggerRef}
              type="button"
              aria-label="How to use this page"
              className={`inbox-hero-guide-trigger${guideDismissed ? ' is-compact' : ''}`}
              onClick={openGuide}
            >
              <CircleHelp size={15} aria-hidden="true" />
              <span className="guide-trigger-label">How to use this page</span>
            </button>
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
              <b>{metrics.find((metric) => metric.label === 'TOTAL INVOICES')?.value ?? invoices.length}</b>
              <small>total invoices</small>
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
      <section id="finance-summary-metrics" aria-label="Finance Summary Metrics" className="invoices-overview-grid">
        {metrics.map((card) => {
          const isBurgundy = card.variant === 'burgundy';
          const isForest = card.variant === 'forest';
          const cardClass = isBurgundy
            ? 'overview-metric-card card-burgundy'
            : isForest
            ? 'overview-metric-card card-forest'
            : 'overview-metric-card card-default';
          const labelColor = isBurgundy || isForest ? '#ffffff' : '#6b7280';
          const valueColor = isBurgundy || isForest ? '#ffffff' : '#111827';

          return (
            <div key={card.id} className={cardClass} style={{ minHeight: '130px' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    color: labelColor,
                    textTransform: 'uppercase',
                  }}
                >
                  {card.label}
                </span>

                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: isBurgundy ? 'rgba(255, 255, 255, 0.12)' : 'var(--green-bg)',
                    color: isBurgundy ? '#ffffff' : 'var(--green)',
                  }}
                >
                  {card.icon === 'Receipt' && <Receipt size={15} />}
                  {card.icon === 'Clock' && <Clock size={15} />}
                  {card.icon === 'CheckCircle' && <CheckCircle size={15} />}
                  {card.icon === 'FileText' && <FileText size={15} />}
                  {card.icon === 'AlertCircle' && <AlertCircle size={15} />}
                  {card.icon === 'DollarSign' && <DollarSign size={15} />}
                </div>
              </div>

              <div style={{ marginTop: '16px' }}>
                <span
                  style={{
                    fontSize: '34px',
                    fontWeight: 700,
                    lineHeight: 1,
                    letterSpacing: '-0.02em',
                    color: valueColor,
                  }}
                >
                  {card.value}
                </span>
              </div>
            </div>
          );
        })}
      </section>

      {/* Row 2: Authorised price list & Invoices & payment verification */}
      <section aria-label="Price Lists and Invoices Management" className="invoices-bottom-grid">
        {/* Left: Authorised price list */}
        <div id="finance-price-list" className="invoices-panel-card">
          <h2 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--ink)', margin: '0 0 16px 0' }}>
            Authorised price list
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {priceList.length === 0 ? (
              <div style={{ color: 'var(--muted)', fontSize: '12px', padding: '8px 0' }}>
                No authorised price list is currently published.
              </div>
            ) : (
              priceList.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className="price-list-row"
                  onClick={(event) => {
                    priceItemTriggerRef.current = event.currentTarget;
                    setSelectedPriceItem(item);
                  }}
                  aria-label={`View details for ${item.service}, ${item.rate}, ${item.unit}`}
                  title="Click to view rate breakdown"
                >
                  <div style={{ fontSize: '13px', color: 'var(--ink)', fontWeight: 500 }}>
                    {item.service}
                  </div>
                  <div
                    style={{
                      fontSize: '13px',
                      fontFamily: 'monospace',
                      fontWeight: 600,
                      color: 'var(--ink-soft)',
                      letterSpacing: '-0.01em',
                    }}
                  >
                    {item.rate}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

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

            <footer className="invoices-price-dialog-footer">
              <span><CheckCircle size={15} /> Listed in the authorised finance schedule</span>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setSelectedPriceItem(null)}
              >
                Done
              </button>
            </footer>
          </section>
        </div>
      )}
      {guideOpen && spotlightRect && createPortal(
        <div className="page-guide" aria-label="Finance invoices guide">
          <div
            className="page-guide__shade"
            style={{ top: 0, left: 0, width: spotlightRect.viewportWidth, height: spotlightRect.top }}
            aria-hidden="true"
          />
          <div
            className="page-guide__shade"
            style={{
              top: spotlightRect.top,
              left: 0,
              width: spotlightRect.left,
              height: spotlightRect.bottom - spotlightRect.top,
            }}
            aria-hidden="true"
          />
          <div
            className="page-guide__shade"
            style={{
              top: spotlightRect.top,
              left: spotlightRect.right,
              width: spotlightRect.viewportWidth - spotlightRect.right,
              height: spotlightRect.bottom - spotlightRect.top,
            }}
            aria-hidden="true"
          />
          <div
            className="page-guide__shade"
            style={{
              top: spotlightRect.bottom,
              left: 0,
              width: spotlightRect.viewportWidth,
              height: spotlightRect.viewportHeight - spotlightRect.bottom,
            }}
            aria-hidden="true"
          />
          <div
            className="page-guide__spotlight"
            style={{
              top: spotlightRect.top,
              left: spotlightRect.left,
              width: spotlightRect.right - spotlightRect.left,
              height: spotlightRect.bottom - spotlightRect.top,
            }}
            aria-hidden="true"
          />
          <section
            className="page-guide__card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="finance-invoices-guide-title"
            aria-describedby="finance-invoices-guide-description"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                closeGuide();
                return;
              }
              if (event.key !== 'Tab') return;

              const controls = Array.from(
                event.currentTarget.querySelectorAll('button:not(:disabled)'),
              );
              const first = controls[0];
              const last = controls[controls.length - 1];
              if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
              }
            }}
            style={{
              top: spotlightRect.popoverTop,
              left: spotlightRect.popoverLeft,
              width: spotlightRect.popoverWidth,
            }}
          >
            <header className="page-guide__header">
              <span>INVOICES GUIDE · {guideStep + 1} OF {guideSteps.length}</span>
              <button type="button" onClick={closeGuide} aria-label="Close invoices guide">
                <X size={16} aria-hidden="true" />
              </button>
            </header>
            <h2 id="finance-invoices-guide-title">{guideSteps[guideStep].title}</h2>
            <p id="finance-invoices-guide-description">{guideSteps[guideStep].description}</p>
            <footer>
              <button type="button" className="page-guide__skip" onClick={closeGuide}>
                Skip guide
              </button>
              <div>
                <button
                  type="button"
                  className="page-guide__back"
                  onClick={() => moveGuide(-1)}
                  disabled={guideStep === 0}
                >
                  <ArrowLeft size={14} aria-hidden="true" />Back
                </button>
                <button type="button" className="page-guide__next" onClick={() => moveGuide(1)}>
                  {guideStep === guideSteps.length - 1 ? 'Finish' : 'Next'}
                  {guideStep < guideSteps.length - 1 && <ArrowRight size={14} aria-hidden="true" />}
                </button>
              </div>
            </footer>
          </section>
        </div>,
        document.body,
      )}
    </div>
  );
}

