import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, BellRing, Camera, LoaderCircle, MapPin, Pencil, Plus, Search, Sparkles, Trash2, TriangleAlert, Wrench, X } from 'lucide-react';
import {
  useCreateEquipment,
  useDeleteEquipment,
  useEquipmentFaultHistory,
  useEquipmentList,
  useReportEquipmentFault,
  useUpdateEquipment,
  useUpdateEquipmentRepair,
} from '@/hooks/useEquipment';
import { EquipmentStateBadge, ErrorBanner, Loading, StatusDot } from './shared';
import '../notifications.css';
import './EquipmentListPage.css';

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
    <article className="live-panel" aria-label={`Fault reported ${formatDate(report.reportedAt)}`}>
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
  const updateEquipment = useUpdateEquipment(token);
  const deleteEquipment = useDeleteEquipment(token);
  const [equipmentForm, setEquipmentForm] = useState(null);
  const [equipmentFormError, setEquipmentFormError] = useState('');
  const [assetFailure, setAssetFailure] = useState(null);
  const faultReportCloseRef = useRef(null);
  const equipmentFormCloseRef = useRef(null);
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

  useEffect(() => {
    if (!equipmentForm) return undefined;
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    equipmentFormCloseRef.current?.focus();
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setEquipmentForm(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', closeOnEscape);
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [equipmentForm]);

  function openCreateEquipment() {
    setEquipmentFormError('');
    setEquipmentForm({ id: null, name: '', category: '', assetTag: '', totalQuantity: '1', location: '', note: '' });
  }

  function openEditEquipment(item) {
    setEquipmentFormError('');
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
    return (event) => setEquipmentForm((prev) => ({ ...prev, [field]: event.target.value }));
  }

  async function submitEquipmentForm(event) {
    event.preventDefault();
    if (!equipmentForm) return;
    setEquipmentFormError('');
    const totalQuantity = Number(equipmentForm.totalQuantity);
    if (!equipmentForm.name.trim() || !equipmentForm.assetTag.trim()) {
      setEquipmentFormError('Name and asset tag are required.');
      return;
    }
    if (!Number.isInteger(totalQuantity) || totalQuantity < 1) {
      setEquipmentFormError('Total quantity must be at least one.');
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
      setEquipmentFormError(reason instanceof Error ? reason.message : 'Could not save this equipment.');
    }
  }

  async function removeEquipment(item) {
    if (!window.confirm(`Delete ${item.name} (${item.assetTag})? This cannot be undone.`)) return;
    setAssetFailure(null);
    try {
      await deleteEquipment.mutateAsync(item.id);
      if (selectedEquipmentId === item.id) setSelectedEquipmentId(null);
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

  return (
    <div className="live-page page-enter equipment-register-page">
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
          <div className="equipment-hero-actions">
            {canManageRepairs && (
              <button type="button" className="btn btn-outline" onClick={openCreateEquipment}>
                <Plus size={15} />Add asset
              </button>
            )}
            <Link className="btn btn-primary" to="/multimedia/equipment/lending">
              <ArrowLeftRight size={15} />Take equipment out
            </Link>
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
        error={equipmentQuery.error || faultHistoryQuery.error || repairFailure || updateRepair.error || assetFailure || (!faultReportEquipmentId && faultReportFailure)}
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
                        <div className="equipment-availability-track" aria-hidden="true">
                          <span style={{ width: `${availability}%` }} />
                        </div>
                      </td>
                      <td><EquipmentStateBadge state={item.state} /></td>
                      <td><span className="equipment-location"><MapPin size={13} aria-hidden="true" />{item.location || 'Not set'}</span></td>
                      <td className="equipment-note" title={item.note || undefined}>{item.note || '—'}</td>
                      <td className="equipment-actions">
                        {item.state === 'FAULTY' && (
                          <div><span className="tx-status tx-danger"><i aria-hidden="true" />Fault reported</span></div>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          aria-expanded={selectedEquipmentId === item.id}
                          onClick={() => setSelectedEquipmentId((current) => current === item.id ? null : item.id)}
                        >
                          <Wrench size={13} />Repair history
                        </button>
                        {item.state !== 'FAULTY' && (
                          <button
                            type="button"
                            className="tx-link-button equipment-report-fault-button"
                            onClick={() => {
                              setFaultReportNotice('');
                              setFaultReportFailure(null);
                              setFaultDescription('');
                              setFaultReportEquipmentId(item.id);
                            }}
                          >
                            <TriangleAlert size={13} />Report fault
                          </button>
                        )}
                        {canManageRepairs && (
                          <>
                            <button type="button" className="btn btn-sm btn-outline" onClick={() => openEditEquipment(item)}>
                              <Pencil size={13} />Edit asset
                            </button>
                            <button type="button" className="tx-link-button" onClick={() => removeEquipment(item)} disabled={deleteEquipment.isPending}>
                              <Trash2 size={13} />Delete asset
                            </button>
                          </>
                        )}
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

      {selectedEquipmentId && (
        <section className="live-panel" aria-label="Equipment repair history">
          <div className="live-page-heading">
            <div>
              <p className="eyebrow">EQUIPMENT · REPAIRS</p>
              <h2>{items.find((item) => item.id === selectedEquipmentId)?.name ?? 'Repair history'}</h2>
            </div>
            <button type="button" className="btn btn-outline" onClick={() => setSelectedEquipmentId(null)}>Close history</button>
          </div>
          {faultHistoryQuery.isLoading ? <Loading label="Loading repair history…" /> : null}
          {!faultHistoryQuery.isLoading && (faultHistoryQuery.data?.length ?? 0) === 0 && (
            <p>No faults have been reported for this equipment.</p>
          )}
          <div className="tx-stack">
            {(faultHistoryQuery.data ?? []).map((report) => (
              <RepairReport
                key={report.id}
                report={report}
                equipmentId={selectedEquipmentId}
                canManage={canManageRepairs}
                onUpdate={updateRepairRecord}
                pending={updateRepair.isPending}
              />
            ))}
          </div>
          {!canManageRepairs && <p className="field-note">Repair assignment and status updates are available to Multimedia officers, coordinators, and administrators.</p>}
        </section>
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
          className="equipment-fault-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="equipment-form-modal-title"
          onClick={() => setEquipmentForm(null)}
        >
          <section className="equipment-fault-modal" onClick={(event) => event.stopPropagation()}>
            <div className="equipment-fault-modal-heading">
              <div>
                <p className="eyebrow">EQUIPMENT · REGISTER</p>
                <h2 id="equipment-form-modal-title">{equipmentForm.id ? 'Edit equipment' : 'Add equipment'}</h2>
                <p>Register a studio asset or update its stock and storage details.</p>
              </div>
              <button
                ref={equipmentFormCloseRef}
                type="button"
                className="equipment-fault-modal-close"
                aria-label="Close equipment form"
                onClick={() => setEquipmentForm(null)}
              >
                <X size={17} />
              </button>
            </div>
            <form className="tx-form equipment-fault-modal-form" onSubmit={submitEquipmentForm}>
              <div className="form-grid">
                <label className="form-field">Name*
                  <input required value={equipmentForm.name} onChange={setEquipmentField('name')} />
                </label>
                <label className="form-field">Asset tag*
                  <input required value={equipmentForm.assetTag} onChange={setEquipmentField('assetTag')} />
                </label>
                <label className="form-field">Category
                  <input value={equipmentForm.category} onChange={setEquipmentField('category')} />
                </label>
                <label className="form-field">Total quantity*
                  <input type="number" min="1" max="100000" required value={equipmentForm.totalQuantity} onChange={setEquipmentField('totalQuantity')} />
                </label>
                <label className="form-field">Location
                  <input value={equipmentForm.location} onChange={setEquipmentField('location')} />
                </label>
                <label className="form-field">Note
                  <textarea rows={2} value={equipmentForm.note} onChange={setEquipmentField('note')} />
                </label>
              </div>
              {equipmentFormError && <p className="tx-field-error" role="alert">{equipmentFormError}</p>}
              <div className="tx-actions">
                <button type="submit" className="btn btn-primary" disabled={createEquipment.isPending || updateEquipment.isPending}>
                  {createEquipment.isPending || updateEquipment.isPending ? 'Saving…' : equipmentForm.id ? 'Save changes' : 'Add equipment'}
                </button>
                <button type="button" className="btn btn-outline" onClick={() => setEquipmentForm(null)}>Cancel</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
