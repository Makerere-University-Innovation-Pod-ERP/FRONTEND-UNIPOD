import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, AlertTriangle, Building2, Calendar as CalendarIcon, CheckCircle2, CircleHelp, FileText, Handshake, Mail, Plus, RefreshCw, Search, Sparkles, User, X } from 'lucide-react';
import { Calendar as DateCalendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCreatePartner, usePartnersOverview, useRenewPartnerMOU } from '@/hooks/usePartners';
import { normalizePartnerStatus } from '@/services/partners';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import '../../components/PageGuide.css';
import '../notifications.css';
import './PartnersMousPage.css';

const PARTNERS_GUIDE_KEY = 'partners-guide-dismissed';
const PARTNERS_GUIDE_STEPS = [
  {
    target: '#partners-hero-actions',
    title: 'Manage partner relationships',
    description: 'Use Add partner to record a new organisation and its MOU details. This action is available to administrators and department coordinators.',
  },
  {
    target: '#partners-kpi-metrics',
    title: 'Track your partnership portfolio',
    description: 'See the number of partners on record and how many MOUs need renewal.',
  },
  {
    target: '#partners-search',
    title: 'Find a partner quickly',
    description: 'Search by organisation, contact, partner type, renewal date, or relationship status.',
  },
  {
    target: '#partners-directory',
    title: 'Review MOUs and partner details',
    description: 'Select a partner row to view its contact and MOU details. When permitted, you can update renewal information from the details panel.',
  },
];
const PARTNERS_GUIDE_LOADING_STEPS = PARTNERS_GUIDE_STEPS.slice(0, 1);

function getStatusStyle(rawStatus) {
  const status = normalizePartnerStatus(rawStatus);
  switch (status) {
    case 'Active':
      return {
        bg: 'var(--green-bg)',
        color: 'var(--green)',
        dotColor: 'var(--green)',
      };
    case 'Renewal due':
      return {
        bg: 'var(--amber-bg)',
        color: 'var(--amber)',
        dotColor: 'var(--amber)',
      };
    case 'Expiring soon':
      return {
        bg: 'var(--amber-bg)',
        color: 'var(--amber)',
        dotColor: 'var(--amber)',
      };
    case 'Expired':
      return {
        bg: 'var(--rose-bg)',
        color: 'var(--rose)',
        dotColor: 'var(--rose)',
      };
    default:
      return {
        bg: 'var(--surface-raised)',
        color: 'var(--ink-soft)',
        dotColor: 'var(--muted)',
      };
  }
}

