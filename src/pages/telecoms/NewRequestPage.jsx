import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cpu,
  Info,
  LoaderCircle,
  Radio,
  Save,
  Send,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { CUSTOMER_TYPES, TELECOMS_RULES, todayIso } from '@/lib/telecoms';
import {
  useCreateTelecomsRequest,
  usePublishedTelecomsRules,
  useSubmitTelecomsRequestDraft,
  useTelecomsRequest,
  useUpdateTelecomsRequestDraft,
} from '@/hooks/useTelecoms';
import { allMustAcceptAccepted, RulesAcceptance } from '@/components/RulesAcceptance';
import { CurvedSelect } from '@/components/CurvedSelect';
import { SubmissionDatePicker } from '@/components/SubmissionDatePicker';
import { getAccountIdentity } from '@/lib/auth';
import { ErrorBanner, Loading, PageHeading } from './shared';
import { useUnauthorizedRedirect } from './helpers';

const RULES_ACCEPTANCE_STORAGE_KEY = 'telecoms-lab-rules-acceptance.v1';

const EMPTY_REQUEST = {
  customerName: '',
  customerType: 'Student',
  serviceWanted: '',
  equipmentInvolved: '',
  preferredDate: '',
  rulesAccepted: false,
};

export function NewRequestPage({ token, onUnauthorized }) {
  const [searchParams] = useSearchParams();
  const draftId = searchParams.get('draft') ?? '';
  const requestQuery = useTelecomsRequest(token, draftId);
  useUnauthorizedRedirect(onUnauthorized, requestQuery.error);

  if (draftId && requestQuery.isLoading) return <Loading label="Loading draft…" variant="form" />;
  if (draftId && requestQuery.data && requestQuery.data.status !== 'DRAFT') {
    return (
      <div className="live-page page-enter">
        <PageHeading
          eyebrow="TELECOMS · SERVICE REQUEST"
          title="This request was already submitted."
          intro="Only drafts can be edited here."
        />
        <Link className="btn btn-primary" to={`/telecoms/requests/${requestQuery.data.id}`}>
          Open request page<ArrowRight size={15} />
        </Link>
      </div>
    );
  }

  return (
    <NewRequestForm
      key={requestQuery.data?.id ?? 'new'}
      token={token}
      draft={requestQuery.data ?? null}
      loadError={requestQuery.error}
      onUnauthorized={onUnauthorized}
    />
  );
}

