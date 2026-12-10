import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BellRing, Boxes, Camera, Eye, LoaderCircle, MapPin, Pencil, Plus, Search, Sparkles, StickyNote, Tag, Trash2, TriangleAlert, Wrench, X } from 'lucide-react';
import {
  useCreateEquipment,
  useDeleteEquipment,
  useEquipmentFaultHistory,
  useEquipmentList,
  useReportEquipmentFault,
  useUpdateEquipment,
  useUpdateEquipmentRepair,
} from '@/hooks/useEquipment';
import { FormAlert } from '@/components/FormAlert';
import { EquipmentStateBadge, ErrorBanner, Loading, StatusDot } from './shared';
import '../notifications.css';
import './EquipmentListPage.css';
import { PageGuide, PageGuideTrigger, usePageGuide } from '@/components/PageGuide';

const GUIDE_KEY = 'equipment-register-guide-dismissed';
const GUIDE_STEPS = [
  {
    target: '#equipment-hero-actions',
    title: 'Manage the register',
    description: 'Add a new asset to the register. Only managers can add, edit or delete assets.',
  },
  {
    target: '.equipment-table-toolbar',
    title: 'Find equipment fast',
    description: 'Filter by state, or search by equipment name or asset tag.',
  },
  {
    target: '.equipment-table-wrap',
    title: 'Check availability',
    description: 'See how many units are free, where each item is kept, and open its details, repair history or report a fault from the action buttons.',
  },
];

const REPAIR_MANAGER_ROLES = [
  'ROLE_ADMINISTRATOR',
  'ROLE_DEPARTMENT_COORDINATOR',
  'ROLE_MULTIMEDIA_OFFICER',
];
const STATE_FILTERS = [
  { key: 'ALL', label: 'All equipment' },
  { key: 'AVAILABLE', label: 'Available' },
  { key: 'IN_USE', label: 'In use' },
  { key: 'LOANED', label: 'Loaned' },
  { key: 'UNDER_MAINTENANCE', label: 'Maintenance' },
  { key: 'FAULTY', label: 'Faulty' },
];

function formatDate(value) {
  return value
    ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
    : '—';
}

function toLocalDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function RepairReport({ report, equipmentId, canManage, onUpdate, pending }) {
  async function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const status = data.get('status');
    const assignedTo = String(data.get('assignedTo') ?? '').trim();
    const dueAt = String(data.get('repairDueAt') ?? '');
    const cost = String(data.get('repairCostUgx') ?? '');
    const resolutionNote = String(data.get('resolutionNote') ?? '').trim();
    const body = {
      status,
      ...(assignedTo ? { assignedTo } : {}),
      ...(dueAt ? { repairDueAt: new Date(dueAt).toISOString() } : {}),
      ...(cost ? { repairCostUgx: Number(cost) } : {}),
      ...(resolutionNote ? { resolutionNote } : {}),
    };
    await onUpdate({ faultId: report.id, equipmentId, body });
  }

  return (
    <article className="live-panel equipment-repair-card" aria-label={`Fault reported ${formatDate(report.reportedAt)}`}>
      <div className="live-page-heading">
        <div>
          <h3 className="tx-panel-title">{report.repairStatus.replaceAll('_', ' ')}</h3>
          <p>{report.description}</p>
        </div>
        {report.slaBreached && <StatusDot tone="danger">Past target date</StatusDot>}
      </div>
      <dl className="form-grid">
        <div><dt>Reported</dt><dd>{formatDate(report.reportedAt)}</dd></div>
        <div><dt>Reported by</dt><dd>{report.reportedBy}</dd></div>
        <div><dt>Assigned to</dt><dd>{report.assignedTo || 'Unassigned'}</dd></div>
        <div><dt>Target date</dt><dd>{formatDate(report.repairDueAt)}</dd></div>
        <div><dt>Repair cost</dt><dd>{report.repairCostUgx == null ? 'Not recorded' : `UGX ${report.repairCostUgx.toLocaleString('en-US')}`}</dd></div>
        {report.resolvedAt && <div><dt>Resolved</dt><dd>{formatDate(report.resolvedAt)}</dd></div>}
      </dl>
      {report.resolutionNote && <p><b>Resolution:</b> {report.resolutionNote}</p>}

      {canManage && report.repairStatus !== 'RESOLVED' && (
        <form className="tx-form" onSubmit={submit} key={`${report.id}-${report.repairStatus}`}>
          <div className="form-grid">
            <label className="form-field">Repair status
              <select name="status" defaultValue={report.repairStatus}>
                <option value="OPEN">Open</option>
                <option value="IN_REPAIR">In repair</option>
                <option value="RESOLVED">Resolved</option>
              </select>
            </label>
            <label className="form-field">Assigned technician
              <input name="assignedTo" maxLength={254} defaultValue={report.assignedTo ?? ''} />
            </label>
            <label className="form-field">Target date
              <input name="repairDueAt" type="datetime-local" defaultValue={toLocalDateTime(report.repairDueAt)} />
            </label>
            <label className="form-field">Repair cost (UGX)
              <input name="repairCostUgx" type="number" min="0" step="1" defaultValue={report.repairCostUgx ?? ''} />
            </label>
            <label className="form-field">Resolution note
              <textarea name="resolutionNote" rows={2} maxLength={2000} defaultValue={report.resolutionNote ?? ''} />
            </label>
          </div>
          <p className="field-note">A technician is required to start a repair; add a resolution note before closing it.</p>
          <div className="tx-actions">
            <button type="submit" className="btn btn-primary" disabled={pending}>
              <Wrench size={14} />Update repair
            </button>
          </div>
        </form>
      )}
    </article>
  );
}

