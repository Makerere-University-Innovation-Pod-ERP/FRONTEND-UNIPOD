import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  BadgeCheck, CircleAlert, Clock3, Download, FileCheck2, Hourglass, Landmark, Receipt, RefreshCw, Search,
  ShieldCheck, Sparkles, Stamp, X,
} from 'lucide-react';
import {
  useDownloadInvoiceReceipt, useDownloadPaymentProof, useInvoicesOverview, useRejectInvoice,
  useReleaseReceipt, useVerifyInvoice,
} from '@/hooks/useInvoices';
import { PageGuide, PageGuideTrigger, usePageGuide } from '@/components/PageGuide';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import '../notifications.css';
import './PaymentVerificationPage.css';

const GUIDE_KEY = 'finance-payments-guide-dismissed';
const GUIDE_STEPS = [
  {
    target: '.pay-page .inbox-hero',
    title: 'Payment verification',
    description: 'This is where Finance confirms that clients really paid, then issues the official receipt.',
  },
  {
    target: '#pay-stats',
    title: 'Where things stand',
    description: 'Four counters show invoices waiting for proof, waiting for you, verified and receipted. Click one to filter the list.',
  },
  {
    target: '#pay-toolbar',
    title: 'Find an invoice fast',
    description: 'Filter by stage or search by invoice number, client, title or bank reference.',
  },
  {
    target: '#pay-list',
    title: 'Review and act',
    description: 'Open an invoice to see its payment proof. Verify it, reject it with a reason, release the receipt, or download documents.',
  },
];

const STAGES = [
  { key: 'Awaiting verification', label: 'Needs review', tone: 'amber', icon: Hourglass, hint: 'Proof uploaded' },
  { key: 'Pending evidence', label: 'Awaiting proof', tone: 'rose', icon: Clock3, hint: 'Client has not paid' },
  { key: 'Verified', label: 'Verified', tone: 'blue', icon: BadgeCheck, hint: 'Ready for receipt' },
  { key: 'Receipted', label: 'Receipted', tone: 'green', icon: Stamp, hint: 'Complete' },
];
const STAGE_BY_KEY = Object.fromEntries(STAGES.map((stage) => [stage.key, stage]));

const money = (value) => `UGX ${Number(value || 0).toLocaleString('en-US')}`;

function saveBlob(file, filename) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function StatusPill({ status }) {
  const stage = STAGE_BY_KEY[status];
  return <span className={`pay-pill is-${stage?.tone ?? 'green'}`}><i />{status}</span>;
}

