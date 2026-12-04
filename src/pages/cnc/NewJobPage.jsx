import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BadgeCheck, CalendarDays, ChevronDown, ClipboardList, Clock3, LoaderCircle, Send, Sparkles } from 'lucide-react';
import { useCreateCncJob } from '@/hooks/useCnc';
import { useRules } from '@/hooks/useRules';
import { allMustAcceptAccepted, computeAcceptedRulesVersion, RulesAcceptance } from '@/components/RulesAcceptance';
import { CurvedSelect } from '@/components/CurvedSelect';
import { Calendar as DateCalendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PageHeading } from './shared';

const todayIso = () => new Date().toISOString().slice(0, 10);

function dateToIso(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const EMPTY_JOB = {
  title: '',
  customerName: '',
  customerType: 'Student',
  contact: '',
  material: '',
  size: '',
  quantity: '1',
  dateNeeded: '',
  designLink: '',
  notes: '',
};

const MATERIALS = ['Plywood', 'MDF', 'Hardwood', 'Softwood', 'Acrylic', 'Aluminium sheet', 'PLA (3D print)', 'Other'];

export function NewJobPage({ token }) {
  const navigate = useNavigate();
  const createJob = useCreateCncJob(token);
  // GENERAL rules from the shared Rules Manager (Assignment 12) — no
  // CNC-sector-scoped rules are wired to this screen yet, so only the
  // UniPod-wide ones contribute to the accepted version label.
  const rulesQuery = useRules(token);
  const generalRules = (rulesQuery.data ?? []).filter((rule) => rule.scope === 'GENERAL' && rule.published);
  const requiredRules = generalRules.filter((rule) => rule.mustAccept);
  const [acceptedRuleIds, setAcceptedRuleIds] = useState([]);
  const [form, setForm] = useState(EMPTY_JOB);
  const [formError, setFormError] = useState('');
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const earliestDate = new Date(`${todayIso()}T00:00:00`);
  const selectedDate = form.dateNeeded ? new Date(`${form.dateNeeded}T00:00:00`) : undefined;

  function set(field) {
    return (event) => {
      const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
      setForm((prev) => ({ ...prev, [field]: value }));
    };
  }

  async function onSubmit(event) {
    event.preventDefault();
    setFormError('');
    const quantity = Number(form.quantity);
    if (!form.title.trim() || !form.customerName.trim() || !form.material || !form.size.trim()) {
      setFormError('What is to be made, customer, material and size are required.');
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      setFormError('Quantity must be at least 1.');
      return;
    }
    if (form.designLink.trim() && !/^https?:\/\//i.test(form.designLink.trim())) {
      setFormError('The design link must start with http:// or https://.');
      return;
    }
    if (rulesQuery.isLoading) {
      setFormError('Wait for the CNC rules to load before sending the job.');
      return;
    }
    if (rulesQuery.isError) {
      setFormError('Could not load the CNC rules. Try again before sending the job.');
      return;
    }
    if (!allMustAcceptAccepted(requiredRules, acceptedRuleIds)) {
      setFormError('The CNC & Carpentry rules must be accepted before sending the job.');
      return;
    }
    try {
      const acceptedRulesVersion = await computeAcceptedRulesVersion(requiredRules);
      const job = await createJob.mutateAsync({
        title: form.title.trim(),
        quantity,
        dateNeeded: form.dateNeeded || undefined,
        acceptedRulesVersion,
        specs: {
          whatIsMade: form.title.trim(),
          customerName: form.customerName.trim(),
          customerType: form.customerType,
          contact: form.contact.trim(),
          material: form.material,
          size: form.size.trim(),
          designLink: form.designLink.trim(),
          notes: form.notes.trim(),
        },
      });
      navigate(`/cnc/jobs/${encodeURIComponent(job.id)}`);
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : 'Could not send the job.');
    }
  }

  return (
    <div className="live-page page-enter cnc-new-job">
      <PageHeading title="Let’s make it happen." intro="Share the idea. Our workshop team will check the design and send you a quote before any work begins." />

      <div className="cnc-new-job__layout">
        <section className="live-panel cnc-new-job__form-panel" aria-labelledby="cnc-new-job-form-title">
          <div className="cnc-new-job__form-heading">
            <span className="cnc-new-job__step-mark">01</span>
            <div>
              <p className="eyebrow">YOUR WORKSHOP BRIEF</p>
              <h2 id="cnc-new-job-form-title">What are we making?</h2>
              <p>A few useful details help us get your quote right the first time.</p>
            </div>
          </div>

          <form className="tx-form cnc-new-job__form" onSubmit={onSubmit}>
            <div className="form-grid">
              <label className="form-field">What is to be made*
                <input value={form.title} onChange={set('title')} placeholder="e.g. Laser-cut display stand" />
              </label>
              <label className="form-field">Quantity*
                <input type="number" min="1" value={form.quantity} onChange={set('quantity')} />
              </label>
              <label className="form-field">Customer name*
                <input value={form.customerName} onChange={set('customerName')} />
              </label>
              <div className="form-field">
                <label htmlFor="cnc-customer-type">Customer type</label>
                <CurvedSelect
                  id="cnc-customer-type"
                  ariaLabel="Choose customer type"
                  value={form.customerType}
                  onChange={set('customerType')}
                  options={['Student', 'Member of the public', 'Business']}
                  placeholder="Choose a customer type"
                  className="cnc-new-job__select"
                />
              </div>
              <label className="form-field">Phone or email
                <input value={form.contact} onChange={set('contact')} placeholder="How can we reach you?" />
              </label>
              <div className="form-field">
                <label id="cnc-job-date-label">Date needed</label>
                <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-labelledby="cnc-job-date-label"
                      aria-haspopup="dialog"
                      aria-expanded={datePickerOpen}
                      className="cnc-new-job__date-trigger"
                    >
                      <CalendarDays size={16} aria-hidden="true" />
                      <span>{selectedDate?.toLocaleDateString('en-GB') ?? 'Choose a date'}</span>
                      <ChevronDown size={16} aria-hidden="true" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    aria-label="Choose date needed"
                    className="cnc-new-job__calendar-popover"
                    sideOffset={6}
                  >
                    <DateCalendar
                      mode="single"
                      selected={selectedDate}
                      defaultMonth={selectedDate ?? earliestDate}
                      disabled={{ before: earliestDate }}
                      onSelect={(date) => {
                        if (date) setForm((prev) => ({ ...prev, dateNeeded: dateToIso(date) }));
                        setDatePickerOpen(false);
                      }}
                    />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="form-field">
                <label htmlFor="cnc-job-material">Material*</label>
                <CurvedSelect
                  id="cnc-job-material"
                  ariaLabel="Choose a material"
                  value={form.material}
                  onChange={set('material')}
                  options={MATERIALS}
                  placeholder="Choose a material"
                  className="cnc-new-job__select"
                />
              </div>
              <label className="form-field">Size*
                <input value={form.size} onChange={set('size')} placeholder="e.g. 600 × 400 × 18 mm" />
              </label>
            </div>
            <label className="form-field">Design or drawing link
              <span className="cnc-new-job__field-hint">DXF, DWG, STL, SVG, PDF or image link</span>
              <input type="url" value={form.designLink} onChange={set('designLink')} placeholder="https://drive.google.com/…" />
            </label>
            <label className="form-field">Notes
              <textarea rows={4} value={form.notes} onChange={set('notes')} placeholder="Finishing, colours, or anything else we should know?" />
            </label>
            <fieldset className="form-field cnc-new-job__rules">
              <legend>Workshop rules</legend>
              <p className="cnc-new-job__rules-copy">Please review the current UniPod rules before sending your brief.</p>
              {rulesQuery.isLoading && <p className="field-note">Loading CNC rules…</p>}
              {rulesQuery.isError && (
                <p className="tx-field-error" role="alert">Could not load the CNC rules. Try again before sending the job.</p>
              )}
              {rulesQuery.isSuccess && (
                <RulesAcceptance rules={generalRules} value={acceptedRuleIds} onChange={setAcceptedRuleIds} />
              )}
            </fieldset>
            {formError && <p className="tx-field-error" role="alert">{formError}</p>}
            <div className="tx-actions">
              <button type="submit" className="btn btn-primary" disabled={createJob.isPending || rulesQuery.isLoading || rulesQuery.isError}>
                {createJob.isPending ? <LoaderCircle className="spin" size={15} /> : <Send size={15} />}Send job brief <ArrowRight size={15} />
              </button>
            </div>
          </form>
        </section>

        <aside className="cnc-new-job__aside" aria-label="What happens next">
          <section className="cnc-new-job__aside-card">
            <div className="cnc-new-job__sparkle"><Sparkles size={18} aria-hidden="true" /></div>
            <p className="eyebrow">BRIEF IT. BUILD IT.</p>
            <h2>Big ideas belong in the workshop.</h2>
            <p>Give us the details you have. Our team will help shape the next steps with you.</p>
            <div className="cnc-new-job__promise">
              <BadgeCheck size={17} aria-hidden="true" />
              <span>No charge until you approve the quote.</span>
            </div>
          </section>

          <section className="cnc-new-job__steps">
            <h3><ClipboardList size={16} aria-hidden="true" /> What happens next</h3>
            <ol>
              <li><span>1</span><div><b>Send your brief</b><small>Tell us what you need and how many.</small></div></li>
              <li><span>2</span><div><b>We review the design</b><small>Our team checks the details and materials.</small></div></li>
              <li><span>3</span><div><b>Approve your quote</b><small>Production starts after you approve.</small></div></li>
            </ol>
            <p className="cnc-new-job__turnaround"><Clock3 size={15} aria-hidden="true" /> We’ll be in touch after review.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