export function EquipmentListPage({ token, roles = [] }) {
  const [searchParams] = useSearchParams();
  const linkedEquipmentId = searchParams.get('equipment');
  const [selectedEquipmentId, setSelectedEquipmentId] = useState(null);
  const [activeState, setActiveState] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [repairFailure, setRepairFailure] = useState(null);
  const [faultReportEquipmentId, setFaultReportEquipmentId] = useState(null);
  const [faultDescription, setFaultDescription] = useState('');
  const [faultReportFailure, setFaultReportFailure] = useState(null);
  const [faultReportNotice, setFaultReportNotice] = useState('');
  const equipmentQuery = useEquipmentList(token);
  const faultHistoryQuery = useEquipmentFaultHistory(token, selectedEquipmentId);
  const reportFault = useReportEquipmentFault(token);
  const updateRepair = useUpdateEquipmentRepair(token);
  const createEquipment = useCreateEquipment(token);
  const [equipmentInvalid, setEquipmentInvalid] = useState([]);
  const updateEquipment = useUpdateEquipment(token);
  const deleteEquipment = useDeleteEquipment(token);
  const [equipmentForm, setEquipmentForm] = useState(null);
  const [equipmentFormError, setEquipmentFormError] = useState('');
  const [assetFailure, setAssetFailure] = useState(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [scrollToHistory, setScrollToHistory] = useState(false);
  const faultReportCloseRef = useRef(null);
  const equipmentFormCloseRef = useRef(null);
  const detailsRef = useRef(null);
  const detailsCloseRef = useRef(null);
  const detailsHistoryRef = useRef(null);
  const detailsTriggerRef = useRef(null);
  const items = equipmentQuery.data ?? [];
  const availableUnits = items.reduce((total, item) => total + item.availableQuantity, 0);
  const totalUnits = items.reduce((total, item) => total + item.totalQuantity, 0);
  const faultyCount = items.filter((item) => item.state === 'FAULTY').length;
  const filteredItems = items.filter((item) => {
    const matchesState = activeState === 'ALL' || item.state === activeState;
    const query = searchText.trim().toLowerCase();
    const matchesSearch = !query || `${item.name} ${item.assetTag} ${item.category} ${item.location}`.toLowerCase().includes(query);
    return matchesState && matchesSearch;
  });
  const canManageRepairs = roles.some((role) => REPAIR_MANAGER_ROLES.includes(role));
  const selectedItem = items.find((item) => item.id === selectedEquipmentId) ?? null;
  // The details window steps aside while a fault report or edit form is open,
  // and comes back when that form closes.
  const showDetails = Boolean(selectedItem) && !faultReportEquipmentId && !equipmentForm;

  useEffect(() => {
    if (!faultReportEquipmentId) return undefined;
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    faultReportCloseRef.current?.focus();
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setFaultReportEquipmentId(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', closeOnEscape);
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [faultReportEquipmentId]);

  // Depend on open/closed only: the form object changes on every keystroke, and
  // re-running this effect would hand focus back to the page and block typing.
  const equipmentFormOpen = Boolean(equipmentForm);
  useEffect(() => {
    if (!equipmentFormOpen) return undefined;
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    (document.querySelector('.equipment-form-modal input') ?? equipmentFormCloseRef.current)?.focus();
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setEquipmentForm(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', closeOnEscape);
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [equipmentFormOpen]);

  useEffect(() => {
    if (!showDetails) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    detailsCloseRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        closeDetails();
        return;
      }
      if (event.key !== 'Tab' || !detailsRef.current) return;
      const focusable = [...detailsRef.current.querySelectorAll(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
    // closeDetails only touches state setters and refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showDetails]);

  useEffect(() => {
    if (!showDetails || !scrollToHistory) return;
    detailsHistoryRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    setScrollToHistory(false);
  }, [showDetails, scrollToHistory, faultHistoryQuery.isLoading]);

  function openDetails(item, { history = false, confirmDelete = false, trigger = null } = {}) {
    detailsTriggerRef.current = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setAssetFailure(null);
    setRepairFailure(null);
    setConfirmingDelete(confirmDelete);
    setScrollToHistory(history);
    setSelectedEquipmentId(item.id);
  }

  function closeDetails() {
    setSelectedEquipmentId(null);
    setConfirmingDelete(false);
    const trigger = detailsTriggerRef.current;
    detailsTriggerRef.current = null;
    if (trigger && document.contains(trigger)) window.requestAnimationFrame(() => trigger.focus());
  }

  function startFaultReport(item) {
    setFaultReportNotice('');
    setFaultReportFailure(null);
    setFaultDescription('');
    setFaultReportEquipmentId(item.id);
  }

  function openCreateEquipment() {
    setEquipmentFormError('');
    setEquipmentInvalid([]);
    setEquipmentForm({ id: null, name: '', category: '', assetTag: '', totalQuantity: '1', location: '', note: '' });
  }

  function openEditEquipment(item) {
    setEquipmentFormError('');
    setEquipmentInvalid([]);
    setEquipmentForm({
      id: item.id,
      name: item.name,
      category: item.category ?? '',
      assetTag: item.assetTag,
      totalQuantity: String(item.totalQuantity),
      location: item.location ?? '',
      note: item.note ?? '',
    });
  }

  function setEquipmentField(field) {
    return (event) => {
      setEquipmentForm((prev) => ({ ...prev, [field]: event.target.value }));
      setEquipmentInvalid((prev) => (prev.includes(field) ? prev.filter((name) => name !== field) : prev));
    };
  }

  async function submitEquipmentForm(event) {
    event.preventDefault();
    if (!equipmentForm) return;
    setEquipmentFormError('');
    setEquipmentInvalid([]);
    const totalQuantity = Number(equipmentForm.totalQuantity);
    const problems = [];
    if (!equipmentForm.name.trim()) problems.push(['name', 'Enter the equipment name.']);
    if (!equipmentForm.assetTag.trim()) problems.push(['assetTag', 'Enter a unique asset tag.']);
    if (!Number.isInteger(totalQuantity) || totalQuantity < 1) problems.push(['totalQuantity', 'Total quantity must be at least one.']);
    if (problems.length > 0) {
      setEquipmentInvalid(problems.map(([field]) => field));
      setEquipmentFormError({
        title: problems.length === 1 ? 'One thing needs fixing' : `${problems.length} things need fixing`,
        items: problems.map(([, message]) => message),
      });
      return;
    }
    const body = {
      name: equipmentForm.name.trim(),
      category: equipmentForm.category.trim(),
      assetTag: equipmentForm.assetTag.trim(),
      totalQuantity,
      location: equipmentForm.location.trim(),
      note: equipmentForm.note.trim(),
    };
    try {
      if (equipmentForm.id) {
        await updateEquipment.mutateAsync({ id: equipmentForm.id, body });
      } else {
        await createEquipment.mutateAsync(body);
      }
      setEquipmentForm(null);
    } catch (reason) {
      setEquipmentFormError({ title: 'This asset could not be saved', items: [reason instanceof Error ? reason.message : 'Something went wrong. Please try again.'] });
    }
  }

  async function removeEquipment(item) {
    setAssetFailure(null);
    try {
      await deleteEquipment.mutateAsync(item.id);
      if (selectedEquipmentId === item.id) closeDetails();
    } catch (reason) {
      setAssetFailure(reason);
    }
  }

  async function submitFaultReport(event) {
    event.preventDefault();
    if (!faultReportEquipmentId || !faultDescription.trim()) return;
    setFaultReportFailure(null);
    try {
      const updated = await reportFault.mutateAsync({
        equipmentId: faultReportEquipmentId,
        description: faultDescription.trim(),
      });
      setFaultReportNotice(`Fault reported for ${updated.name}. This item is now marked faulty and cannot be loaned until cleared.`);
      setFaultDescription('');
      setFaultReportEquipmentId(null);
    } catch (reason) {
      setFaultReportFailure(reason);
    }
  }

  async function updateRepairRecord(variables) {
    setRepairFailure(null);
    try {
      await updateRepair.mutateAsync(variables);
      return true;
    } catch (reason) {
      setRepairFailure(reason);
      return false;
    }
  }

  const guide = usePageGuide({ storageKey: GUIDE_KEY, steps: GUIDE_STEPS, ready: !equipmentQuery.isLoading });

  return (
    <div className="live-page page-enter equipment-register-page">
      <PageGuide guide={guide} steps={GUIDE_STEPS} label='Equipment register' titleId='equipment-guide' />
      <section className="inbox-hero equipment-register-hero" aria-labelledby="equipment-register-title">
        <div className="inbox-hero-copy">
          <p className="inbox-eyebrow"><Sparkles size={13} aria-hidden="true" /> MULTIMEDIA · EQUIPMENT</p>
          <h1 id="equipment-register-title">Equipment <em>register</em></h1>
          <p className="inbox-hero-description">
            Keep cameras, audio, lighting and support gear visible, accounted for and ready for the next production.
          </p>
          <div className="inbox-hero-meta">
            <span><i /> {items.length} assets in the register</span>
            <span>{availableUnits} of {totalUnits} units ready to book</span>
          </div>
          <div className="equipment-hero-actions" id="equipment-hero-actions">
            <PageGuideTrigger guide={guide} />
            {canManageRepairs && (
              <button type="button" className="btn btn-outline" onClick={openCreateEquipment}>
                <Plus size={15} />Add asset
              </button>
            )}
          </div>
        </div>
        <div className="inbox-hero-art" aria-hidden="true">
          <div className="inbox-orbit inbox-orbit-one" />
          <div className="inbox-orbit inbox-orbit-two" />
          <div className="equipment-hero-mark"><Camera size={35} strokeWidth={1.5} /></div>
          <div className="inbox-float-card equipment-hero-float">
            <span className="inbox-float-icon"><TriangleAlert size={14} /></span>
            <span><b>{faultyCount}</b><small>need attention</small></span>
          </div>
          <span className="inbox-spark inbox-spark-one">✦</span>
          <span className="inbox-spark inbox-spark-two">✧</span>
        </div>
      </section>

      <ErrorBanner
        error={equipmentQuery.error || (!showDetails && (assetFailure || (!faultReportEquipmentId && faultReportFailure)))}
        fallback="Could not load or update equipment."
      />
      {faultReportNotice && (
        <div className="tx-success tx-success-block equipment-fault-report-notice" role="status">
          <BellRing size={16} /><span>{faultReportNotice}</span>
        </div>
      )}

      {equipmentQuery.isLoading ? (
        <Loading label="Loading equipment…" variant="table" />
      ) : (
        <section className="equipment-inventory" aria-label="Equipment inventory">
          <div className="equipment-inventory-heading">
            <div>
              <p className="eyebrow">STUDIO ASSETS</p>
              <h2>Equipment inventory</h2>
              <p>Find an item, check availability, or open its repair history.</p>
            </div>
            <span className="equipment-result-count">{filteredItems.length} of {items.length} assets</span>
          </div>

          <div className="equipment-table-toolbar">
            <div className="equipment-state-filters" role="group" aria-label="Filter equipment by state">
              {STATE_FILTERS.map((filter) => {
                const count = filter.key === 'ALL'
                  ? items.length
                  : items.filter((item) => item.state === filter.key).length;
                const filterClass = filter.key.toLowerCase().replace('_', '-');

                return (
                  <button
                    key={filter.key}
                    type="button"
                    className={`equipment-state-filter equipment-state-filter--${filterClass} ${activeState === filter.key ? 'is-active' : ''}`}
                    aria-pressed={activeState === filter.key}
                    onClick={() => setActiveState(filter.key)}
                  >
                    <span>{filter.label}</span>
                    <b>{count}</b>
                  </button>
                );
              })}
            </div>
            <label className="equipment-search">
              <Search size={15} aria-hidden="true" />
              <span className="sr-only">Search equipment</span>
              <input
                type="search"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search equipment or asset tag"
              />
            </label>
          </div>

          <div className="equipment-table-wrap">
            <table className="equipment-table" aria-label="Multimedia equipment register">
              <thead>
                <tr>
                  <th scope="col">Asset tag</th>
                  <th scope="col">Equipment</th>
                  <th scope="col">Available / total</th>
                  <th scope="col">State</th>
                  <th scope="col">Location</th>
                  <th scope="col">Note</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => {
                  const availability = item.totalQuantity > 0
                    ? Math.round((item.availableQuantity / item.totalQuantity) * 100)
                    : 0;
                  return (
                    <tr
                      key={item.id}
                      className="equipment-row"
                      data-state={item.state}
                      tabIndex={0}
                      title={`Open details for ${item.name}`}
                      onClick={(event) => {
                        if (event.target.closest('button, a, input, select, textarea')) return;
                        openDetails(item, { trigger: event.currentTarget });
                      }}
                      onKeyDown={(event) => {
                        if (event.target !== event.currentTarget) return;
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          openDetails(item, { trigger: event.currentTarget });
                        }
                      }}
                      data-testid={`equipment-row-${item.id}`}
                      data-notification-target={item.id === linkedEquipmentId ? 'true' : undefined}
                      style={item.id === linkedEquipmentId ? { background: '#fff8e6', outline: '2px solid #d59b3d', outlineOffset: '-2px' } : undefined}
                    >
                      <td><span className="equipment-asset-tag">{item.assetTag}</span></td>
                      <td>
                        <div className="equipment-name-cell">
                          <span className="equipment-item-icon"><Camera size={15} aria-hidden="true" /></span>
                          <span><b>{item.name}</b><small>{item.category}</small></span>
                        </div>
                      </td>
                      <td>
                        <div className="equipment-quantity" aria-label={`${item.availableQuantity} of ${item.totalQuantity} units available`}>
                          <strong>{item.availableQuantity}</strong><span>of {item.totalQuantity}</span>
                        </div>
                        <div className="equipment-availability-track" aria-hidden="true" data-level={availability === 0 ? 'none' : availability < 40 ? 'low' : 'ok'}>
                          <span style={{ width: `${availability}%` }} />
                        </div>
                      </td>
                      <td><EquipmentStateBadge state={item.state} /></td>
                      <td><span className="equipment-location"><MapPin size={13} aria-hidden="true" />{item.location || 'Not set'}</span></td>
                      <td className="equipment-note" title={item.note || undefined}>{item.note || '—'}</td>
                      <td className="equipment-actions">
                        <div className="equipment-row-actions">
                          {item.state === 'FAULTY' && (
                            <span className="equipment-fault-chip"><TriangleAlert size={12} aria-hidden="true" />Fault reported</span>
                          )}
                          <button
                            type="button"
                            className="equipment-icon-action"
                            aria-label="View details"
                            title="View details"
                            onClick={(event) => openDetails(item, { trigger: event.currentTarget })}
                          >
                            <Eye size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="equipment-icon-action"
                            aria-label="Repair history"
                            title="Repair history"
                            aria-expanded={showDetails && selectedEquipmentId === item.id}
                            onClick={(event) => openDetails(item, { history: true, trigger: event.currentTarget })}
                          >
                            <Wrench size={15} aria-hidden="true" />
                          </button>
                          {item.state !== 'FAULTY' && (
                            <button
                              type="button"
                              className="equipment-icon-action is-warning equipment-report-fault-button"
                              aria-label="Report fault"
                              title="Report fault"
                              onClick={() => startFaultReport(item)}
                            >
                              <TriangleAlert size={15} aria-hidden="true" />
                            </button>
                          )}
                          {canManageRepairs && (
                            <>
                              <button
                                type="button"
                                className="equipment-icon-action"
                                aria-label="Edit asset"
                                title="Edit asset"
                                onClick={() => openEditEquipment(item)}
                              >
                                <Pencil size={15} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="equipment-icon-action is-danger"
                                aria-label="Delete asset"
                                title="Delete asset"
                                onClick={(event) => openDetails(item, { confirmDelete: true, trigger: event.currentTarget })}
                                disabled={deleteEquipment.isPending}
                              >
                                <Trash2 size={15} aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredItems.length === 0 && (
                  <tr><td colSpan={7} className="equipment-table-empty">
                    {items.length === 0 ? 'No equipment registered yet.' : 'No equipment matches these filters.'}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {showDetails && (
        <div
          className="equipment-fault-modal-overlay equipment-details-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="equipment-details-title"
          onClick={closeDetails}
        >
          <section ref={detailsRef} className="equipment-details-modal" onClick={(event) => event.stopPropagation()}>
            <header className="equipment-details-header">
              <span className="equipment-details-icon" aria-hidden="true"><Camera size={22} strokeWidth={1.7} /></span>
              <div className="equipment-details-heading">
                <p className="eyebrow">EQUIPMENT · DETAILS</p>
                <h2 id="equipment-details-title">{selectedItem.name}</h2>
                <div className="equipment-details-tags">
                  <span className="equipment-asset-tag">{selectedItem.assetTag}</span>
                  {selectedItem.category && <span className="equipment-details-category">{selectedItem.category}</span>}
                  <EquipmentStateBadge state={selectedItem.state} />
                </div>
              </div>
              <button
                ref={detailsCloseRef}
                type="button"
                className="equipment-fault-modal-close"
                aria-label="Close equipment details"
                onClick={closeDetails}
              >
                <X size={17} />
              </button>
            </header>

            <div className="equipment-details-body">
              <ErrorBanner
                error={faultHistoryQuery.error || repairFailure || assetFailure}
                fallback="Could not load or update this equipment."
              />

              {selectedItem.state === 'FAULTY' && (
                <div className="equipment-details-alert" role="note">
                  <TriangleAlert size={17} aria-hidden="true" />
                  <div>
                    <b>Out of circulation</b>
                    <span>A fault is open on this item, so it cannot be loaned until the repair is resolved.</span>
                  </div>
                </div>
              )}

              <div className="equipment-details-stats">
                <div className="equipment-details-stat equipment-details-stat--wide">
                  <span className="equipment-details-stat-label"><Boxes size={13} aria-hidden="true" />Availability</span>
                  <strong>
                    {selectedItem.availableQuantity}
                    <small> of {selectedItem.totalQuantity} units ready</small>
                  </strong>
                  <div className="equipment-availability-track" aria-hidden="true">
                    <span style={{ width: `${selectedItem.totalQuantity > 0 ? Math.round((selectedItem.availableQuantity / selectedItem.totalQuantity) * 100) : 0}%` }} />
                  </div>
                </div>
                <div className="equipment-details-stat">
                  <span className="equipment-details-stat-label"><MapPin size={13} aria-hidden="true" />Location</span>
                  <p>{selectedItem.location || 'Not set'}</p>
                </div>
                <div className="equipment-details-stat">
                  <span className="equipment-details-stat-label"><Tag size={13} aria-hidden="true" />Category</span>
                  <p>{selectedItem.category || 'Not set'}</p>
                </div>
              </div>

              <div className="equipment-details-note">
                <span className="equipment-details-stat-label"><StickyNote size={13} aria-hidden="true" />Note</span>
                <p>{selectedItem.note || 'No note recorded for this asset.'}</p>
              </div>

              <section
                ref={detailsHistoryRef}
                className="equipment-details-history"
                aria-label="Equipment repair history"
              >
                <div className="equipment-details-section-heading">
                  <h3><Wrench size={15} aria-hidden="true" />Repair history</h3>
                  {!faultHistoryQuery.isLoading && (
                    <span className="equipment-details-count">{faultHistoryQuery.data?.length ?? 0}</span>
                  )}
                </div>
                {faultHistoryQuery.isLoading ? <Loading label="Loading repair history…" /> : null}
                {!faultHistoryQuery.isLoading && (faultHistoryQuery.data?.length ?? 0) === 0 && (
                  <p className="equipment-details-empty">No faults have been reported for this equipment.</p>
                )}
                <div className="tx-stack">
                  {(faultHistoryQuery.data ?? []).map((report) => (
                    <RepairReport
                      key={report.id}
                      report={report}
                      equipmentId={selectedItem.id}
                      canManage={canManageRepairs}
                      onUpdate={updateRepairRecord}
                      pending={updateRepair.isPending}
                    />
                  ))}
                </div>
                {!canManageRepairs && <p className="field-note">Repair assignment and status updates are available to Multimedia officers, coordinators, and administrators.</p>}
              </section>
            </div>

            <footer className="equipment-details-footer">
              {confirmingDelete ? (
                <div className="equipment-details-confirm" role="group" aria-label="Confirm delete">
                  <p>
                    <Trash2 size={15} aria-hidden="true" />
                    <span>Delete <b>{selectedItem.name}</b> ({selectedItem.assetTag})? This cannot be undone.</span>
                  </p>
                  <div className="equipment-details-actions">
                    <button type="button" className="btn btn-outline" onClick={() => setConfirmingDelete(false)} disabled={deleteEquipment.isPending}>
                      Keep asset
                    </button>
                    <button type="button" className="btn equipment-danger-button" onClick={() => void removeEquipment(selectedItem)} disabled={deleteEquipment.isPending}>
                      {deleteEquipment.isPending ? <LoaderCircle size={14} className="spin" /> : <Trash2 size={14} />}
                      {deleteEquipment.isPending ? 'Deleting…' : 'Delete asset'}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <button type="button" className="btn btn-outline" onClick={closeDetails}>Close</button>
                  <div className="equipment-details-actions">
                    {selectedItem.state !== 'FAULTY' && (
                      <button type="button" className="btn equipment-warning-button" onClick={() => startFaultReport(selectedItem)}>
                        <TriangleAlert size={14} />Report fault
                      </button>
                    )}
                    {canManageRepairs && (
                      <>
                        <button type="button" className="btn btn-outline equipment-danger-outline" onClick={() => setConfirmingDelete(true)}>
                          <Trash2 size={14} />Delete asset
                        </button>
                        <button type="button" className="btn btn-primary" onClick={() => openEditEquipment(selectedItem)}>
                          <Pencil size={14} />Edit asset
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </footer>
          </section>
        </div>
      )}

      {faultReportEquipmentId && (
        <div
          className="equipment-fault-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="equipment-fault-modal-title"
          aria-describedby="equipment-fault-modal-description"
          onClick={() => setFaultReportEquipmentId(null)}
        >
          <section className="equipment-fault-modal" onClick={(event) => event.stopPropagation()}>
            <div className="equipment-fault-modal-heading">
              <div>
                <p className="eyebrow">EQUIPMENT · MAINTENANCE</p>
                <h2 id="equipment-fault-modal-title">Report a fault</h2>
                <p id="equipment-fault-modal-description">Tell the Multimedia team what needs attention so the item can be taken out of circulation.</p>
              </div>
              <button
                ref={faultReportCloseRef}
                type="button"
                className="equipment-fault-modal-close"
                aria-label="Close fault report"
                onClick={() => setFaultReportEquipmentId(null)}
              >
                <X size={17} />
              </button>
            </div>
            <form className="tx-form equipment-fault-modal-form" onSubmit={submitFaultReport}>
              <label className="form-field">
                Equipment*
                <select
                  required
                  value={faultReportEquipmentId}
                  onChange={(event) => setFaultReportEquipmentId(event.target.value)}
                  disabled={equipmentQuery.isLoading}
                >
                  {items.filter((item) => item.state !== 'FAULTY').map((item) => (
                    <option key={item.id} value={item.id}>{item.name} ({item.assetTag})</option>
                  ))}
                </select>
                {items.find((item) => item.id === faultReportEquipmentId)?.state && (
                  <span className="field-note">
                    Currently <EquipmentStateBadge state={items.find((item) => item.id === faultReportEquipmentId).state} />
                  </span>
                )}
              </label>
              <label className="form-field">
                Description*
                <textarea
                  required
                  rows={4}
                  maxLength={2000}
                  value={faultDescription}
                  onChange={(event) => setFaultDescription(event.target.value)}
                  placeholder="What is wrong? When did it happen?"
                />
              </label>
              {faultReportFailure && <ErrorBanner error={faultReportFailure} fallback="Could not send the report." />}
              <div className="tx-actions">
                <button type="submit" className="btn btn-primary" disabled={reportFault.isPending || !faultReportEquipmentId || !faultDescription.trim()}>
                  {reportFault.isPending ? <LoaderCircle size={15} className="spin" /> : <TriangleAlert size={14} />}
                  Report fault
                </button>
                <button type="button" className="btn btn-outline" onClick={() => setFaultReportEquipmentId(null)}>Cancel</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {equipmentForm && (
        <div
          className="equipment-fault-modal-overlay equipment-form-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="equipment-form-modal-title"
          onClick={() => setEquipmentForm(null)}
        >
          <section className="equipment-form-modal" onClick={(event) => event.stopPropagation()}>
            <header className="equipment-form-modal__head">
              <span className="equipment-form-modal__icon" aria-hidden="true">{equipmentForm.id ? <Pencil size={21} /> : <Boxes size={21} />}</span>
              <div>
                <p className="equipment-form-modal__eyebrow">EQUIPMENT · REGISTER</p>
                <h2 id="equipment-form-modal-title">{equipmentForm.id ? 'Edit equipment' : 'Add equipment'}</h2>
                <p>Register a studio asset or update its stock and storage details.</p>
              </div>
              <button
                ref={equipmentFormCloseRef}
                type="button"
                className="equipment-form-modal__close"
                aria-label="Close equipment form"
                onClick={() => setEquipmentForm(null)}
              >
                <X size={17} />
              </button>
            </header>
            <form className="equipment-form-modal__form" onSubmit={submitEquipmentForm} noValidate>
              <div className="equipment-form-modal__body">
                <fieldset className="equipment-form-section">
                  <legend><Tag size={14} aria-hidden="true" />Identity</legend>
                  <div className="equipment-form-grid">
                    <label className="equipment-field equipment-field--wide">
                      <span>Name<em>*</em></span>
                      <input autoFocus placeholder="e.g. Sony A7 III camera" value={equipmentForm.name} onChange={setEquipmentField('name')} aria-invalid={equipmentInvalid.includes('name') || undefined} />
                    </label>
                    <label className="equipment-field">
                      <span>Asset tag<em>*</em></span>
                      <input placeholder="e.g. MM-CAM-014" value={equipmentForm.assetTag} onChange={setEquipmentField('assetTag')} aria-invalid={equipmentInvalid.includes('assetTag') || undefined} />
                    </label>
                    <label className="equipment-field">
                      <span>Category</span>
                      <input placeholder="e.g. Camera, Audio, Lighting" value={equipmentForm.category} onChange={setEquipmentField('category')} />
                    </label>
                  </div>
                </fieldset>
                <fieldset className="equipment-form-section">
                  <legend><MapPin size={14} aria-hidden="true" />Stock &amp; storage</legend>
                  <div className="equipment-form-grid">
                    <label className="equipment-field">
                      <span>Total quantity<em>*</em></span>
                      <input type="number" min="1" max="100000" inputMode="numeric" value={equipmentForm.totalQuantity} onChange={setEquipmentField('totalQuantity')} aria-invalid={equipmentInvalid.includes('totalQuantity') || undefined} />
                    </label>
                    <label className="equipment-field">
                      <span>Location</span>
                      <input placeholder="e.g. Studio store, shelf B" value={equipmentForm.location} onChange={setEquipmentField('location')} />
                    </label>
                    <label className="equipment-field equipment-field--wide">
                      <span>Note <small>Optional</small></span>
                      <textarea rows={3} placeholder="Condition, accessories included, handling instructions…" value={equipmentForm.note} onChange={setEquipmentField('note')} />
                    </label>
                  </div>
                </fieldset>
                {equipmentFormError && (
                  <FormAlert
                    title={equipmentFormError.title ?? 'This asset could not be saved'}
                    items={equipmentFormError.items ?? [String(equipmentFormError)]}
                    onDismiss={() => setEquipmentFormError('')}
                  />
                )}
              </div>
              <footer className="equipment-form-modal__footer">
                <button type="button" className="btn btn-outline" onClick={() => setEquipmentForm(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={createEquipment.isPending || updateEquipment.isPending}>
                  {createEquipment.isPending || updateEquipment.isPending ? 'Saving…' : equipmentForm.id ? 'Save changes' : 'Add equipment'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