function formatPartnerDate(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function PartnerDatePicker({ id, label, value, onChange, open, onOpenChange, required = false }) {
  const selectedDate = value ? new Date(`${value}T00:00:00`) : undefined;

  return (
    <div className="form-field">
      <span id={`${id}-label`}>{label}</span>
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-labelledby={`${id}-label`}
            aria-required={required}
            className="partners-date-trigger"
          >
            <CalendarIcon size={16} aria-hidden="true" />
            <span>
              {selectedDate
                ? selectedDate.toLocaleDateString('en-GB', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })
                : 'Choose a date'}
            </span>
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="partners-date-popover"
          style={{
            zIndex: 10001,
            width: 'auto',
            padding: '8px',
            border: '1px solid var(--border)',
            borderRadius: '16px',
            background: 'var(--surface)',
            boxShadow: '0 12px 30px rgba(20, 32, 24, 0.16)',
          }}
        >
          <DateCalendar
            mode="single"
            selected={selectedDate}
            defaultMonth={selectedDate}
            onSelect={(date) => {
              onChange(date ? formatPartnerDate(date) : '');
              onOpenChange(false);
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function PartnersMousPage({ token, roles = [] }) {
  const { data: overview, isPending, isError, error, refetch } = usePartnersOverview(token);
  const [searchParams] = useSearchParams();
  const createPartnerMutation = useCreatePartner(token);
  const renewMutation = useRenewPartnerMOU(token);
  const [selectedPartner, setSelectedPartner] = useState(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isCreateDateOpen, setIsCreateDateOpen] = useState(false);
  const [isRenewalDateOpen, setIsRenewalDateOpen] = useState(false);
  const [renewalFormDate, setRenewalFormDate] = useState('');
  const [renewalDocumentReference, setRenewalDocumentReference] = useState('');
  const [renewalFormAttempted, setRenewalFormAttempted] = useState(false);
  const [createPartnerForm, setCreatePartnerForm] = useState({
    name: '',
    type: 'INDUSTRY PARTNER',
    renewalDate: '',
    contactPerson: '',
    contactEmail: '',
    notes: '',
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [guideOpen, setGuideOpen] = useState(
    () => window.localStorage.getItem(PARTNERS_GUIDE_KEY) !== 'true',
  );
  const [guideDismissed, setGuideDismissed] = useState(
    () => window.localStorage.getItem(PARTNERS_GUIDE_KEY) === 'true',
  );
  const [guideStep, setGuideStep] = useState(0);
  const [spotlightRect, setSpotlightRect] = useState(null);
  const guideTriggerRef = useRef(null);
  const canManagePartner = roles.includes('ROLE_ADMINISTRATOR')
    || roles.includes('ROLE_DEPARTMENT_COORDINATOR');
  const linkedPartnerId = searchParams.get('partner');
  const guideSteps = overview ? PARTNERS_GUIDE_STEPS : PARTNERS_GUIDE_LOADING_STEPS;
  useEffect(() => {
    if (!linkedPartnerId || !overview) return;
    const partner = overview.partners.find((item) => item.id === linkedPartnerId);
    if (partner) setSelectedPartner(partner);
  }, [linkedPartnerId, overview]);
  const normalizedSearch = searchTerm.trim().toLowerCase();
  const filteredPartners = overview?.partners.filter((partner) => {
    if (!normalizedSearch) return true;
    return [
      partner.name,
      partner.type,
      normalizePartnerStatus(partner.status),
      partner.renewalDate,
      partner.contactPerson,
      partner.contactEmail,
      partner.notes,
    ].some((value) => value?.toLowerCase().includes(normalizedSearch));
  }) ?? [];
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

  function closeGuide() {
    window.localStorage.setItem(PARTNERS_GUIDE_KEY, 'true');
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

  const submitCreatePartner = (event) => {
    event.preventDefault();
    createPartnerMutation.mutate(
      {
        name: createPartnerForm.name.trim(),
        type: createPartnerForm.type,
        renewalDate: createPartnerForm.renewalDate || null,
        contactPerson: createPartnerForm.contactPerson.trim() || null,
        contactEmail: createPartnerForm.contactEmail.trim() || null,
        notes: createPartnerForm.notes.trim() || null,
      },
      {
        onSuccess: () => {
          setCreatePartnerForm({
            name: '',
            type: 'INDUSTRY PARTNER',
            renewalDate: '',
            contactPerson: '',
            contactEmail: '',
            notes: '',
          });
          setIsCreateOpen(false);
        },
      },
    );
  };
  const submitRenewal = (event, partnerId) => {
    event.preventDefault();
    if (!renewalFormDate) {
      setRenewalFormAttempted(true);
      return;
    }

    renewMutation.mutate(
      {
        id: partnerId,
        renewalDate: renewalFormDate,
        documentReference: renewalDocumentReference.trim() || null,
      },
      {
        onSuccess: (updatedPartner) => {
          setSelectedPartner(updatedPartner);
          setRenewalFormDate('');
          setRenewalDocumentReference('');
          setRenewalFormAttempted(false);
          setIsRenewalDateOpen(false);
        },
      },
    );
  };

  return (
    <div className="live-page page-enter partners-page" style={{ maxWidth: '1400px', margin: '0 auto' }}>
      <section className="inbox-hero partners-hero" aria-labelledby="partners-title">
        <div className="inbox-hero-copy">
          <p className="inbox-eyebrow"><Sparkles size={13} /> OPERATIONS · PARTNER RELATIONS</p>
          <h1 id="partners-title">Partners <em>&amp; MOUs</em></h1>
          <p className="inbox-hero-description">
            Manage partner organisations, MOU details, and upcoming renewals.
          </p>
          <div className="inbox-hero-meta" id="partners-hero-meta">
            <span><i /> {isPending ? 'Loading partners' : `${overview?.totalPartners ?? 0} partner organisations`}</span>
            <span>One place for contacts and agreements</span>
          </div>
          <div className="inbox-hero-actions partners-hero-actions" id="partners-hero-actions">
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
            {canManagePartner && (
              <button
                type="button"
                id="partners-create-trigger"
                className="btn btn-primary partners-create-trigger"
                onClick={() => {
                  createPartnerMutation.reset();
                  setIsCreateOpen(true);
                }}
              >
                <Plus size={16} />
                Add partner
              </button>
            )}
            <button
              type="button"
              className="inbox-hero-guide-trigger partners-refresh-trigger"
              aria-label="Refresh partners"
              onClick={() => void refetch()}
              disabled={isPending}
            >
              <RefreshCw size={15} className={isPending ? 'spin' : ''} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>
        </div>
        <div className="inbox-hero-art" aria-hidden="true">
          <div className="inbox-orbit inbox-orbit-one" />
          <div className="inbox-orbit inbox-orbit-two" />
          <div className="inbox-hero-bell"><Handshake size={30} strokeWidth={1.5} /></div>
          <div className="inbox-float-card">
            <span className="inbox-float-icon"><Building2 size={14} /></span>
            <span><b>{overview?.totalPartners ?? 0}</b><small>partners</small></span>
          </div>
          <span className="inbox-spark inbox-spark-one">✦</span>
          <span className="inbox-spark inbox-spark-two">✧</span>
        </div>
      </section>

      {isPending && <LoadingSkeleton label="Loading partners…" variant="table" />}
      {isError && (
        <div className="api-error api-error-banner" role="alert">
          <span>{error instanceof Error ? error.message : 'Could not load partners.'}</span>
          <button type="button" className="btn btn-outline" onClick={() => void refetch()}>
            Retry
          </button>
        </div>
      )}
      {overview && !isError && (
        <>
      {/* 2 KPI Metric Cards */}
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '16px',
          marginBottom: '26px',
        }}
        id="partners-kpi-metrics"
        aria-label="Partners KPI metrics"
      >
        {/* Card 1: PARTNERS */}
        <article
          style={{
            background: 'var(--surface)',
            borderRadius: '16px',
            border: '1px solid var(--border)',
            padding: '22px 24px',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '16px',
            }}
          >
            <span
              style={{
                fontSize: '10px',
                fontWeight: 700,
                letterSpacing: '0.1em',
                color: 'var(--muted)',
                textTransform: 'uppercase',
              }}
            >
              PARTNERS
            </span>
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: 'var(--green-bg)',
                color: 'var(--green)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Handshake size={15} />
            </div>
          </div>
          <strong
            style={{
              fontFamily: 'var(--font-serif)',
              fontSize: '36px',
              fontWeight: 500,
              color: 'var(--ink)',
              display: 'block',
              lineHeight: 1,
            }}
          >
            {overview.totalPartners}
          </strong>
        </article>

        {/* Card 2: RENEWAL DUE (Dark rich mahogany #4d2317) */}
        <article
          style={{
            background: '#4d2317',
            borderRadius: '16px',
            border: '1px solid #431f15',
            padding: '22px 24px',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '16px',
            }}
          >
            <span
              style={{
                fontSize: '10px',
                fontWeight: 700,
                letterSpacing: '0.1em',
                color: '#c99b8f',
                textTransform: 'uppercase',
              }}
            >
              RENEWAL DUE
            </span>
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: 'rgba(255, 255, 255, 0.12)',
                color: '#e89e90',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AlertTriangle size={15} />
            </div>
          </div>
          <strong
            style={{
              fontFamily: 'var(--font-serif)',
              fontSize: '36px',
              fontWeight: 500,
              color: '#ffffff',
              display: 'block',
              lineHeight: 1,
            }}
          >
            {overview.renewalDueCount}
          </strong>
        </article>
      </section>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '16px',
        }}
      >
        <div
          id="partners-search"
          className="live-search partners-search"
          style={{
            height: '44px',
            flex: '1 1 280px',
            maxWidth: '480px',
            minWidth: 0,
            padding: '0 14px',
            borderRadius: '12px',
            borderColor: 'var(--border)',
            background: 'var(--surface)',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02)',
          }}
        >
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search partners"
            placeholder="Search partners, contacts, type, or status"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />
          {searchTerm && (
            <button
              type="button"
              className="partners-search-clear"
              aria-label="Clear partner search"
              onClick={() => setSearchTerm('')}
              style={{
                display: 'grid',
                placeItems: 'center',
                width: '28px',
                height: '28px',
                flexShrink: 0,
                border: 0,
                borderRadius: '50%',
                background: 'transparent',
                color: 'var(--muted)',
                cursor: 'pointer',
              }}
            >
              <X size={15} />
            </button>
          )}
        </div>
        <span
          role="status"
          style={{ color: 'var(--muted)', fontSize: '11px', fontWeight: 600 }}
        >
          {filteredPartners.length === overview.partners.length
            ? `${overview.partners.length} ${overview.partners.length === 1 ? 'partner' : 'partners'}`
            : `${filteredPartners.length} of ${overview.partners.length} partners`}
        </span>
      </div>

      {/* Partners & MOUs Data Table Container */}
      <section
        id="partners-directory"
        style={{
          background: 'var(--surface)',
          borderRadius: '16px',
          border: '1px solid var(--border)',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02)',
          overflow: 'hidden',
        }}
      >
        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <table
            style={{
              width: '100%',
              minWidth: '640px',
              borderCollapse: 'collapse',
              textAlign: 'left',
            }}
          >
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-soft)' }}>
                <th
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    color: 'var(--muted)',
                    textTransform: 'uppercase',
                    padding: '16px 24px',
                    width: '35%',
                  }}
                >
                  PARTNER
                </th>
                <th
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    color: 'var(--muted)',
                    textTransform: 'uppercase',
                    padding: '16px 24px',
                    width: '25%',
                  }}
                >
                  TYPE
                </th>
                <th
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    color: 'var(--muted)',
                    textTransform: 'uppercase',
                    padding: '16px 24px',
                    width: '20%',
                  }}
                >
                  RENEWAL
                </th>
                <th
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    color: 'var(--muted)',
                    textTransform: 'uppercase',
                    padding: '16px 24px',
                    width: '20%',
                  }}
                >
                  STATUS
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredPartners.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    style={{
                      padding: '32px 24px',
                      color: 'var(--muted)',
                      fontSize: '12px',
                      textAlign: 'center',
                    }}
                  >
                    {normalizedSearch
                      ? `No partners match “${searchTerm.trim()}”.`
                      : 'No partners are recorded yet.'}
                  </td>
                </tr>
              ) : filteredPartners.map((partner, index) => {
                const statusStyle = getStatusStyle(partner.status);
                const isLast = index === filteredPartners.length - 1;

                return (
                  <tr
                    key={partner.id}
                    data-testid={`partner-row-${partner.id}`}
                    onClick={() => {
                      setSelectedPartner(partner);
                      setRenewalFormDate('');
                      setRenewalDocumentReference('');
                      setRenewalFormAttempted(false);
                      setIsRenewalDateOpen(false);
                      renewMutation.reset();
                    }}
                    style={{
                      borderBottom: isLast ? 'none' : '1px solid var(--border-soft)',
                      cursor: 'pointer',
                      transition: 'background-color 0.12s ease',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = 'var(--surface-raised)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = 'transparent';
                    }}
                  >
                    <td
                      style={{
                        padding: '16px 24px',
                        fontSize: '13px',
                        fontWeight: 600,
                        color: 'var(--ink)',
                      }}
                    >
                      {partner.name}
                    </td>
                    <td
                      style={{
                        padding: '16px 24px',
                        fontSize: '12px',
                        color: 'var(--muted)',
                      }}
                    >
                      {partner.type}
                    </td>
                    <td
                      style={{
                        padding: '16px 24px',
                        fontSize: '12px',
                        color: 'var(--muted)',
                      }}
                    >
                      {partner.renewalDate ?? '—'}
                    </td>
                    <td
                      style={{
                        padding: '16px 24px',
                      }}
                    >
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          background: statusStyle.bg,
                          color: statusStyle.color,
                          borderRadius: '9999px',
                          padding: '4px 10px',
                          fontSize: '11px',
                          fontWeight: 600,
                        }}
                      >
                        <span
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: '50%',
                            background: statusStyle.dotColor,
                            display: 'inline-block',
                          }}
                        />
                        {normalizePartnerStatus(partner.status)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Partner Detail Modal */}
      {selectedPartner && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '16px',
          }}
          onClick={() => setSelectedPartner(null)}
        >
          <div
            style={{
              background: 'var(--surface)',
              borderRadius: '16px',
              maxWidth: '520px',
              width: '100%',
              padding: '24px',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.15)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                marginBottom: '16px',
              }}
            >
              <div>
                <span
                  style={{
                    display: 'inline-block',
                    fontSize: '10px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    color: 'var(--green)',
                    marginBottom: '4px',
                    letterSpacing: '0.08em',
                  }}
                >
                  {selectedPartner.type}
                </span>
                <h3
                  style={{
                    fontFamily: 'var(--font-serif)',
                    fontSize: '22px',
                    fontWeight: 600,
                    margin: 0,
                    color: 'var(--ink)',
                  }}
                >
                  {selectedPartner.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPartner(null)}
                style={{
                  border: 'none',
                  background: 'var(--surface-raised)',
                  borderRadius: '50%',
                  width: '30px',
                  height: '30px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: 'var(--ink-soft)',
                }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
              <span
                style={{
                  ...getStatusStyle(selectedPartner.status),
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  borderRadius: '9999px',
                  padding: '4px 10px',
                  fontSize: '11px',
                  fontWeight: 600,
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    background: getStatusStyle(selectedPartner.status).dotColor,
                  }}
                />
                {normalizePartnerStatus(selectedPartner.status)}
              </span>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: 'var(--surface-raised)',
                  color: 'var(--ink-soft)',
                  borderRadius: '9999px',
                  padding: '4px 10px',
                  fontSize: '11px',
                }}
              >
                <CalendarIcon size={12} />
                Renewal: {selectedPartner.renewalDate ?? '—'}
              </span>
            </div>

            <div
              style={{
                background: 'var(--surface-raised)',
                borderRadius: '12px',
                padding: '14px',
                border: '1px solid var(--border)',
                marginBottom: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              {selectedPartner.contactPerson && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--ink-soft)' }}>
                  <User size={14} color="#7a847b" />
                  <span>
                    <strong>Contact:</strong> {selectedPartner.contactPerson}
                  </span>
                </div>
              )}
              {selectedPartner.contactEmail && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--ink-soft)' }}>
                  <Mail size={14} color="#7a847b" />
                  <span>
                    <strong>Email:</strong> {selectedPartner.contactEmail}
                  </span>
                </div>
              )}
              {selectedPartner.notes && (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '12px', color: 'var(--ink-soft)' }}>
                  <FileText size={14} color="#7a847b" style={{ marginTop: '2px', flexShrink: 0 }} />
                  <span>
                    <strong>MOU Scope:</strong> {selectedPartner.notes}
                  </span>
                </div>
              )}
            </div>

            {canManagePartner && normalizePartnerStatus(selectedPartner.status) !== 'Active' ? (
              <form
                className="partners-renewal-form"
                onSubmit={(event) => submitRenewal(event, selectedPartner.id)}
              >
                <div className="form-grid">
                  <PartnerDatePicker
                    id="partner-mou-renewal-date"
                    label="New renewal date *"
                    value={renewalFormDate}
                    onChange={(date) => {
                      setRenewalFormDate(date);
                      setRenewalFormAttempted(false);
                    }}
                    open={isRenewalDateOpen}
                    onOpenChange={setIsRenewalDateOpen}
                    required
                  />
                  <label className="form-field">
                    Signed MOU reference
                    <input
                      name="documentReference"
                      maxLength={500}
                      value={renewalDocumentReference}
                      placeholder="Reference or document ID"
                      onChange={(event) => setRenewalDocumentReference(event.target.value)}
                    />
                    <small className="field-note">
                      Leave blank to clear any saved reference.
                    </small>
                  </label>
                </div>

                {renewalFormAttempted && !renewalFormDate && (
                  <p className="api-error" role="alert">
                    Choose a new renewal date before submitting.
                  </p>
                )}
                {renewMutation.isError && (
                  <p className="api-error" role="alert">
                    {renewMutation.error instanceof Error
                      ? renewMutation.error.message
                      : 'Could not renew the MOU.'}
                  </p>
                )}

                <div className="form-actions">
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setSelectedPartner(null)}
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={renewMutation.isPending}
                  >
                    <CheckCircle2 size={13} />
                    {renewMutation.isPending ? 'Renewing…' : 'Renew MOU'}
                  </button>
                </div>
              </form>
            ) : (
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setSelectedPartner(null)}
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}
        </>
      )}
      {isCreateOpen && canManagePartner && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-partner-title"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            background: 'rgba(0, 0, 0, 0.45)',
          }}
          onClick={() => setIsCreateOpen(false)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '620px',
              maxHeight: 'calc(100vh - 32px)',
              overflowY: 'auto',
              padding: '24px',
              borderRadius: '16px',
              background: 'var(--surface)',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.15)',
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '16px',
                marginBottom: '20px',
              }}
            >
              <div>
                <p
                  style={{
                    margin: '0 0 5px',
                    color: 'var(--green)',
                    fontSize: '10px',
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                  }}
                >
                  Partner directory
                </p>
                <h2
                  id="create-partner-title"
                  style={{
                    margin: 0,
                    color: 'var(--ink)',
                    fontFamily: 'var(--font-serif)',
                    fontSize: '24px',
                    fontWeight: 600,
                  }}
                >
                  Add a partner
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close add partner form"
                onClick={() => setIsCreateOpen(false)}
                style={{
                  display: 'grid',
                  placeItems: 'center',
                  width: '34px',
                  height: '34px',
                  flexShrink: 0,
                  border: 0,
                  borderRadius: '50%',
                  background: 'var(--surface-raised)',
                  color: 'var(--ink-soft)',
                  cursor: 'pointer',
                }}
              >
                <X size={16} />
              </button>
            </div>

            <form className="partners-create-form" onSubmit={submitCreatePartner}>
              <label className="form-field">
                Partner name *
                <input
                  name="name"
                  autoFocus
                  required
                  maxLength={255}
                  value={createPartnerForm.name}
                  onChange={(event) =>
                    setCreatePartnerForm((form) => ({ ...form, name: event.target.value }))
                  }
                />
              </label>

              <div className="form-grid">
                <div className="form-field">
                  <span id="partner-type-label">Partner type *</span>
                  <Select
                    value={createPartnerForm.type}
                    onValueChange={(type) =>
                      setCreatePartnerForm((form) => ({ ...form, type }))
                    }
                  >
                    <SelectTrigger
                      aria-labelledby="partner-type-label"
                      className="partners-create-select-trigger"
                    >
                      <SelectValue placeholder="Choose a partner type" />
                    </SelectTrigger>
                    <SelectContent
                      className="partners-create-select-menu"
                      style={{
                        zIndex: 10001,
                        border: '1px solid var(--border)',
                        borderRadius: '14px',
                        background: 'var(--surface)',
                        padding: '5px',
                        boxShadow: '0 12px 30px rgba(20, 32, 24, 0.16)',
                      }}
                    >
                      <SelectItem value="INDUSTRY PARTNER">Industry partner</SelectItem>
                      <SelectItem value="FUNDER">Funder</SelectItem>
                      <SelectItem value="ACADEMIC_PARTNER">Academic partner</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <PartnerDatePicker
                  id="partner-create-renewal-date"
                  label="Renewal date"
                  value={createPartnerForm.renewalDate}
                  onChange={(renewalDate) =>
                    setCreatePartnerForm((form) => ({ ...form, renewalDate }))
                  }
                  open={isCreateDateOpen}
                  onOpenChange={setIsCreateDateOpen}
                />
              </div>

              <div className="form-grid">
                <label className="form-field">
                  Contact person
                  <input
                    name="contactPerson"
                    maxLength={255}
                    value={createPartnerForm.contactPerson}
                    onChange={(event) =>
                      setCreatePartnerForm((form) => ({ ...form, contactPerson: event.target.value }))
                    }
                  />
                </label>
                <label className="form-field">
                  Contact email
                  <input
                    name="contactEmail"
                    type="email"
                    maxLength={254}
                    value={createPartnerForm.contactEmail}
                    onChange={(event) =>
                      setCreatePartnerForm((form) => ({ ...form, contactEmail: event.target.value }))
                    }
                  />
                </label>
              </div>

              <label className="form-field partners-notes-field">
                <span>
                  Notes <span className="partners-notes-optional">Optional</span>
                </span>
                <textarea
                  name="notes"
                  rows={4}
                  maxLength={2000}
                  value={createPartnerForm.notes}
                  placeholder="Add agreement scope, collaboration details, or other important context…"
                  onChange={(event) =>
                    setCreatePartnerForm((form) => ({ ...form, notes: event.target.value }))
                  }
                />
                <small className="partners-notes-count">
                  {createPartnerForm.notes.length}/2000 characters
                </small>
              </label>

              {createPartnerMutation.isError && (
                <p className="api-error" role="alert">
                  {createPartnerMutation.error instanceof Error
                    ? createPartnerMutation.error.message
                    : 'Could not create partner.'}
                </p>
              )}

              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setIsCreateOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={createPartnerMutation.isPending}
                >
                  {createPartnerMutation.isPending ? 'Adding…' : 'Create partner'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {guideOpen && spotlightRect && createPortal(
        <div className="page-guide" aria-label="Partners and MOUs guide">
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
            aria-labelledby="partners-guide-title"
            aria-describedby="partners-guide-description"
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
              <span>PARTNERS GUIDE · {guideStep + 1} OF {guideSteps.length}</span>
              <button type="button" onClick={closeGuide} aria-label="Close partners guide">
                <X size={16} aria-hidden="true" />
              </button>
            </header>
            <h2 id="partners-guide-title">{guideSteps[guideStep].title}</h2>
            <p id="partners-guide-description">{guideSteps[guideStep].description}</p>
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