function NewRequestForm({ token, draft, loadError, onUnauthorized }) {
  const navigate = useNavigate();
  const [values, setValues] = useState(() => (draft ? {
    customerName: draft.customerName,
    customerType: draft.customerType,
    serviceWanted: draft.serviceWanted,
    equipmentInvolved: draft.equipmentInvolved,
    preferredDate: draft.preferredDate ?? '',
    rulesAccepted: draft.rulesAccepted,
  } : EMPTY_REQUEST));

  const [notice, setNotice] = useState('');
  const [rulesError, setRulesError] = useState('');
  // Rules published for Telecoms in the Rules Manager replace the built-in list when there are any.
  const publishedRules = usePublishedTelecomsRules(token);
  const usePublished = publishedRules.rules.length > 0;
  const publishedRulesWarning = publishedRules.error
    ? `Published rules could not be loaded. ${usePublished ? 'The last available published rules are shown.' : 'Built-in rules are shown.'} Confirm the current policy with an administrator.`
    : '';
  const [acceptedRuleIds, setAcceptedRuleIds] = useState([]);
  const [dialogStaticAccepted, setDialogStaticAccepted] = useState(false);
  const [rulesGateReady, setRulesGateReady] = useState(false);
  const [hasPassedRulesGate, setHasPassedRulesGate] = useState(false);
  const [isRulesDialogOpen, setIsRulesDialogOpen] = useState(true);
  const [rulesDialogNotice, setRulesDialogNotice] = useState('');
  const [rulesStorageWarning, setRulesStorageWarning] = useState('');
  const rulesDialogRef = useRef(null);
  const accountIdentity = getAccountIdentity(token);
  const acceptanceStorageKey = accountIdentity
    ? `${RULES_ACCEPTANCE_STORAGE_KEY}:${encodeURIComponent(accountIdentity)}`
    : null;
  const publishedRulesSignature = JSON.stringify(
    publishedRules.rules
      .map(({ id, title, body, version, mustAccept }) => ({ id, title, body, version, mustAccept }))
      .sort((left, right) => left.id.localeCompare(right.id)),
  );
  const rulesSignature = usePublished
    ? JSON.stringify({ mode: 'published', rules: publishedRulesSignature })
    : JSON.stringify({ mode: 'built-in', rules: TELECOMS_RULES });
  const requiredRuleIdsSignature = JSON.stringify(
    JSON.parse(publishedRulesSignature)
      .filter((rule) => rule.mustAccept)
      .map((rule) => rule.id),
  );
  const rulesAccepted = usePublished ? allMustAcceptAccepted(publishedRules.rules, acceptedRuleIds) : values.rulesAccepted;
  const canAcceptCurrentRules = usePublished
    ? allMustAcceptAccepted(publishedRules.rules, acceptedRuleIds)
    : dialogStaticAccepted;
  const createMutation = useCreateTelecomsRequest(token);
  const updateDraftMutation = useUpdateTelecomsRequestDraft(token, draft?.id ?? '');
  const submitDraftMutation = useSubmitTelecomsRequestDraft(token, draft?.id ?? '');
  const mutationError = createMutation.error || updateDraftMutation.error || submitDraftMutation.error;
  const isPending = createMutation.isPending || updateDraftMutation.isPending || submitDraftMutation.isPending;
  useUnauthorizedRedirect(onUnauthorized, mutationError);

  useEffect(() => {
    if (publishedRules.isLoading) return;

    let storedAcceptance = null;
    if (acceptanceStorageKey) {
      try {
        const serialized = window.localStorage.getItem(acceptanceStorageKey);
        storedAcceptance = serialized ? JSON.parse(serialized) : null;
      } catch {
        // The rules are fetched asynchronously, so this is the only point to report a failed consent lookup.
        // oxlint-disable-next-line react/set-state-in-effect
        setRulesStorageWarning('We could not read your saved rules acceptance. Please review the rules again.');
      }
    } else {
      setRulesStorageWarning('Your account could not be identified, so this acceptance cannot be remembered between visits.');
    }

    const storedRuleIds = Array.isArray(storedAcceptance?.acceptedRuleIds)
      ? storedAcceptance.acceptedRuleIds.filter((ruleId) => typeof ruleId === 'string')
      : [];
    const requiredRulesAccepted = JSON.parse(requiredRuleIdsSignature)
      .every((ruleId) => storedRuleIds.includes(ruleId));
    const acceptanceIsCurrent = storedAcceptance?.rulesSignature === rulesSignature
      && (usePublished ? requiredRulesAccepted : storedAcceptance.rulesAccepted === true);

    setRulesDialogNotice(
      storedAcceptance && !acceptanceIsCurrent
        ? 'The Telecoms Lab rules have changed. Review and accept the current rules to continue.'
        : '',
    );
    setAcceptedRuleIds(acceptanceIsCurrent ? storedRuleIds : []);
    setDialogStaticAccepted(acceptanceIsCurrent && !usePublished);
    setValues((current) => ({ ...current, rulesAccepted: acceptanceIsCurrent }));
    setHasPassedRulesGate(acceptanceIsCurrent);
    setIsRulesDialogOpen(!acceptanceIsCurrent);
    setRulesGateReady(true);
  }, [
    acceptanceStorageKey,
    publishedRules.isLoading,
    requiredRuleIdsSignature,
    rulesSignature,
    usePublished,
  ]);

  useEffect(() => {
    const dialog = rulesDialogRef.current;
    if (!dialog || !rulesGateReady || !isRulesDialogOpen) return;
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      dialog.querySelector('[data-rules-dialog-initial-focus], input[type="checkbox"]')?.focus();
    }
  }, [isRulesDialogOpen, rulesGateReady]);

  const acceptRulesAndContinue = () => {
    if (!canAcceptCurrentRules) return;
    const acceptance = {
      rulesSignature,
      rulesAccepted: true,
      acceptedRuleIds: usePublished ? acceptedRuleIds : [],
      acceptedAt: new Date().toISOString(),
    };
    if (acceptanceStorageKey) {
      try {
        window.localStorage.setItem(acceptanceStorageKey, JSON.stringify(acceptance));
        setRulesStorageWarning('');
      } catch {
        setRulesStorageWarning('Rules are accepted for this visit, but your browser could not save that choice for next time.');
      }
    }
    setValues((current) => ({ ...current, rulesAccepted: true }));
    setHasPassedRulesGate(true);
    setIsRulesDialogOpen(false);
  };

  const set = (field) => (event) => {
    const val = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setValues((curr) => ({ ...curr, [field]: val }));
    setNotice('');
  };

  const save = async (submit) => {
    setNotice('');
    setRulesError('');
    if (submit && !rulesAccepted) {
      setRulesError('Please accept all required rules before sending the request.');
      return;
    }
    const payload = {
      ...values,
      customerName: values.customerName.trim(),
      serviceWanted: values.serviceWanted.trim(),
      equipmentInvolved: values.equipmentInvolved.trim(),
      preferredDate: values.preferredDate || null,
      rulesAccepted,
    };
    try {
      let saved;
      if (draft) {
        saved = await updateDraftMutation.mutateAsync({ ...payload, draft: true });
        if (submit) {
          saved = await submitDraftMutation.mutateAsync();
        }
      } else {
        saved = await createMutation.mutateAsync({ ...payload, draft: !submit });
      }
      if (submit) {
        navigate(`/telecoms/review?request=${encodeURIComponent(saved.id)}`);
      } else {
        if (!draft) {
          navigate(`/telecoms/requests/new?draft=${encodeURIComponent(saved.id)}`, { replace: true });
        }
        setNotice('Request draft saved. You can continue anytime from the Review & Quote queue.');
      }
    } catch {
      // Error rendered below
    }
  };

  const onSubmit = (event) => {
    event.preventDefault();
    void save(true);
  };

  if (!rulesGateReady) return <Loading label="Loading Telecoms Lab rules…" variant="form" />;

  return (
    <>
      {hasPassedRulesGate && (
    <div className="live-page page-enter">
      <PageHeading
        eyebrow="TELECOMS · WORKFLOW 6.1"
        title="New Telecoms Service Request"
        intro="Intake submission for RF spectrum analysis, IoT firmware bench testing, PCB rework, sensor calibration, or antenna tuning."
      />
      <ErrorBanner error={loadError || mutationError} fallback="Could not save service request." />
      {notice && <p className="tx-success" role="status">{notice}</p>}
      {rulesError && <p className="tx-error" role="alert">{rulesError}</p>}

      <div className="telecoms-request-layout">
        {/* Main form section */}
        <section className="telecoms-form-main">
          <form className="live-panel tx-form" onSubmit={onSubmit}>
            <div className="form-group-head">
              <h2>Request Details</h2>
              <p>Provide customer information and specify the engineering assistance or test bench required.</p>
            </div>

            <div className="form-field">
              <label htmlFor="tl-customer-name">Customer or Organization Name *</label>
              <input
                id="tl-customer-name"
                required
                type="text"
                value={values.customerName}
                placeholder="e.g. Sarah Kintu, Kampala Radio Project, or AgriSense IoT"
                onChange={set('customerName')}
              />
            </div>

            <div className="form-field">
              <label htmlFor="tl-customer-type">Customer Category *</label>
              <CurvedSelect
                id="tl-customer-type"
                ariaLabel="Customer Category"
                value={values.customerType}
                options={CUSTOMER_TYPES}
                onChange={set('customerType')}
              />
              {values.customerType === 'Student' && (
                <p className="telecoms-form-hint">
                  <Info size={14} aria-hidden="true" />
                  Student customers receive 50% off the bench fee with valid registration.
                </p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="tl-service-wanted">Problem or Service Wanted *</label>
              <textarea
                id="tl-service-wanted"
                required
                rows={4}
                value={values.serviceWanted}
                placeholder="Describe the diagnostic, frequency tuning, harmonic attenuation, telemetry testing, or SMD soldering rework needed…"
                onChange={set('serviceWanted')}
              />
            </div>

            <div className="form-field">
              <label htmlFor="tl-equipment-involved">Equipment, Prototype or Circuit Involved *</label>
              <input
                id="tl-equipment-involved"
                required
                type="text"
                value={values.equipmentInvolved}
                placeholder="e.g. ESP32 LoRa sensor node, SiK 433MHz transceiver, 100W bandpass filter"
                onChange={set('equipmentInvolved')}
              />
            </div>

            <div className="form-field">
              <label htmlFor="tl-date-needed">Preferred Testing / Completion Date</label>
              <SubmissionDatePicker
                id="tl-date-needed"
                label="Preferred Testing / Completion Date"
                min={todayIso()}
                value={values.preferredDate}
                onChange={(date) => {
                  setValues((current) => ({ ...current, preferredDate: date }));
                  setNotice('');
                }}
              />
            </div>

            <section className="telecoms-form-rules" aria-labelledby="telecoms-form-rules-heading">
              <div className="side-card-header">
                <div className="side-card-icon">
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <h3 id="telecoms-form-rules-heading">Telecoms Lab rules accepted</h3>
                  <small>Saved for this account until the rules change</small>
                </div>
                <button
                  className="btn btn-outline telecoms-form-rules__review"
                  type="button"
                  onClick={() => {
                    setRulesDialogNotice('');
                    setIsRulesDialogOpen(true);
                  }}
                >
                  Review rules
                </button>
              </div>
              {publishedRulesWarning && <p className="telecoms-rules-storage-warning" role="alert">{publishedRulesWarning}</p>}
              {rulesStorageWarning && <p className="telecoms-rules-storage-warning" role="status">{rulesStorageWarning}</p>}
            </section>

            <div className="tx-actions form-bottom-actions">
              <button
                className="btn btn-primary"
                type="submit"
                disabled={isPending || publishedRules.isLoading || !rulesAccepted}
              >
                {isPending ? <LoaderCircle className="spin" size={15} /> : <Send size={15} />}
                Send request
              </button>
              <button
                className="btn btn-outline"
                type="button"
                onClick={() => save(false)}
                disabled={isPending || !values.customerName.trim()}
              >
                <Save size={15} />
                Save draft
              </button>
              <Link className="btn btn-outline" to="/telecoms/board">Cancel</Link>
            </div>
          </form>
        </section>

        {/* Supporting details stay available without competing with the request form. */}
        <aside className="telecoms-form-side">
          {/* Bench capabilities card */}
          <details className="live-panel telecoms-side-card telecoms-side-card-disclosure">
            <summary className="side-card-header">
              <div className="side-card-icon accent-green">
                <Radio size={20} />
              </div>
              <div>
                <h3>Bench Capabilities & Equipment</h3>
                <small>Makerere UniPod Telecoms Facility</small>
              </div>
              <ChevronDown className="side-card-disclosure-chevron" size={16} aria-hidden="true" />
            </summary>

            <div className="side-card-disclosure-content">
              <div className="capability-specs">
                <div className="spec-item">
                  <Activity size={15} />
                  <div>
                    <strong>Spectrum Analysis</strong>
                    <span>9 kHz to 6 GHz RF spectral sweep & harmonic check</span>
                  </div>
                </div>
                <div className="spec-item">
                  <Cpu size={15} />
                  <div>
                    <strong>Microcontroller & IoT</strong>
                    <span>LoRaWAN, ZigBee, ESP32, and GSM telemetry validation</span>
                  </div>
                </div>
                <div className="spec-item">
                  <Wrench size={15} />
                  <div>
                    <strong>SMD Circuit Rework</strong>
                    <span>Temperature-controlled micro-soldering & hot-air rework</span>
                  </div>
                </div>
              </div>
            </div>
          </details>

          {/* Workflow Guide Card */}
          <details className="live-panel telecoms-side-card telecoms-side-card-disclosure">
            <summary className="side-card-header">
              <div className="side-card-icon accent-blue">
                <Clock size={20} />
              </div>
              <div>
                <h3>Workflow Next Steps</h3>
                <small>Assignment 11 Lifecycle</small>
              </div>
              <ChevronDown className="side-card-disclosure-chevron" size={16} aria-hidden="true" />
            </summary>

            <div className="side-card-disclosure-content">
              <ol className="step-pipeline">
                <li className="active-step">
                  <span className="step-num">1</span>
                  <div>
                    <b>Intake & Request Logging</b>
                    <p>Customer details and target equipment recorded.</p>
                  </div>
                </li>
                <li>
                  <span className="step-num">2</span>
                  <div>
                    <b>Technical Review & Quotation</b>
                    <p>Lead engineer computes fees and consumables.</p>
                  </div>
                </li>
                <li>
                  <span className="step-num">3</span>
                  <div>
                    <b>Payment & Board Scheduling</b>
                    <p>Moved to Scheduled column upon verified payment receipt.</p>
                  </div>
                </li>
              </ol>
            </div>
          </details>
        </aside>
      </div>
    </div>
      )}
      {isRulesDialogOpen && (
        <dialog
          ref={rulesDialogRef}
          className="telecoms-rules-dialog"
          aria-labelledby="telecoms-rules-dialog-title"
          aria-describedby="telecoms-rules-dialog-description"
          onCancel={(event) => event.preventDefault()}
        >
          <div className="telecoms-rules-dialog__header">
            <div className="telecoms-rules-dialog__icon"><ShieldCheck size={24} /></div>
            <p className="eyebrow">BEFORE YOU CONTINUE</p>
            <h1 id="telecoms-rules-dialog-title">Telecoms Lab Rules & Safety</h1>
            <p id="telecoms-rules-dialog-description">
              Please review and accept the rules before creating a service request. We’ll remember your choice for this account until the rules change.
            </p>
          </div>
          <div className="telecoms-rules-dialog__body">
            {rulesDialogNotice && <p className="telecoms-rules-dialog__notice" role="status">{rulesDialogNotice}</p>}
            {publishedRulesWarning && <p className="telecoms-rules-dialog__notice" role="alert">{publishedRulesWarning}</p>}
            {rulesStorageWarning && <p className="telecoms-rules-dialog__notice" role="status">{rulesStorageWarning}</p>}
            {usePublished ? (
              <RulesAcceptance
                rules={publishedRules.rules}
                value={acceptedRuleIds}
                onChange={setAcceptedRuleIds}
                acceptanceLabel="I accept this required Telecoms Lab rule."
              />
            ) : (
              <>
                <ul className="telecoms-rules-dialog__list">
                  {TELECOMS_RULES.map((rule) => (
                    <li key={rule}>
                      <CheckCircle2 size={17} aria-hidden="true" />
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
                <label className="telecoms-rules-dialog__accept" htmlFor="tl-rules-dialog-accept">
                  <input
                    id="tl-rules-dialog-accept"
                    type="checkbox"
                    checked={dialogStaticAccepted}
                    onChange={(event) => setDialogStaticAccepted(event.target.checked)}
                    data-rules-dialog-initial-focus
                  />
                  <span>I have read and agree to follow these Telecoms Lab safety and payment rules.</span>
                </label>
              </>
            )}
            {canAcceptCurrentRules && (
              <p className="telecoms-rules-dialog__ready" role="status">
                Rules accepted. Select the button below to continue to the request form.
              </p>
            )}
          </div>
          <footer className="telecoms-rules-dialog__footer">
            <Link className="btn btn-outline" to="/telecoms/requests">Back to requests</Link>
            <button
              className="btn btn-primary"
              type="button"
              onClick={acceptRulesAndContinue}
              disabled={!canAcceptCurrentRules}
            >
              Accept rules & continue
            </button>
          </footer>
        </dialog>
      )}
    </>
  );
}
