import { useEffect, useState } from 'react';
import {
  Folder,
  FileText,
  RotateCw,
  Wrench,
  Calendar,
  ChevronRight,
  ArrowRight,
  X,
  DollarSign,
  TrendingUp,
  Clock,
  Building2,
  Landmark,
} from 'lucide-react';
import { useFinanceOverview } from '@/hooks/useOverview';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import { PageHeroBanner } from '@/components/PageHeroBanner';
import './FinanceOverviewPage.css';
import { PageGuide, PageGuideTrigger, usePageGuide } from '@/components/PageGuide';

const GUIDE_KEY = 'finance-overview-guide-dismissed';
const GUIDE_STEPS = [
  {
    target: '.fin-hero .inbox-hero-actions',
    title: 'Your finance overview',
    description: 'A live summary of operations, payments and what needs attention today.',
  },
  {
    target: '.fin-metrics',
    title: 'Key numbers',
    description: 'These cards show the headline figures for income, bookings and open items.',
  },
  {
    target: '.fin-middle',
    title: 'Pipeline and next steps',
    description: 'See where requests sit in the pipeline and which items need your attention first. Select one to see more.',
  },
  {
    target: '.fin-bottom',
    title: 'Income, facilities and activity',
    description: 'Month-to-date income, what facilities are in use right now, and the latest activity.',
  },
];

const METRIC_ICONS = { Folder, FileText, RotateCw, Wrench, Calendar };
const METRIC_TONES = ['green', 'amber', 'blue', 'rose', 'green'];

/**
 * Finance Officer - Overview Page
 * Finance Officer dashboard driven entirely by the /finance/overview endpoint.
 * Displays operations KPIs, innovation pipeline at a glance, priority items needing attention,
 * month-to-date income analytics, live facility occupancy, and recent activity log.
 */