/** Finance: review client payment proof, verify or reject it, then release the official receipt. */
export function PaymentVerificationPage({ token, onUnauthorized }) {
  const [searchParams] = useSearchParams();
  const { data: overview, isLoading, error, refetch, isFetching } = useInvoicesOverview(token);
  const verify = useVerifyInvoice(token);
  const reject = useRejectInvoice(token);
  const release = useReleaseReceipt(token);
  const proofDownload = useDownloadPaymentProof(token);
  const receiptDownload = useDownloadInvoiceReceipt(token);

  const [stage, setStage] = useState('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(searchParams.get('invoice'));
  const [verifyId, setVerifyId] = useState(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (error?.status === 401) onUnauthorized?.();
  }, [error, onUnauthorized]);

  const invoices = useMemo(() => overview?.invoices ?? [], [overview]);
  const counts = useMemo(() => {
    const result = Object.fromEntries(STAGES.map((item) => [item.key, { count: 0, total: 0 }]));
    invoices.forEach((invoice) => {
      const bucket = result[invoice.status];
      if (bucket) { bucket.count += 1; bucket.total += invoice.amountNumeric ?? 0; }
    });
    return result;
  }, [invoices]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return invoices.filter((invoice) => (stage === 'all' || invoice.status === stage)
      && (!needle || [invoice.invoiceNumber, invoice.title, invoice.client, invoice.paymentReference]
        .some((value) => String(value ?? '').toLowerCase().includes(needle))));
  }, [invoices, stage, query]);

  const selected = invoices.find((invoice) => invoice.id === selectedId) ?? null;
  const verifying = invoices.find((invoice) => invoice.id === verifyId) ?? null;
  const guide = usePageGuide({ storageKey: GUIDE_KEY, steps: GUIDE_STEPS, ready: Boolean(overview) });
  const needsReview = counts['Awaiting verification'].count;
  const collected = counts.Verified.total + counts.Receipted.total;

  function openInvoice(id) {
    setSelectedId(id);
    setReason('');
    setActionError('');
  }

  function openVerify(id) {
    setSelectedId(null);
    setVerifyId(id);
    setAcknowledged(false);
    setActionError('');
  }

  async function run(action, fallback) {
    setActionError('');
    try {
      await action();
    } catch (thrown) {
      setActionError(thrown?.message || fallback);
    }
  }

  const confirmVerify = () => run(async () => {
    const proofId = verifying.paymentProof?.id;
    if (!proofId) throw new Error('No uploaded payment proof exists for this invoice yet.');
    await verify.mutateAsync({ id: verifying.id, proofId });
    setVerifyId(null);
  }, 'Verification failed.');

  const downloadVerifyProof = () => run(async () => {
    const file = await proofDownload.mutateAsync({ id: verifying.id });
    saveBlob(file, verifying.paymentProof?.originalFilename || `${verifying.invoiceNumber}-payment-proof`);
  }, 'Payment proof download failed.');

  const rejectProof = () => run(async () => {
    await reject.mutateAsync({ id: selected.id, proofId: selected.paymentProof.id, reason: reason.trim() });
    setReason('');
  }, 'Could not reject this proof.');

  const releaseReceipt = () => run(() => release.mutateAsync({ id: selected.id }), 'Receipt release failed. Verify the payment first.');

  const downloadProof = () => run(async () => {
    const file = await proofDownload.mutateAsync({ id: selected.id });
    saveBlob(file, selected.paymentProof?.originalFilename || `${selected.invoiceNumber}-payment-proof`);
  }, 'Payment proof download failed.');

  const downloadReceipt = () => run(async () => {
    const file = await receiptDownload.mutateAsync({ id: selected.id });
    saveBlob(file, `${selected.receiptNumber || selected.invoiceNumber}-receipt.txt`);
  }, 'Receipt download failed.');

  return (
    <div className="live-page page-enter pay-page">
      <section className="inbox-hero pay-hero" aria-labelledby="pay-title">
        <div className="inbox-hero-copy">
          <p className="inbox-eyebrow"><Sparkles size={13} /> FINANCE · PAYMENT CHECKS</p>
          <h1 id="pay-title">Invoices <em>&amp; payment verification</em></h1>
          <p className="inbox-hero-description">
            Check the proof, confirm the money landed, release the receipt. Every shilling accounted for.
          </p>
          <div className="inbox-hero-meta">
            <span><i />{overview ? `${invoices.length} invoices · ${needsReview} awaiting your review` : 'Loading invoices'}</span>
            <span>Verify · reject · receipt</span>
          </div>
          <div className="inbox-hero-actions" id="pay-hero-actions">
            <PageGuideTrigger guide={guide} />
            <button type="button" className="inbox-hero-guide-trigger" onClick={() => void refetch()} disabled={isFetching} aria-label="Refresh invoice data">
              <RefreshCw size={15} className={isFetching ? 'spin' : ''} aria-hidden="true" />
              <span>{isFetching ? 'Refreshing…' : 'Refresh'}</span>
            </button>
          </div>
        </div>
        <div className="inbox-hero-art" aria-hidden="true">
          <div className="inbox-orbit inbox-orbit-one" />
          <div className="inbox-orbit inbox-orbit-two" />
          <div className="inbox-hero-bell"><ShieldCheck size={30} strokeWidth={1.5} /></div>
          <div className="inbox-float-card">
            <span className="inbox-float-icon"><Landmark size={14} /></span>
            <span><b>{overview ? money(collected) : '—'}</b><small>verified income</small></span>
          </div>
          <span className="inbox-spark inbox-spark-one">✦</span>
          <span className="inbox-spark inbox-spark-two">✧</span>
        </div>
      </section>

      {error && overview && (
        <div className="pay-alert" role="alert">
          <CircleAlert size={16} />
          <span>{error.message || 'The latest finance data could not be refreshed.'}</span>
          <button type="button" onClick={() => void refetch()} disabled={isFetching}>Retry</button>
        </div>
      )}

      {overview ? (
        <>
          <section id="pay-stats" className="pay-stats" aria-label="Invoice stages">
            {STAGES.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`pay-stat is-${item.tone}${stage === item.key ? ' is-active' : ''}`}
                aria-pressed={stage === item.key}
                onClick={() => setStage((current) => (current === item.key ? 'all' : item.key))}
              >
                <span className="pay-stat__top">
                  <span className="pay-stat__icon" aria-hidden="true"><item.icon size={20} /></span>
                  {item.key === 'Awaiting verification' && counts[item.key].count > 0 && <span className="pay-stat__alert">Action needed</span>}
                  {stage === item.key && <span className="pay-stat__alert is-filter">Filtering</span>}
                </span>
                <span className="pay-stat__label">{item.label}</span>
                <span className="pay-stat__value">
                  <strong>{counts[item.key].count}</strong>
                  <em>{invoices.length ? Math.round((counts[item.key].count / invoices.length) * 100) : 0}% of all</em>
                </span>
                <span className="pay-stat__bar" aria-hidden="true">
                  <i style={{ width: `${invoices.length ? (counts[item.key].count / invoices.length) * 100 : 0}%` }} />
                </span>
                <small>{counts[item.key].count > 0 ? money(counts[item.key].total) : item.hint}</small>
              </button>
            ))}
          </section>

          <section id="pay-toolbar" className="pay-toolbar" aria-label="Filter invoices">
            <div className="pay-tabs" role="group" aria-label="Stage filter">
              {[{ key: 'all', label: 'All' }, ...STAGES].map((item) => (
                <button key={item.key} type="button" className={stage === item.key ? 'is-active' : ''} aria-pressed={stage === item.key} onClick={() => setStage(item.key)}>
                  {item.label}
                  <b>{item.key === 'all' ? invoices.length : counts[item.key].count}</b>
                </button>
              ))}
            </div>
            <label className="pay-search">
              <Search size={15} aria-hidden="true" />
              <input type="search" placeholder="Search invoice, client or reference" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search invoices" />
            </label>
          </section>

          <section id="pay-list" className="pay-list" aria-label="Invoices">
            {visible.length === 0 ? (
              <div className="pay-empty">
                <FileCheck2 size={28} aria-hidden="true" />
                <h2>Nothing here</h2>
                <p>{invoices.length === 0 ? 'No invoices have been raised yet.' : 'No invoices match this filter.'}</p>
              </div>
            ) : visible.map((invoice) => {
              const meta = STAGE_BY_KEY[invoice.status];
              const Icon = meta?.icon ?? Receipt;
              return (
                <article key={invoice.id} className={`pay-card is-${meta?.tone ?? 'green'}`}>
                  <button type="button" className="pay-card__main" onClick={() => openInvoice(invoice.id)} aria-label={`Open ${invoice.invoiceNumber}`}>
                    <span className="pay-card__icon" aria-hidden="true"><Icon size={18} /></span>
                    <span className="pay-card__copy">
                      <b>{invoice.invoiceNumber}</b>
                      <span>{invoice.title}</span>
                      <small>{invoice.client} · {invoice.date}</small>
                    </span>
                    <span className="pay-card__amount">{invoice.amount}</span>
                    <StatusPill status={invoice.status} />
                  </button>
                  {invoice.status === 'Awaiting verification' && (
                    <button type="button" className="pay-cta" onClick={() => openVerify(invoice.id)}>Verify</button>
                  )}
                  {invoice.status === 'Verified' && !invoice.receiptNumber && (
                    <button type="button" className="pay-cta is-blue" onClick={() => openInvoice(invoice.id)}>Release receipt</button>
                  )}
                </article>
              );
            })}
          </section>
        </>
      ) : isLoading ? (
        <LoadingSkeleton label="Loading invoices…" variant="invoices" />
      ) : error ? (
        <div className="pay-empty" role="alert">
          <CircleAlert size={28} aria-hidden="true" />
          <h2>Payments unavailable</h2>
          <p>{error.message || 'Could not load invoices from the backend.'}</p>
          <button type="button" className="btn btn-primary" onClick={() => void refetch()} disabled={isFetching}>Retry</button>
        </div>
      ) : null}

      <DialogPrimitive.Root open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelectedId(null); }}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="pay-overlay" />
          <DialogPrimitive.Content className="pay-drawer" aria-describedby={undefined}>
            {selected && (
              <>
                <header className="pay-drawer__head">
                  <div>
                    <DialogPrimitive.Title>{selected.invoiceNumber}</DialogPrimitive.Title>
                    <p>Issued {selected.date}</p>
                  </div>
                  <StatusPill status={selected.status} />
                  <DialogPrimitive.Close className="pay-drawer__close" aria-label="Close invoice"><X size={18} /></DialogPrimitive.Close>
                </header>

                <div className="pay-drawer__body">
                  <div className="pay-amount">
                    <span>Invoice amount</span>
                    <strong>{selected.amount}</strong>
                    <small>{selected.title}</small>
                  </div>
                  <dl className="pay-facts">
                    <div><dt>Client</dt><dd>{selected.client}</dd></div>
                    <div><dt>Bank reference</dt><dd className="is-mono">{selected.paymentReference || 'None on record'}</dd></div>
                    {selected.paymentProof && (
                      <>
                        <div><dt>Amount on proof</dt><dd>{selected.paymentProof.amount != null ? money(selected.paymentProof.amount) : 'Not provided'}</dd></div>
                        <div><dt>Paid on</dt><dd>{selected.paymentProof.paidOn || 'Not provided'}</dd></div>
                      </>
                    )}
                    {selected.receiptNumber && <div><dt>Official receipt</dt><dd className="is-mono">{selected.receiptNumber}</dd></div>}
                  </dl>

                  {selected.paymentProof && (
                    <button type="button" className="pay-ghost" onClick={downloadProof} disabled={proofDownload.isPending}>
                      <Download size={15} />{proofDownload.isPending ? 'Downloading…' : 'Download payment proof'}
                    </button>
                  )}

                  {selected.status === 'Pending evidence' && (
                    <div className="pay-note is-amber">
                      <b><Clock3 size={14} /> Waiting for the client</b>
                      <p>{selected.paymentProof?.status === 'REJECTED'
                        ? `Previous proof rejected${selected.paymentProof.rejectionReason ? `: ${selected.paymentProof.rejectionReason}` : '.'} A new proof is needed.`
                        : 'No payment proof has been uploaded yet.'}</p>
                    </div>
                  )}

                  {selected.status === 'Awaiting verification' && (
                    <div className="pay-note is-amber">
                      <b><Hourglass size={14} /> Review the proof</b>
                      <label htmlFor="pay-reason">Rejection reason <small>(needed only to reject)</small></label>
                      <textarea id="pay-reason" rows={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Explain what needs to be corrected" />
                    </div>
                  )}

                  {selected.status === 'Verified' && !selected.receiptNumber && (
                    <div className="pay-note is-green">
                      <b><BadgeCheck size={14} /> Payment verified</b>
                      <p>You can now release the official stamped receipt.</p>
                    </div>
                  )}

                  {actionError && <p className="pay-error" role="alert"><CircleAlert size={14} />{actionError}</p>}
                </div>

                <footer className="pay-drawer__foot">
                  {selected.status === 'Awaiting verification' && (
                    <>
                      <button type="button" className="pay-ghost" onClick={rejectProof} disabled={!selected.paymentProof?.id || !reason.trim() || reject.isPending}>
                        {reject.isPending ? 'Rejecting…' : 'Reject proof'}
                      </button>
                      <button type="button" className="pay-primary" onClick={() => openVerify(selected.id)}>Verify payment</button>
                    </>
                  )}
                  {selected.status === 'Verified' && !selected.receiptNumber && (
                    <button type="button" className="pay-primary" onClick={releaseReceipt} disabled={release.isPending}>
                      <Stamp size={15} />{release.isPending ? 'Releasing…' : 'Release official receipt'}
                    </button>
                  )}
                  {selected.status === 'Receipted' && (
                    <button type="button" className="pay-primary" onClick={downloadReceipt} disabled={receiptDownload.isPending}>
                      <Download size={15} />{receiptDownload.isPending ? 'Downloading…' : 'Download receipt'}
                    </button>
                  )}
                </footer>
              </>
            )}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <DialogPrimitive.Root open={Boolean(verifying)} onOpenChange={(open) => { if (!open) setVerifyId(null); }}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="pay-overlay" />
          <DialogPrimitive.Content className="pay-modal" aria-describedby="pay-verify-desc">
            {verifying && (() => {
              const proof = verifying.paymentProof;
              const proofAmount = proof?.amount != null ? Number(proof.amount) : null;
              const matches = proofAmount !== null && proofAmount === verifying.amountNumeric;
              return (
                <>
                  <div className="pay-modal__hero">
                    <span className="pay-modal__seal" aria-hidden="true"><ShieldCheck size={28} /></span>
                    <DialogPrimitive.Title>Verify payment</DialogPrimitive.Title>
                    <p id="pay-verify-desc">{verifying.invoiceNumber} · {verifying.client}</p>
                    <DialogPrimitive.Close className="pay-modal__close" aria-label="Close"><X size={18} /></DialogPrimitive.Close>
                  </div>
                  <div className="pay-modal__body">
                    <div className="pay-compare">
                      <div><span>Invoice amount</span><strong>{verifying.amount}</strong></div>
                      <span className={`pay-compare__badge ${matches ? 'is-green' : 'is-amber'}`}>
                        {matches ? <BadgeCheck size={16} /> : <CircleAlert size={16} />}
                        {matches ? 'Matches' : proofAmount === null ? 'No amount' : 'Differs'}
                      </span>
                      <div><span>Amount on proof</span><strong>{proofAmount === null ? 'Not provided' : money(proofAmount)}</strong></div>
                    </div>
                    <dl className="pay-facts">
                      <div><dt>Service</dt><dd>{verifying.title}</dd></div>
                      <div><dt>Bank reference</dt><dd className="is-mono">{verifying.paymentReference || 'None on record'}</dd></div>
                      <div><dt>Paid on</dt><dd>{proof?.paidOn || 'Not provided'}</dd></div>
                    </dl>
                    <button type="button" className="pay-ghost" onClick={downloadVerifyProof} disabled={!proof || proofDownload.isPending}>
                      <Download size={15} />{proofDownload.isPending ? 'Downloading…' : 'Open payment proof'}
                    </button>
                    <label className="pay-check">
                      <input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} />
                      <span>I confirm <strong>{verifying.amount}</strong> has cleared in the Makerere UniPod operating account.</span>
                    </label>
                    {actionError && <p className="pay-error" role="alert"><CircleAlert size={14} />{actionError}</p>}
                  </div>
                  <div className="pay-modal__foot">
                    <DialogPrimitive.Close className="pay-ghost">Cancel</DialogPrimitive.Close>
                    <button type="button" className="pay-primary" onClick={confirmVerify} disabled={!acknowledged || verify.isPending}>
                      <BadgeCheck size={16} />{verify.isPending ? 'Verifying…' : 'Confirm verification'}
                    </button>
                  </div>
                </>
              );
            })()}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <PageGuide guide={guide} steps={GUIDE_STEPS} label="Payment verification" titleId="pay-guide" />
    </div>
  );
}
