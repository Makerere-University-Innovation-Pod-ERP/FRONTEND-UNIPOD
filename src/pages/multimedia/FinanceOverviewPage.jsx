import { useState } from 'react';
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
  CheckCircle,
  Building2,
  AlertCircle,
} from 'lucide-react';
import { accountFullName, useMe } from '@/hooks/useMe';
import { useFinanceOverview } from '@/hooks/useOverview';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';

/**
 * Replaces the name in a backend greeting ("Good morning, Daniel.") with the
 * signed-in account's full name, while keeping the backend's salutation.
 */
function greetingWithFullName(greeting, fullName) {
  const name = fullName.trim();
  if (!name) {
    const comma = greeting.indexOf(',');
    const greetingName = comma === -1 ? '' : greeting.slice(comma + 1).trim();
    return greetingName.includes('@') ? `${greeting.slice(0, comma).trim()}.` : greeting;
  }
  const comma = greeting.indexOf(',');
  if (comma === -1) return `${greeting.replace(/[.\s]+$/, '')}, ${name}.`;
  return `${greeting.slice(0, comma + 1)} ${name}.`;
}

/**
 * Finance Officer - Overview Page
 * Role-based dashboard tailored for Daniel Kato, Finance Officer.
 * Displays operations KPIs, innovation pipeline at a glance, priority items needing attention,
 * month-to-date income analytics, live facility occupancy, and recent activity log.
 */