export function FinanceOverviewPage({ token, onUnauthorized }) {
  const { data: overview, isLoading, isError, error, refetch } = useFinanceOverview(token);

  // Modal interaction states
  const [selectedAttentionItem, setSelectedAttentionItem] = useState(null);
  const [showReportsModal, setShowReportsModal] = useState(false);
  const [showIncomeModal, setShowIncomeModal] = useState(false);
  const [selectedFacility, setSelectedFacility] = useState(null);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      setSelectedAttentionItem(null);
      setShowReportsModal(false);
      setShowIncomeModal(false);
      setSelectedFacility(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const guide = usePageGuide({ storageKey: GUIDE_KEY, steps: GUIDE_STEPS, ready: Boolean(overview) });

  if (error?.status === 401) {
    onUnauthorized?.();
  }

  if (isLoading && !overview) {
    return <LoadingSkeleton label="Loading finance and operational overview…" variant="dashboard" />;
  }

  if (isError) {
    return (
      <div className="api-error api-error-banner" role="alert">
        <span>{error instanceof Error ? error.message : 'Could not load the finance overview.'}</span>
        <button type="button" className="btn btn-outline" onClick={() => void refetch()}>
          Retry
        </button>
      </div>
    );
  }

  if (!overview) return null;

  const {
    eyebrow,
    greeting,
    subtitle,
    metrics,
    pipelineStages,
    needsAttention,
    income,
    facilities,
    recentActivities,
  } = overview;

  const pipelineTotal = pipelineStages.reduce((total, stage) => total + Number(stage.count || 0), 0);

  return (
    <div className="live-page page-enter fin-page">
      <PageGuide guide={guide} steps={GUIDE_STEPS} label='Finance overview' titleId='finance-overview-guide' />
      <PageHeroBanner
        id="finance-overview-title"
        className="fin-hero"
        eyebrow={eyebrow}
        title={greeting}
        description={subtitle}
        metaPrimary="Live operations data"
        metaSecondary={income.currency ? `Amounts in ${income.currency}` : undefined}
        icon={Landmark}
        statValue={needsAttention.length}
        statLabel="open next steps"
        actions={<PageGuideTrigger guide={guide} />}
      />

      <section aria-label="Key Performance Indicators" className="fin-metrics">
        {metrics.map((card, index) => {
          const Icon = METRIC_ICONS[card.icon] ?? TrendingUp;
          return (
            <article key={card.id} className={`fin-metric is-${METRIC_TONES[index % METRIC_TONES.length]}`}>
              <span className="fin-metric__icon" aria-hidden="true"><Icon size={19} /></span>
              <p>{card.label}</p>
              <strong>{card.value}</strong>
              <small>{card.subtext}</small>
            </article>
          );
        })}
      </section>

      <section aria-label="Operations Pipeline and Action Items" className="fin-middle">
        <div className="fin-card">
          <header className="fin-card__head">
            <div>
              <h2>Pipeline at a glance</h2>
              <p>A flexible guide, not a fixed sequence.</p>
            </div>
            <button type="button" className="fin-link" onClick={() => setShowReportsModal(true)}>
              Open reports <ArrowRight size={14} aria-hidden="true" />
            </button>
          </header>
          <div className="fin-stages">
            {pipelineStages.map((stage) => (
              <div key={stage.key} className="fin-stage">
                <span>{stage.label}</span>
                <b>{stage.count}</b>
                <i aria-hidden="true">
                  <i style={{ width: `${pipelineTotal ? (Number(stage.count) / pipelineTotal) * 100 : 0}%` }} />
                </i>
              </div>
            ))}
          </div>
        </div>

        <div className="fin-card">
          <header className="fin-card__head">
            <div>
              <h2>Needs attention</h2>
              <p>{needsAttention.length} items with an open next step</p>
            </div>
          </header>
          <div className="fin-attention">
            {needsAttention.map((item) => (
              <button type="button" key={item.id} onClick={() => setSelectedAttentionItem(item)}>
                <span className="fin-index">{item.index}</span>
                <span className="fin-attention__copy">
                  <b>{item.title}</b>
                  <small>{item.subtext}</small>
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </section>

      <section aria-label="Financials, Facilities, and Activity" className="fin-bottom">
        <div className="fin-card fin-income" onClick={() => setShowIncomeModal(true)}>
          <header className="fin-card__head">
            <h2>Income (month to date)</h2>
            <span className="fin-card__icon" aria-hidden="true"><DollarSign size={17} /></span>
          </header>
          <strong className="fin-income__amount">{income.amountFormatted}</strong>
          <p className="fin-income__note">{income.subtext}</p>
          <button type="button" className="fin-link">
            View breakdown <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>

        <div className="fin-card">
          <header className="fin-card__head">
            <h2>Facilities right now</h2>
            <span className="fin-card__icon" aria-hidden="true"><Building2 size={17} /></span>
          </header>
          <div className="fin-facilities">
            {facilities.map((facility) => (
              <button type="button" key={facility.id} onClick={() => setSelectedFacility(facility)}>
                <span>
                  <b>{facility.name}</b>
                  <small>
                    {facility.bookings} {facility.bookings === 1 ? 'booking' : 'bookings'}
                  </small>
                </span>
                <i aria-hidden="true"><i style={{ width: `${facility.percentage}%` }} /></i>
              </button>
            ))}
          </div>
        </div>

        <div className="fin-card">
          <header className="fin-card__head">
            <h2>Recent activity</h2>
            <span className="fin-card__icon" aria-hidden="true"><Clock size={17} /></span>
          </header>
          <ol className="fin-activity">
            {recentActivities.map((act) => (
              <li key={act.id}>
                <div>
                  <b>{act.actor}</b> <span>{act.action}</span> <b>{act.target}</b>
                  {act.actionSuffix && <span> {act.actionSuffix}</span>}
                </div>
                <small>{act.timestamp}</small>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {selectedAttentionItem && (
        <Modal
          title={selectedAttentionItem.title}
          subtitle={`Code: ${selectedAttentionItem.code}`}
          onClose={() => setSelectedAttentionItem(null)}
          actions={(
            <>
              <button type="button" className="btn btn-outline" onClick={() => setSelectedAttentionItem(null)}>
                Dismiss
              </button>
              <button
                type="button"
                className="btn fin-btn-primary"
                onClick={() => {
                  alert(`Navigating to case file: ${selectedAttentionItem.code}`);
                  setSelectedAttentionItem(null);
                }}
              >
                Open case file
              </button>
            </>
          )}
        >
          <dl className="fin-facts">
            <div><dt>Current next step</dt><dd>{selectedAttentionItem.subtext}</dd></div>
            <div><dt>Assigned sector</dt><dd>{selectedAttentionItem.sector}</dd></div>
            <div><dt>Category</dt><dd className="fin-capitalize">{selectedAttentionItem.category} submission</dd></div>
          </dl>
        </Modal>
      )}

      {showReportsModal && (
        <Modal
          title="Pipeline Analytics & Reports"
          subtitle="Performance breakdown across active submission pipelines"
          onClose={() => setShowReportsModal(false)}
        >
          <dl className="fin-facts">
            {pipelineStages.map((stage) => (
              <div key={stage.key}><dt>{stage.label}</dt><dd className="fin-big">{stage.count}</dd></div>
            ))}
          </dl>
        </Modal>
      )}

      {showIncomeModal && (
        <Modal
          title="Month-to-Date Revenue Breakdown"
          subtitle={`Total: ${income.amountFormatted} (${income.subtext})`}
          onClose={() => setShowIncomeModal(false)}
        >
          <ul className="fin-breakdown">
            {income.bars.map((bar) => (
              <li key={bar.label}>
                <b>{bar.label}</b>
                <span>
                  <b>{bar.value}%</b>
                  <small>{income.currency} · of month-to-date volume</small>
                </span>
              </li>
            ))}
          </ul>
        </Modal>
      )}

      {selectedFacility && (
        <Modal
          title={selectedFacility.name}
          subtitle={`Active Bookings: ${selectedFacility.bookings} of ${selectedFacility.capacity} slots`}
          onClose={() => setSelectedFacility(null)}
        >
          <p className="fin-modal__text">
            {selectedFacility.bookings > 0
              ? `${selectedFacility.name} currently has ${selectedFacility.bookings} scheduled sessions today. Equipment calibration is up to date.`
              : `${selectedFacility.name} has no bookings right now and is available for ad-hoc reservation.`}
          </p>
        </Modal>
      )}
    </div>
  );
}

function Modal({ title, subtitle, onClose, actions, children }) {
  return (
    <div className="fin-overlay" onClick={onClose}>
      <div
        className="fin-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <h3>{title}</h3>
            <small>{subtitle}</small>
          </div>
          <button type="button" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </header>
        {children}
        <footer>
          {actions ?? (
            <button type="button" className="btn btn-outline" onClick={onClose}>Close</button>
          )}
        </footer>
      </div>
    </div>
  );
}
