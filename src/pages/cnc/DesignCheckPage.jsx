import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CircleHelp, ExternalLink, LoaderCircle, Send } from 'lucide-react';
import { CurvedSelect } from '@/components/CurvedSelect';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useCncJobs, useCncPriceList, useQuoteCncJob } from '@/hooks/useCnc';
import { useTrainingDepartments } from '@/hooks/useTraining';
import { ErrorBanner, Loading, PageHeading, formatDate, formatUgx } from './shared';

const CHECKS = [
  { id: 'fileReadable', label: 'Design file opens and is readable' },
  { id: 'fitsMachineBed', label: 'Fits the machine bed' },
  { id: 'materialAvailable', label: 'Material is available' },
  { id: 'safeToCut', label: 'Safe to cut' },
];
const NO_CHECKS = Object.fromEntries(CHECKS.map((check) => [check.id, false]));

export function DesignCheckPage({ token }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const jobsQuery = useCncJobs(token);
  const departmentsQuery = useTrainingDepartments(token);
  const cncDepartment = (departmentsQuery.data ?? []).find((d) => /cnc|carpentry/i.test(d.name));
  const pricesQuery = useCncPriceList(token, cncDepartment?.id);
  const quoteJob = useQuoteCncJob(token);

  const [checks, setChecks] = useState(NO_CHECKS);
  const [priceItemId, setPriceItemId] = useState('');
  const [units, setUnits] = useState('1');
  const [extra, setExtra] = useState('0');
  const [customerEmail, setCustomerEmail] = useState('');
  const [expectedCompletion, setExpectedCompletion] = useState('');
  const [formError, setFormError] = useState('');

  const waiting = (jobsQuery.data ?? []).filter((job) => job.stage === 'NEW');
  const selectedId = searchParams.get('job') ?? waiting[0]?.id ?? '';
  const job = (jobsQuery.data ?? []).find((item) => item.id === selectedId);
  const prices = pricesQuery.data ?? [];
  const priceItem = prices.find((item) => item.id === priceItemId);
  const amount = (priceItem ? priceItem.priceUgx * (Number(units) || 0) : 0) + (Number(extra) || 0);
  const allChecked = CHECKS.every((check) => checks[check.id]);
  const priceListDisabled = departmentsQuery.isPending || departmentsQuery.isError || !cncDepartment
    || pricesQuery.isPending || pricesQuery.isError || !prices.length;
  const priceListPlaceholder = departmentsQuery.isPending
    ? 'Loading departments…'
    : departmentsQuery.isError
      ? 'Could not load departments'
      : !cncDepartment
        ? 'No CNC department configured'
        : pricesQuery.isPending
          ? 'Loading prices…'
          : pricesQuery.isError
            ? 'Could not load prices'
            : prices.length
              ? 'Choose a price'
              : 'No CNC prices published';
  const priceListGuide = departmentsQuery.isPending
    ? 'Departments are still loading. Wait a moment; the price list will unlock when loading finishes.'
    : departmentsQuery.isError
      ? 'Refresh this page. If departments still do not load, ask an administrator to check the service.'
      : !cncDepartment
        ? 'Ask an administrator to configure a CNC or Carpentry department and publish active CNC prices for it.'
        : pricesQuery.isPending
            ? 'CNC prices are still loading. Wait a moment; the price list will unlock when loading finishes.'
            : pricesQuery.isError
              ? 'Refresh this page. If prices still do not load, ask an administrator to check the CNC price list.'
              : 'Ask an administrator to add and activate CNC price items for this department.';

  function chooseJob(id) {
    setSearchParams(id ? { job: id } : {});
    setChecks(NO_CHECKS);
    setFormError('');
  }

  async function sendQuote(event) {
    event.preventDefault();
    setFormError('');
    if (!allChecked) {
      setFormError('Every design check must pass before a quote can be sent.');
      return;
    }
    if (!(amount > 0)) {
      setFormError('Choose a price from the price list or enter an amount.');
      return;
    }
    try {
      await quoteJob.mutateAsync({
        id: job.id,
        quote: {
          amount,
          description: `${job.code} · ${job.title}${priceItem ? ` (${priceItem.service} × ${units})` : ''}`,
          ...(customerEmail.trim() ? { customerEmail: customerEmail.trim() } : {}),
          ...(job.specs.customerName ? { customerName: job.specs.customerName } : {}),
          ...(expectedCompletion ? { expectedCompletion } : {}),
          designCheck: checks,
        },
      });
      navigate(`/cnc/jobs/${encodeURIComponent(job.id)}`);
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : 'Could not send the quote.');
    }
  }

  return (
    <div className="live-page page-enter cnc-design-review">
      <PageHeading title="Design Check & Quote" intro="Confirm the job can be made, then price it from the CNC price list. Work starts only after payment." />
      <ErrorBanner error={jobsQuery.error || departmentsQuery.error || pricesQuery.error} fallback="Could not load jobs for checking." />

      {jobsQuery.isPending ? <Loading label="Loading jobs…" variant="split" /> : (
        <div className="detail-grid">
          <section className="live-panel tx-table-panel">
            <h3 className="tx-panel-title">Waiting for a design check ({waiting.length})</h3>
            <div className="live-table-wrap">
              <table className="live-table">
                <thead><tr><th>JOB</th><th>CUSTOMER</th><th>NEEDED</th></tr></thead>
                <tbody>
                  {waiting.map((item) => (
                    <tr key={item.id} data-testid={`check-row-${item.id}`} className={item.id === selectedId ? 'selected' : ''} onClick={() => chooseJob(item.id)}>
                      <td><b className="tx-strong">{item.title}</b> <small className="tx-mono">{item.code}</small></td>
                      <td>{item.specs.customerName ?? '—'}</td>
                      <td>{formatDate(item.dateNeeded)}</td>
                    </tr>
                  ))}
                  {waiting.length === 0 && <tr><td colSpan={3} className="live-empty">No jobs are waiting for a design check.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          <section className="live-panel">
            {!job ? <p className="live-empty">Choose a job to check.</p> : (
              <form className="tx-form" onSubmit={sendQuote} aria-label={`Design check for ${job.title}`}>
                <h3 className="tx-panel-title">{job.title} <small className="tx-mono">{job.code}</small></h3>
                <div className="ops-modal-facts">
                  <div className="ops-modal-fact"><span><strong>Customer:</strong> {job.specs.customerName ?? '—'} ({job.specs.customerType ?? '—'}) {job.specs.contact ?? ''}</span></div>
                  <div className="ops-modal-fact"><span><strong>Material & size:</strong> {job.specs.material ?? '—'} · {job.specs.size ?? '—'} · quantity {job.quantity}</span></div>
                  <div className="ops-modal-fact"><span><strong>Design:</strong> {job.specs.designLink
                    ? <a href={job.specs.designLink} target="_blank" rel="noreferrer">Open design <ExternalLink size={12} /></a>
                    : 'No design link supplied'}</span></div>
                  {job.specs.notes && <div className="ops-modal-fact"><span><strong>Notes:</strong> {job.specs.notes}</span></div>}
                </div>

                <fieldset className="tx-rules">
                  <legend>Design check</legend>
                  {CHECKS.map((check) => (
                    <label key={check.id} className="tx-check">
                      <input type="checkbox" checked={checks[check.id]} onChange={(event) => setChecks((prev) => ({ ...prev, [check.id]: event.target.checked }))} />
                      {check.label}
                    </label>
                  ))}
                </fieldset>

                <div className="form-grid">
                  <div className="form-field cnc-design-review__price-field">
                    <TooltipProvider delayDuration={0}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <div
                            className={priceListDisabled ? 'cnc-design-review__price-guide-trigger' : undefined}
                            tabIndex={priceListDisabled ? 0 : undefined}
                            role={priceListDisabled ? 'group' : undefined}
                            aria-label={priceListDisabled ? 'Price list item setup guide' : undefined}
                          >
                            <div className="cnc-design-review__price-label">
                              <span>Price list item</span>
                              {priceListDisabled && (
                                <span className="cnc-design-review__price-help" aria-hidden="true">
                                  <CircleHelp size={15} />
                                </span>
                              )}
                            </div>
                            <CurvedSelect
                              id="cnc-price-list-item"
                              ariaLabel="Choose CNC price"
                              value={priceItemId}
                              onChange={(event) => setPriceItemId(event.target.value)}
                              options={prices.map((item) => ({
                                value: item.id,
                                label: `${item.service} · ${formatUgx(item.priceUgx)} ${item.unit.replace('PER_', 'per ').toLowerCase()}`,
                              }))}
                              placeholder={priceListPlaceholder}
                              disabled={priceListDisabled}
                              className="cnc-design-review__price-select"
                            />
                          </div>
                        </TooltipTrigger>
                        {priceListDisabled && (
                          <TooltipContent
                            className="cnc-design-review__price-tooltip"
                            side="top"
                            align="start"
                          >
                            <div>
                              <strong>Why is this unavailable?</strong>
                              <span>{priceListGuide}</span>
                            </div>
                          </TooltipContent>
                        )}
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                  <label className="form-field">Units
                    <input type="number" min="1" value={units} onChange={(event) => setUnits(event.target.value)} />
                  </label>
                  <label className="form-field">Extra charge (UGX)
                    <input type="number" min="0" value={extra} onChange={(event) => setExtra(event.target.value)} />
                  </label>
                  <label className="form-field">Expected completion
                    <input type="date" value={expectedCompletion} onChange={(event) => setExpectedCompletion(event.target.value)} />
                  </label>
                  <label className="form-field">Customer email for the invoice
                    <input type="email" value={customerEmail} onChange={(event) => setCustomerEmail(event.target.value)} placeholder="Leave empty to invoice the person who sent the job" />
                  </label>
                </div>

                <p className="tx-strong">Total quote: {formatUgx(amount)}</p>
                {formError && <p className="tx-field-error" role="alert">{formError}</p>}
                <div className="tx-actions">
                  <Link className="btn btn-outline" to={`/cnc/jobs/${encodeURIComponent(job.id)}`}>Open job</Link>
                  <button type="submit" className="btn btn-primary" disabled={quoteJob.isPending}>
                    {quoteJob.isPending ? <LoaderCircle className="spin" size={15} /> : <Send size={15} />}Send quote
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