export function FinanceOverviewPage({ token, onUnauthorized }) {
  const { data: overview, isLoading, isError, error, refetch } = useFinanceOverview(token);
  const { data: me } = useMe(token);

  // Modal interaction states
  const [selectedAttentionItem, setSelectedAttentionItem] = useState(null);
  const [showReportsModal, setShowReportsModal] = useState(false);
  const [showIncomeModal, setShowIncomeModal] = useState(false);
  const [selectedFacility, setSelectedFacility] = useState(null);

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

  const {
    eyebrow = 'FINANCE OFFICER',
    greeting = 'Good morning, Daniel.',
    subtitle = "Here's what's moving across the innovation pipeline and UniPod operations today.",
    metrics = [],
    pipelineStages = [],
    needsAttention = [],
    income = {},
    facilities = [],
    recentActivities = [],
  } = overview || {};
  const greetingText = greetingWithFullName(greeting, accountFullName(me));
  const maxIncomeBarValue = Math.max(0, ...(income.bars ?? []).map((bar) => bar.value));
  const hasRawIncomeBarValues = maxIncomeBarValue > 100;

  // Render metric icon dynamically based on card spec
  const renderMetricIcon = (iconName, variant) => {
    const isSpecialVariant = variant === 'forest' || variant === 'burgundy';
    const badgeStyle = {
      width: 32,
      height: 32,
      borderRadius: '50%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: isSpecialVariant ? 'rgba(255, 255, 255, 0.12)' : 'var(--green-bg)',
      color: isSpecialVariant ? '#ffffff' : 'var(--green)',
    };

    switch (iconName) {
      case 'Folder':
        return (
          <div style={badgeStyle}>
            <Folder size={15} />
          </div>
        );
      case 'FileText':
        return (
          <div style={badgeStyle}>
            <FileText size={15} />
          </div>
        );
      case 'RotateCw':
        return (
          <div style={badgeStyle}>
            <RotateCw size={15} />
          </div>
        );
      case 'Wrench':
        return (
          <div style={badgeStyle}>
            <Wrench size={15} />
          </div>
        );
      case 'Calendar':
        return (
          <div style={badgeStyle}>
            <Calendar size={15} />
          </div>
        );
      default:
        return (
          <div style={badgeStyle}>
            <TrendingUp size={15} />
          </div>
        );
    }
  };

  return (
    <div style={{ maxWidth: '1440px', margin: '0 auto', paddingBottom: '32px' }}>
      <header className="finance-overview-hero">
        <div className="finance-overview-hero-copy">
          <p className="finance-overview-hero-eyebrow">
            <span className="finance-overview-hero-mark" aria-hidden="true" />
            <span>{eyebrow}</span>
            <span className="finance-overview-hero-divider" aria-hidden="true" />
            <span className="finance-overview-hero-context">DAILY OPERATIONS</span>
          </p>
          <h1>{greetingText}</h1>
          <p className="finance-overview-hero-subtitle">{subtitle}</p>
          <div className="finance-overview-hero-caption">
            <span className="finance-overview-hero-caption-icon"><CheckCircle size={14} /></span>
            <span>Finance overview</span>
            <span className="finance-overview-hero-caption-separator" aria-hidden="true">·</span>
            <span>UniPod operations</span>
          </div>
        </div>

        <div className="finance-overview-hero-art" aria-hidden="true">
          <div className="finance-overview-hero-art-header">
            <span>FINANCE · OVERVIEW</span>
            <span className="finance-overview-hero-art-icon"><TrendingUp size={17} /></span>
          </div>
          <div className="finance-overview-hero-art-chart">
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <svg viewBox="0 0 260 74" preserveAspectRatio="none">
              <path d="M2 62 C28 56 36 42 61 48 S97 64 122 42 S158 36 177 27 S218 35 258 8" />
            </svg>
          </div>
          <div className="finance-overview-hero-art-footer">
            <span>Operations, in focus</span>
            <span className="finance-overview-hero-art-dot" />
          </div>
        </div>
      </header>

      {/* Row 1: 5 KPI Metric Cards */}
      <section aria-label="Key Performance Indicators" className="overview-metric-grid">
        {metrics.map((card) => {
          const isForest = card.variant === 'forest';
          const isBurgundy = card.variant === 'burgundy';
          const cardClass = isForest
            ? 'overview-metric-card card-forest'
            : isBurgundy
            ? 'overview-metric-card card-burgundy'
            : 'overview-metric-card card-default';

          const labelColor = isForest || isBurgundy ? '#ffffff' : '#6b7280';
          const valueColor = isForest || isBurgundy ? '#ffffff' : '#111827';
          const subtextColor = isForest || isBurgundy ? '#ffffff' : '#6b7280';

          return (
            <div key={card.id} className={cardClass}>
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
                {renderMetricIcon(card.icon, card.variant)}
              </div>

              <div style={{ margin: '14px 0 6px' }}>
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

              <div style={{ fontSize: '12px', color: subtextColor, fontWeight: 500 }}>
                {card.subtext}
              </div>
            </div>
          );
        })}
      </section>

      {/* Row 2: Pipeline at a glance & Needs attention */}
      <section aria-label="Operations Pipeline and Action Items" className="overview-middle-grid">
        {/* Left: Pipeline at a glance */}
        <div className="overview-panel-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '18px' }}>
              <div>
                <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--ink)', margin: '0 0 3px 0' }}>
                  Pipeline at a glance
                </h2>
                <p style={{ fontSize: '12px', color: 'var(--muted)', margin: 0 }}>
                  A flexible guide, not a fixed sequence.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReportsModal(true)}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  fontSize: '12px',
                  fontWeight: 600,
                  color: 'var(--green)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                Open reports <ArrowRight size={13} />
              </button>
            </div>

            {/* 6 Sub-boxes */}
            <div className="overview-pipeline-subgrid">
              {pipelineStages.map((stage) => (
                <div key={stage.key} className="overview-subbox">
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      letterSpacing: '0.05em',
                      color: 'var(--muted)',
                      textTransform: 'uppercase',
                    }}
                  >
                    {stage.label}
                  </span>
                  <span
                    style={{
                      fontSize: '24px',
                      fontWeight: 700,
                      color: 'var(--ink)',
                      marginTop: '6px',
                      lineHeight: 1,
                    }}
                  >
                    {stage.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Needs attention */}
        <div className="overview-panel-card">
          <div style={{ marginBottom: '14px' }}>
            <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--ink)', margin: '0 0 3px 0' }}>
              Needs attention
            </h2>
            <p style={{ fontSize: '12px', color: 'var(--muted)', margin: 0 }}>
              {needsAttention.length} items with an open next step
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {needsAttention.map((item) => (
              <button
                type="button"
                key={item.id}
                onClick={() => setSelectedAttentionItem(item)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  width: '100%',
                  padding: '9px 10px',
                  borderRadius: '10px',
                  border: '1px solid transparent',
                  background: 'transparent',
                  textAlign: 'left',
                  cursor: 'pointer',
                  transition: 'background-color .12s ease, border-color .12s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--surface-raised)';
                  e.currentTarget.style.borderColor = 'var(--border)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'transparent';
                  e.currentTarget.style.borderColor = 'transparent';
                }}
              >
                {/* Index Pill */}
                <div
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: '50%',
                    background: 'var(--green-bg)',
                    color: 'var(--green)',
                    fontSize: '11px',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    marginRight: '12px',
                  }}
                >
                  {item.index}
                </div>

                {/* Content */}
                <div style={{ flex: 1, minWidth: 0, paddingRight: '8px' }}>
                  <div
                    style={{
                      fontSize: '13px',
                      fontWeight: 600,
                      color: 'var(--ink)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.title}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--muted)', marginTop: '2px' }}>
                    {item.subtext}
                  </div>
                </div>

                {/* Chevron */}
                <ChevronRight size={15} style={{ color: 'var(--muted)', flexShrink: 0 }} />
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Row 3: Income, Facilities, Recent Activity */}
      <section aria-label="Financials, Facilities, and Activity" className="overview-bottom-grid">
        {/* Card 1: Income (month to date) */}
        <div
          className="overview-panel-card finance-insight-card finance-income-card"
          role="button"
          tabIndex={0}
          onClick={() => setShowIncomeModal(true)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              setShowIncomeModal(true);
            }
          }}
          title="Click to view detailed invoices breakdown"
        >
          <div className="finance-insight-heading">
            <div>
              <span className="finance-insight-kicker">FINANCE SNAPSHOT</span>
              <h2 id="finance-income-title">Income this month</h2>
            </div>
            <span className="finance-insight-icon finance-insight-icon--income" aria-hidden="true">
              <DollarSign size={19} />
            </span>
          </div>

          <div className="finance-income-total">
            <span className="finance-income-amount">
              {income.amountFormatted}
            </span>
            <span className="finance-income-period">MONTH TO DATE</span>
          </div>

          <div className="finance-income-chart" role="img" aria-label="Income volume by week">
            {income.bars?.map((bar, idx) => {
              const value = Math.max(0, bar.value);
              const height = hasRawIncomeBarValues
                ? (value / maxIncomeBarValue) * 100
                : Math.min(value, 100);

              return (
                <span className="finance-income-column" key={idx} title={
                  hasRawIncomeBarValues
                    ? `${bar.label}: ${bar.value.toLocaleString()} volume`
                    : `${bar.label}: ${bar.value}% volume`
                }>
                  <span className="finance-income-column-track">
                    <span
                      className={[
                        'finance-income-bar',
                        height === 0 ? 'finance-income-bar--empty' : '',
                        bar.label.toLowerCase() === 'current' ? 'finance-income-bar--current' : '',
                      ].filter(Boolean).join(' ')}
                      style={{ height: `${height}%` }}
                    />
                  </span>
                  <span className="finance-income-column-label">{bar.label}</span>
                </span>
              );
            })}
          </div>

          <div className="finance-insight-footer">
            {income.subtext}
            <span className="finance-insight-link">View breakdown <ArrowRight size={14} /></span>
          </div>
        </div>

        {/* Card 2: Facilities right now */}
        <div className="overview-panel-card finance-insight-card finance-facilities-card">
          <div className="finance-insight-heading">
            <div>
              <span className="finance-insight-kicker">SPACE & CAPACITY</span>
              <h2>Facilities right now</h2>
            </div>
            <span className="finance-insight-icon" aria-hidden="true">
              <Building2 size={19} />
            </span>
          </div>

          <div className="finance-facility-list">
            {facilities.map((facility) => {
              const percentage = Math.min(100, Math.max(0, facility.percentage));

              return (
                <button
                  type="button"
                  className="finance-facility-row"
                  key={facility.id}
                  onClick={() => setSelectedFacility(facility)}
                  title={`Click to view ${facility.name} bookings`}
                >
                  <span className="finance-facility-row-heading">
                    <span className="finance-facility-name">{facility.name}</span>
                    <span className="finance-facility-bookings">
                      {facility.bookings} {facility.bookings === 1 ? 'booking' : 'bookings'}
                    </span>
                  </span>
                  <span className="finance-facility-progress">
                    <span
                      className="finance-facility-progress-value"
                      role="progressbar"
                      aria-label={`${facility.name} capacity used`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={percentage}
                      style={{ width: `${percentage}%` }}
                    />
                  </span>
                  <span className="finance-facility-caption">{percentage}% capacity used</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Card 3: Recent activity */}
        <div className="overview-panel-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>
              Recent activity
            </h2>
            <Clock size={16} style={{ color: 'var(--muted)' }} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {recentActivities.map((act) => (
              <div key={act.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: 'var(--green)',
                    marginTop: '5px',
                    flexShrink: 0,
                  }}
                />
                <div style={{ fontSize: '12px', lineHeight: 1.45 }}>
                  <span style={{ fontWeight: 600, color: 'var(--ink)' }}>{act.actor}</span>{' '}
                  <span style={{ color: 'var(--ink-soft)' }}>{act.action}</span>{' '}
                  <span style={{ fontWeight: 600, color: 'var(--ink)' }}>{act.target}</span>
                  {act.actionSuffix && (
                    <span style={{ color: 'var(--ink-soft)' }}> {act.actionSuffix}</span>
                  )}
                  <div style={{ fontSize: '11px', color: 'var(--muted)', marginTop: '2px' }}>
                    {act.timestamp}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Modal: Attention Item Details */}
      {selectedAttentionItem && (
        <div className="modal-backdrop" onClick={() => setSelectedAttentionItem(null)}>
          <div
            className="modal-content"
            style={{ maxWidth: '520px', borderRadius: '16px', padding: '24px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    background: 'var(--green-bg)',
                    color: 'var(--green)',
                    fontSize: '12px',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {selectedAttentionItem.index}
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: 'var(--ink)' }}>
                    {selectedAttentionItem.title}
                  </h3>
                  <small style={{ color: 'var(--muted)' }}>Code: {selectedAttentionItem.code}</small>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAttentionItem(null)}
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
                    Current Next Step
                  </span>
                  <strong style={{ color: 'var(--ink)' }}>{selectedAttentionItem.subtext}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--muted)', display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase' }}>
                    Assigned Sector
                  </span>
                  <strong style={{ color: 'var(--ink)' }}>{selectedAttentionItem.sector}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--muted)', display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase' }}>
                    Category
                  </span>
                  <strong style={{ color: 'var(--ink)', textTransform: 'capitalize' }}>
                    {selectedAttentionItem.category} submission
                  </strong>
                </div>
                <div>
                  <span style={{ color: 'var(--muted)', display: 'block', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase' }}>
                    Assigned Officer
                  </span>
                  <strong style={{ color: 'var(--ink)' }}>Daniel Kato (Finance)</strong>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSelectedAttentionItem(null)}
              >
                Dismiss
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  alert(`Navigating to case file: ${selectedAttentionItem.code}`);
                  setSelectedAttentionItem(null);
                }}
              >
                Open case file
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Open Reports Overview */}
      {showReportsModal && (
        <div className="modal-backdrop" onClick={() => setShowReportsModal(false)}>
          <div
            className="modal-content"
            style={{ maxWidth: '580px', borderRadius: '16px', padding: '24px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: 'var(--ink)' }}>
                  Pipeline Analytics & Reports
                </h3>
                <small style={{ color: 'var(--muted)' }}>
                  Performance breakdown across active submission pipelines
                </small>
              </div>
              <button
                type="button"
                onClick={() => setShowReportsModal(false)}
                className="icon-button"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '20px' }}>
              <div style={{ background: 'var(--surface-raised)', borderRadius: '12px', padding: '14px', textAlign: 'center' }}>
                <span style={{ fontSize: '11px', color: 'var(--muted)', textTransform: 'uppercase', fontWeight: 600 }}>Active Cases</span>
                <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--green)', marginTop: '4px' }}>8</div>
              </div>
              <div style={{ background: 'var(--surface-raised)', borderRadius: '12px', padding: '14px', textAlign: 'center' }}>
                <span style={{ fontSize: '11px', color: 'var(--muted)', textTransform: 'uppercase', fontWeight: 600 }}>Avg. Velocity</span>
                <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--green)', marginTop: '4px' }}>4.2 d</div>
              </div>
              <div style={{ background: 'var(--surface-raised)', borderRadius: '12px', padding: '14px', textAlign: 'center' }}>
                <span style={{ fontSize: '11px', color: 'var(--muted)', textTransform: 'uppercase', fontWeight: 600 }}>Resolution Rate</span>
                <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--green)', marginTop: '4px' }}>92%</div>
              </div>
            </div>

            <p style={{ fontSize: '13px', color: 'var(--ink-soft)', lineHeight: 1.5, margin: '0 0 20px 0' }}>
              All 10 recorded submissions are indexed across Mak engineering faculties. Revenue verification and MOU renewal checks are on track.
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowReportsModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Income Invoices Breakdown */}
      {showIncomeModal && (
        <div className="modal-backdrop" onClick={() => setShowIncomeModal(false)}>
          <div
            className="modal-content"
            style={{ maxWidth: '580px', borderRadius: '16px', padding: '24px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: 'var(--ink)' }}>
                  Month-to-Date Revenue Breakdown
                </h3>
                <small style={{ color: 'var(--muted)' }}>
                  Total: {income.amountFormatted} ({income.subtext})
                </small>
              </div>
              <button
                type="button"
                onClick={() => setShowIncomeModal(false)}
                className="icon-button"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderRadius: '10px', background: 'var(--surface-raised)', border: '1px solid var(--border)' }}>
                <div>
                  <strong style={{ fontSize: '13px', color: 'var(--ink)' }}>INV-2026-041 · Studio Hire</strong>
                  <div style={{ fontSize: '11px', color: 'var(--muted)' }}>Kampala AgriTech Collective · Verified</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong style={{ fontSize: '13px', color: 'var(--green)' }}>UGX 550,000</strong>
                  <div style={{ fontSize: '10px', color: 'var(--green)', display: 'flex', alignItems: 'center', gap: '3px', justifyContent: 'flex-end' }}>
                    <CheckCircle size={10} /> Verified
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderRadius: '10px', background: 'var(--surface-raised)', border: '1px solid var(--border)' }}>
                <div>
                  <strong style={{ fontSize: '13px', color: 'var(--ink)' }}>INV-2026-039 · CNC Prototyping</strong>
                  <div style={{ fontSize: '11px', color: 'var(--muted)' }}>EcoBuild Uganda Ltd · Verified</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong style={{ fontSize: '13px', color: 'var(--green)' }}>UGX 420,000</strong>
                  <div style={{ fontSize: '10px', color: 'var(--green)', display: 'flex', alignItems: 'center', gap: '3px', justifyContent: 'flex-end' }}>
                    <CheckCircle size={10} /> Verified
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderRadius: '10px', background: 'var(--surface-raised)', border: '1px solid var(--border)' }}>
                <div>
                  <strong style={{ fontSize: '13px', color: 'var(--ink)' }}>INV-2026-037 · Media Production</strong>
                  <div style={{ fontSize: '11px', color: 'var(--muted)' }}>Makerere Health Sciences · Verified</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong style={{ fontSize: '13px', color: 'var(--green)' }}>UGX 380,000</strong>
                  <div style={{ fontSize: '10px', color: 'var(--green)', display: 'flex', alignItems: 'center', gap: '3px', justifyContent: 'flex-end' }}>
                    <CheckCircle size={10} /> Verified
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderRadius: '10px', background: 'var(--surface-raised)', border: '1px solid var(--border)' }}>
                <div>
                  <strong style={{ fontSize: '13px', color: 'var(--ink)' }}>INV-2026-035 · Equipment Testing</strong>
                  <div style={{ fontSize: '11px', color: 'var(--muted)' }}>Telecoms Lab · Verified</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong style={{ fontSize: '13px', color: 'var(--green)' }}>UGX 270,000</strong>
                  <div style={{ fontSize: '10px', color: 'var(--green)', display: 'flex', alignItems: 'center', gap: '3px', justifyContent: 'flex-end' }}>
                    <CheckCircle size={10} /> Verified
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderRadius: '10px', background: 'var(--amber-bg)', border: '1px solid color-mix(in srgb, var(--amber) 35%, var(--border))' }}>
                <div>
                  <strong style={{ fontSize: '13px', color: 'var(--amber)' }}>INV-2026-042 · Audio Recording</strong>
                  <div style={{ fontSize: '11px', color: 'var(--amber)' }}>Innovation Spotlight · Awaiting bank evidence</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong style={{ fontSize: '13px', color: 'var(--amber)' }}>UGX 150,000</strong>
                  <div style={{ fontSize: '10px', color: 'var(--amber)', display: 'flex', alignItems: 'center', gap: '3px', justifyContent: 'flex-end' }}>
                    <AlertCircle size={10} /> Pending
                  </div>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowIncomeModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Facility Details */}
      {selectedFacility && (
        <div className="modal-backdrop" onClick={() => setSelectedFacility(null)}>
          <div
            className="modal-content"
            style={{ maxWidth: '500px', borderRadius: '16px', padding: '24px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: 'var(--ink)' }}>
                  {selectedFacility.name}
                </h3>
                <small style={{ color: 'var(--muted)' }}>
                  Active Bookings: {selectedFacility.bookings} of {selectedFacility.capacity} slots
                </small>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFacility(null)}
                className="icon-button"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '13px', color: 'var(--ink-soft)', lineHeight: 1.5, margin: '0 0 16px 0' }}>
              {selectedFacility.bookings > 0
                ? `${selectedFacility.name} currently has ${selectedFacility.bookings} scheduled sessions today. Equipment calibration is up to date.`
                : `${selectedFacility.name} has no bookings right now and is available for ad-hoc reservation.`}
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSelectedFacility(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

