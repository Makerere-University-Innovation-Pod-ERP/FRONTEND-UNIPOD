import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowUpRight, Building2, Calendar as CalendarIcon, CheckCircle2, Clock3, Copy, Eye, FileText, GraduationCap, Handshake, Landmark, Mail, Plus, RefreshCw, Search, Sparkles, Trash2, User, X } from 'lucide-react';
import { Calendar as DateCalendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageGuide, PageGuideTrigger, usePageGuide } from '@/components/PageGuide';
import { useCreatePartner, useDeletePartner, usePartnersOverview, useRenewPartnerMOU } from '@/hooks/usePartners';
import { normalizePartnerStatus } from '@/services/partners';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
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

function formatPartnerDate(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function PartnerDatePicker({ id, label, value, onChange, open, onOpenChange, required = false }) {
  const selectedDate = value ? new Date(`${value}T00:00:00`) : undefined;

  return (
    <div className="form-field pm-field">
      <span id={`${id}-label`} className="pm-label">{label}</span>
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

const TYPE_ICONS = {
  INDUSTRY_PARTNER: Building2,
  FUNDER: Landmark,
  ACADEMIC_PARTNER: GraduationCap,
};
const AVATAR_TONES = ['red', 'blue', 'green', 'amber', 'violet', 'teal'];

function avatarTone(name) {
  const total = [...String(name ?? '')].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return AVATAR_TONES[total % AVATAR_TONES.length];
}

function statusSlug(status) {
  return normalizePartnerStatus(status).toLowerCase().replace(/[^a-z]+/g, '-');
}

/** Whole days from today until an ISO date (negative once it has passed); null when there is no date. */
function daysUntil(isoDate) {
  if (!isoDate) return null;
  const target = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target - today) / 86_400_000);
}

function renewalInfo(isoDate) {
  const days = daysUntil(isoDate);
  if (days === null) return { text: 'No renewal date', tone: 'none', days: null };
  if (days < 0) return { text: `Overdue by ${-days} ${-days === 1 ? 'day' : 'days'}`, tone: 'late', days };
  if (days === 0) return { text: 'Due today', tone: 'soon', days };
  if (days <= 60) return { text: `In ${days} ${days === 1 ? 'day' : 'days'}`, tone: 'soon', days };
  return { text: `In ${days} days`, tone: 'ok', days };
}

function formatLongDate(isoDate) {
  if (!isoDate) return '—';
  const date = new Date(`${isoDate}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? isoDate
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** The API sends enum values such as INDUSTRY_PARTNER; show them as words. */
function partnerTypeLabel(type) {
  const words = String(type ?? '').replace(/[_\s]+/g, ' ').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function PartnersMousPage({ token, roles = [] }) {
  const { data: overview, isPending, isError, error, refetch } = usePartnersOverview(token);
  const [searchParams] = useSearchParams();
  const createPartnerMutation = useCreatePartner(token);
  const renewMutation = useRenewPartnerMOU(token);
  const deletePartnerMutation = useDeletePartner(token);
  const [selectedPartner, setSelectedPartner] = useState(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isCreateDateOpen, setIsCreateDateOpen] = useState(false);
  const [isRenewalDateOpen, setIsRenewalDateOpen] = useState(false);
  const [renewalFormDate, setRenewalFormDate] = useState('');
  const [renewalDocumentReference, setRenewalDocumentReference] = useState('');
  const [renewalFormAttempted, setRenewalFormAttempted] = useState(false);
  const [createPartnerForm, setCreatePartnerForm] = useState({
    name: '',
    type: 'INDUSTRY_PARTNER',
    renewalDate: '',
    contactPerson: '',
    contactEmail: '',
    notes: '',
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [copied, setCopied] = useState(false);
  const canManagePartner = roles.includes('ROLE_ADMINISTRATOR')
    || roles.includes('ROLE_DEPARTMENT_COORDINATOR');
  const addRequested = searchParams.get('add') === '1';
  // Lets the search box and other links open the add form directly (/partners?add=1).
  useEffect(() => {
    if (addRequested && canManagePartner) setIsCreateOpen(true);
  }, [addRequested, canManagePartner]);
  const linkedPartnerId = searchParams.get('partner');
  const guideSteps = overview ? PARTNERS_GUIDE_STEPS : PARTNERS_GUIDE_LOADING_STEPS;
  const guide = usePageGuide({
    storageKey: PARTNERS_GUIDE_KEY,
    steps: guideSteps,
    ready: Boolean(overview),
  });
  useEffect(() => {
    if (!linkedPartnerId || !overview) return;
    const partner = overview.partners.find((item) => item.id === linkedPartnerId);
    if (partner) setSelectedPartner(partner);
  }, [linkedPartnerId, overview]);
  const normalizedSearch = searchTerm.trim().toLowerCase();
  const statusCounts = (overview?.partners ?? []).reduce((counts, partner) => {
    const key = statusSlug(partner.status);
    return { ...counts, [key]: (counts[key] ?? 0) + 1 };
  }, {});
  const filteredPartners = overview?.partners.filter((partner) => {
    if (statusFilter !== 'all' && statusSlug(partner.status) !== statusFilter) return false;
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
            type: 'INDUSTRY_PARTNER',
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

  const deletePartner = () => {
    if (!selectedPartner) return;
    if (!window.confirm(`Delete partner ${selectedPartner.name}? This cannot be undone.`)) return;
    deletePartnerMutation.mutate(selectedPartner.id, {
      onSuccess: () => setSelectedPartner(null),
    });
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
            <PageGuideTrigger guide={guide} className="partners-hero-guide-trigger" />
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
      <section className="partners-stats" id="partners-kpi-metrics" aria-label="Partners KPI metrics">
        <article className="partners-stat">
          <span className="partners-stat__icon" aria-hidden="true"><Handshake size={21} /></span>
          <p>PARTNERS</p>
          <strong>{overview.totalPartners}</strong>
          <small>Organisations on record</small>
        </article>
        <article className="partners-stat is-warning">
          <span className="partners-stat__icon" aria-hidden="true"><AlertTriangle size={21} /></span>
          <p>RENEWAL DUE</p>
          <strong>{overview.renewalDueCount}</strong>
          <small>MOUs that need renewing</small>
        </article>
      </section>

      <section id="partners-directory" className="partners-directory">
        <div className="partners-toolbar">
          <div id="partners-search" className="partners-searchbar">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search partners"
              placeholder="Search partners, contacts, type, or status"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
            {searchTerm && (
              <button type="button" aria-label="Clear partner search" onClick={() => setSearchTerm('')}>
                <X size={15} />
              </button>
            )}
          </div>
          <span role="status" className="partners-count">
            {filteredPartners.length === overview.partners.length
              ? `${overview.partners.length} ${overview.partners.length === 1 ? 'partner' : 'partners'}`
              : `${filteredPartners.length} of ${overview.partners.length} partners`}
          </span>
        </div>

        <div className="partners-chips" role="group" aria-label="Filter by status">
          {[
            { key: 'all', label: 'All', count: overview.partners.length },
            { key: 'active', label: 'Active', count: statusCounts.active ?? 0 },
            { key: 'renewal-due', label: 'Renewal due', count: statusCounts['renewal-due'] ?? 0 },
            { key: 'expiring-soon', label: 'Expiring soon', count: statusCounts['expiring-soon'] ?? 0 },
            { key: 'expired', label: 'Expired', count: statusCounts.expired ?? 0 },
          ].filter((chip) => chip.key === 'all' || chip.count > 0 || statusFilter === chip.key).map((chip) => (
            <button
              key={chip.key}
              type="button"
              className={`partners-chip${statusFilter === chip.key ? ' is-active' : ''}`}
              data-status={chip.key}
              aria-pressed={statusFilter === chip.key}
              onClick={() => setStatusFilter(chip.key)}
            >
              {chip.label}<b>{chip.count}</b>
            </button>
          ))}
        </div>

        <div className="partners-table-scroll">
          <table className="partners-table">
            <thead>
              <tr>
                <th scope="col">PARTNER</th>
                <th scope="col">TYPE</th>
                <th scope="col">RENEWAL</th>
                <th scope="col">STATUS</th>
                <th scope="col"><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody>
              {filteredPartners.length === 0 ? (
                <tr>
                  <td colSpan={5} className="partners-table__empty">
                    <Handshake size={26} aria-hidden="true" />
                    <span>
                      {normalizedSearch
                        ? `No partners match “${searchTerm.trim()}”.`
                        : statusFilter !== 'all'
                          ? 'No partners have this status.'
                          : 'No partners are recorded yet.'}
                    </span>
                  </td>
                </tr>
              ) : filteredPartners.map((partner) => {
                const status = normalizePartnerStatus(partner.status);
                const renewal = renewalInfo(partner.renewalDate);
                const TypeIcon = TYPE_ICONS[partner.type] ?? Building2;

                return (
                  <tr
                    key={partner.id}
                    data-testid={`partner-row-${partner.id}`}
                    data-status={statusSlug(partner.status)}
                    className="partners-table__row"
                    onClick={() => {
                      setSelectedPartner(partner);
                      setRenewalFormDate('');
                      setRenewalDocumentReference('');
                      setRenewalFormAttempted(false);
                      setIsRenewalDateOpen(false);
                      renewMutation.reset();
                      deletePartnerMutation.reset();
                    }}
                  >
                    <td>
                      <span className="partners-name">
                        <i className={`is-${avatarTone(partner.name)}`} aria-hidden="true">{partner.name.trim().charAt(0).toUpperCase()}</i>
                        <span className="partners-name__copy">
                          <b>{partner.name}</b>
                          <small>{partner.contactPerson || partner.contactEmail || 'No contact on record'}</small>
                        </span>
                      </span>
                    </td>
                    <td data-label="Type">
                      <span className="partners-type"><TypeIcon size={13} aria-hidden="true" />{partnerTypeLabel(partner.type)}</span>
                    </td>
                    <td data-label="Renewal">
                      <span className={`partners-renewal is-${renewal.tone}`}>
                        <b>{partner.renewalDate ? formatLongDate(partner.renewalDate) : '—'}</b>
                        <small>{renewal.text}</small>
                      </span>
                    </td>
                    <td data-label="Status">
                      <span className="partners-status" data-status={statusSlug(partner.status)}>
                        {status}
                      </span>
                    </td>
                    <td className="partners-table__action">
                      {/* The click bubbles to the row, which opens the details. */}
                      <button type="button" className="partners-view" aria-label={`View ${partner.name}`}>
                        <Eye size={14} aria-hidden="true" />View<ArrowUpRight size={13} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Partner detail window */}
      {selectedPartner && (() => {
        const partner = selectedPartner;
        const renewal = renewalInfo(partner.renewalDate);
        const TypeIcon = TYPE_ICONS[partner.type] ?? Building2;
        const runway = renewal.days === null ? 0 : Math.max(0, Math.min(1, renewal.days / 365));
        const needsRenewal = canManagePartner && normalizePartnerStatus(partner.status) !== 'Active';
        const close = () => { setSelectedPartner(null); setCopied(false); };
        return (
          <div
            className="pv-overlay"
            role="dialog"
            aria-modal="true"
            aria-labelledby="partner-view-title"
            onClick={close}
            onKeyDown={(event) => { if (event.key === 'Escape') close(); }}
          >
            <div className="pv-window" onClick={(event) => event.stopPropagation()}>
              <header className="pv-hero" data-status={statusSlug(partner.status)}>
                <span className={`pv-avatar is-${avatarTone(partner.name)}`} aria-hidden="true">{partner.name.trim().charAt(0).toUpperCase()}</span>
                <div className="pv-hero__copy">
                  <p><TypeIcon size={13} aria-hidden="true" />{partnerTypeLabel(partner.type)}</p>
                  <h3 id="partner-view-title">{partner.name}</h3>
                  <span className="pv-pill" data-status={statusSlug(partner.status)}>
                    <i aria-hidden="true" />{normalizePartnerStatus(partner.status)}
                  </span>
                </div>
                <button type="button" className="pv-close" aria-label="Close partner details" onClick={close} autoFocus>
                  <X size={18} />
                </button>
              </header>

              <div className="pv-body">
                <section className="pv-card pv-renewal" data-tone={renewal.tone} aria-label="MOU renewal">
                  <div className="pv-card__title"><CalendarIcon size={15} aria-hidden="true" />MOU renewal</div>
                  <div className="pv-renewal__row">
                    <div>
                      <span>Renewal date</span>
                      <strong>{formatLongDate(partner.renewalDate)}</strong>
                    </div>
                    <span className="pv-countdown"><Clock3 size={14} aria-hidden="true" />{renewal.text}</span>
                  </div>
                  <div className="pv-runway" aria-hidden="true"><i style={{ width: `${runway * 100}%` }} /></div>
                  <small>{renewal.days === null ? 'Set a renewal date to start tracking this MOU.' : 'Bar shows how much of a year is left before renewal.'}</small>
                </section>

                <div className="pv-grid">
                  <section className="pv-card" aria-label="Contact">
                    <div className="pv-card__title"><User size={15} aria-hidden="true" />Contact person</div>
                    {partner.contactPerson ? (
                      <p className="pv-value">{partner.contactPerson}</p>
                    ) : (
                      <p className="pv-empty">No contact person recorded.</p>
                    )}
                  </section>
                  <section className="pv-card" aria-label="Email">
                    <div className="pv-card__title"><Mail size={15} aria-hidden="true" />Email</div>
                    {partner.contactEmail ? (
                      <div className="pv-email">
                        <a href={`mailto:${partner.contactEmail}`}>{partner.contactEmail}</a>
                        <button
                          type="button"
                          aria-label="Copy email address"
                          onClick={() => {
                            void navigator.clipboard?.writeText(partner.contactEmail);
                            setCopied(true);
                            window.setTimeout(() => setCopied(false), 1600);
                          }}
                        >
                          {copied ? <CheckCircle2 size={14} /> : <Copy size={14} />}
                        </button>
                      </div>
                    ) : (
                      <p className="pv-empty">No email recorded.</p>
                    )}
                  </section>
                </div>

                <section className="pv-card" aria-label="MOU scope">
                  <div className="pv-card__title"><FileText size={15} aria-hidden="true" />MOU scope &amp; notes</div>
                  {partner.notes ? <p className="pv-notes">{partner.notes}</p> : <p className="pv-empty">No notes were added for this partner.</p>}
                </section>

                {needsRenewal && (
                  <form className="partners-renewal-form pv-renew" onSubmit={(event) => submitRenewal(event, partner.id)}>
                    <div className="pv-card__title"><RefreshCw size={15} aria-hidden="true" />Renew this agreement</div>
                    <div className="pv-renew__grid">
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
                        <small className="field-note">Leave blank to clear any saved reference.</small>
                      </label>
                    </div>
                    {renewalFormAttempted && !renewalFormDate && (
                      <p className="api-error" role="alert">Choose a new renewal date before submitting.</p>
                    )}
                    {renewMutation.isError && (
                      <p className="api-error" role="alert">
                        {renewMutation.error instanceof Error ? renewMutation.error.message : 'Could not renew the MOU.'}
                      </p>
                    )}
                    <button type="submit" className="btn btn-primary pv-renew__submit" disabled={renewMutation.isPending}>
                      <CheckCircle2 size={14} />
                      {renewMutation.isPending ? 'Renewing…' : 'Renew MOU'}
                    </button>
                  </form>
                )}

                {deletePartnerMutation.isError && (
                  <p className="api-error" role="alert">
                    {deletePartnerMutation.error instanceof Error ? deletePartnerMutation.error.message : 'Could not delete the partner.'}
                  </p>
                )}
              </div>

              <footer className="pv-foot">
                {canManagePartner && (
                  <button type="button" className="pv-danger" onClick={deletePartner} disabled={deletePartnerMutation.isPending}>
                    <Trash2 size={14} />{deletePartnerMutation.isPending ? 'Deleting…' : 'Delete partner'}
                  </button>
                )}
                <button type="button" className="btn btn-outline pv-close-btn" onClick={close}>Close</button>
              </footer>
            </div>
          </div>
        );
      })()}
        </>
      )}
      {isCreateOpen && canManagePartner && (
        <div
          className="pm-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-partner-title"
          onClick={() => setIsCreateOpen(false)}
          onKeyDown={(event) => { if (event.key === 'Escape') setIsCreateOpen(false); }}
        >
          <div className="pm-modal" onClick={(event) => event.stopPropagation()}>
            <header className="pm-head">
              <span className="pm-head__icon" aria-hidden="true"><Handshake size={24} /></span>
              <div>
                <p>Partner directory</p>
                <h2 id="create-partner-title">Add a partner</h2>
                <small>Record an organisation and the details of its MOU.</small>
              </div>
              <button type="button" className="pm-close" aria-label="Close add partner form" onClick={() => setIsCreateOpen(false)}>
                <X size={18} />
              </button>
            </header>

            <form className="partners-create-form pm-form" onSubmit={submitCreatePartner}>
              <div className="pm-body">
                <fieldset className="pm-section">
                  <legend><Building2 size={14} aria-hidden="true" />Organisation</legend>
                  <div className="pm-field pm-span-2">
                    <label htmlFor="partner-name">Partner name *</label>
                    <input
                      id="partner-name"
                      name="name"
                      autoFocus
                      required
                      maxLength={255}
                      placeholder="e.g. Stanbic Bank Uganda"
                      value={createPartnerForm.name}
                      onChange={(event) =>
                        setCreatePartnerForm((form) => ({ ...form, name: event.target.value }))
                      }
                    />
                  </div>
                  <div className="pm-field">
                    <span id="partner-type-label" className="pm-label">Partner type *</span>
                    <Select
                      value={createPartnerForm.type}
                      onValueChange={(type) =>
                        setCreatePartnerForm((form) => ({ ...form, type }))
                      }
                    >
                      <SelectTrigger aria-labelledby="partner-type-label" className="partners-create-select-trigger">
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
                        <SelectItem value="INDUSTRY_PARTNER">Industry partner</SelectItem>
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
                </fieldset>

                <fieldset className="pm-section">
                  <legend><User size={14} aria-hidden="true" />Primary contact</legend>
                  <div className="pm-field">
                    <label htmlFor="partner-contact-person">Contact person</label>
                    <div className="pm-input">
                      <User size={16} aria-hidden="true" />
                      <input
                        id="partner-contact-person"
                        name="contactPerson"
                        maxLength={255}
                        placeholder="Full name"
                        value={createPartnerForm.contactPerson}
                        onChange={(event) =>
                          setCreatePartnerForm((form) => ({ ...form, contactPerson: event.target.value }))
                        }
                      />
                    </div>
                  </div>
                  <div className="pm-field">
                    <label htmlFor="partner-contact-email">Contact email</label>
                    <div className="pm-input">
                      <Mail size={16} aria-hidden="true" />
                      <input
                        id="partner-contact-email"
                        name="contactEmail"
                        type="email"
                        maxLength={254}
                        placeholder="name@organisation.com"
                        value={createPartnerForm.contactEmail}
                        onChange={(event) =>
                          setCreatePartnerForm((form) => ({ ...form, contactEmail: event.target.value }))
                        }
                      />
                    </div>
                  </div>
                </fieldset>

                <fieldset className="pm-section">
                  <legend><FileText size={14} aria-hidden="true" />Notes <em>Optional</em></legend>
                  <div className="pm-field pm-span-2">
                    <label htmlFor="partner-notes" className="pm-sr">Notes</label>
                    <textarea
                      id="partner-notes"
                      name="notes"
                      rows={3}
                      maxLength={2000}
                      value={createPartnerForm.notes}
                      placeholder="Agreement scope, collaboration details, or other important context…"
                      onChange={(event) =>
                        setCreatePartnerForm((form) => ({ ...form, notes: event.target.value }))
                      }
                    />
                    <small className="pm-count">{createPartnerForm.notes.length}/2000 characters</small>
                  </div>
                </fieldset>

                {createPartnerMutation.isError && (
                  <p className="api-error" role="alert">
                    {createPartnerMutation.error instanceof Error
                      ? createPartnerMutation.error.message
                      : 'Could not create partner.'}
                  </p>
                )}
              </div>

              <footer className="pm-foot">
                <p><span aria-hidden="true">*</span> Required</p>
                <button type="button" className="btn btn-outline" onClick={() => setIsCreateOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={createPartnerMutation.isPending}>
                  <Plus size={15} aria-hidden="true" />{createPartnerMutation.isPending ? 'Adding…' : 'Create partner'}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}
      <PageGuide guide={guide} steps={guideSteps} label="Partners" titleId="partners-guide-tour" />
    </div>
  );
}

