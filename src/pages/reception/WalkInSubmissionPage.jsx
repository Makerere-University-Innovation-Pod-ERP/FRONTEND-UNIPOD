import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ArrowLeft, ArrowRight, Building2, GraduationCap, Lightbulb, Mail, User, UserCheck, UserPlus, Users,
} from 'lucide-react';
import { useFindOrCreateWalkInAccount } from '@/hooks/useReception';
import { NewSubmissionPage } from '@/pages/NewSubmissionPage';
import { PageGuide, PageGuideTrigger, usePageGuide } from '@/components/PageGuide';
import { ErrorBanner, ReceptionHero } from './shared';
import { useSignOutOn401 } from './helpers';
import './reception.css';
import './WalkInSubmissionPage.css';

/**
 * Assisted (walk-in) submission (Assignment 3 - Peter Arnold Mukasa).
 *
 * Step 1: who is the walk-in? Find their account by email, or create a minimal one.
 * Step 2: Wasswa's 5-step submit form (Assignment 4), shown "on behalf of" that person.
 * The walk-in stays the owner (submitterId); the receptionist is recorded as assisting.
 *
 * MOCK ONLY for the account step - see QUESTIONS.md, Questions 6 and 9.
 */

const PERSON_TYPES = [
  { value: 'student', label: 'Student', icon: GraduationCap },
  { value: 'public', label: 'Member of the public', icon: Users },
  { value: 'organisation', label: 'Organisation', icon: Building2 },
];

const walkInSchema = z.object({
  type: z.enum(['student', 'public', 'organisation']),
  fullName: z.string().trim().min(1, "Enter the person's full name."),
  email: z.string().trim().email('Enter a valid email address.'),
});

const WHO_GUIDE_STEPS = [
  {
    target: '.walkin-page .inbox-hero',
    title: 'Walk-in submissions',
    description: 'Use this when someone comes to the desk with a brief. They stay the owner of the submission and you are recorded as assisting.',
  },
  {
    target: '.walkin-types',
    title: 'Who are they?',
    description: 'Pick whether the person is a student, a member of the public or an organisation.',
  },
  {
    target: '.walkin-fields',
    title: 'Find their account',
    description: 'Enter their full name and email. If an account already exists for that email it is reused; otherwise a minimal one is created.',
  },
  {
    target: '.walkin-actions .btn',
    title: 'Continue to the brief',
    description: 'This opens the five-step brief form, filled in on their behalf.',
  },
  {
    target: '.walkin-card--aside',
    title: 'How it works',
    description: 'A quick reminder of the whole flow, and a tip on which email to use.',
  },
];

const FORM_GUIDE_STEPS = [
  {
    target: '.walkin-account-bar',
    title: 'Who you are helping',
    description: 'This confirms the account the brief will be filed under. Made a mistake? Use Change person to go back.',
  },
  {
    target: '.submission-process-rail',
    title: 'Five steps',
    description: 'Work through the stages in order. Your progress is shown here as you go.',
  },
  {
    target: '.submission-create-form',
    title: 'Fill in the brief',
    description: 'Complete each step together with the visitor. When you submit, the brief joins the reception queue.',
  },
];

export function WalkInSubmissionPage({ token, onUnauthorized }) {
  const [person, setPerson] = useState(null);
  const findOrCreate = useFindOrCreateWalkInAccount(token);
  useSignOutOn401(findOrCreate.error, onUnauthorized);

  if (person) {
    return (
      <>
        <div className="live-page walkin-page" style={{ paddingBottom: 0 }}>
          <section className="walkin-account-bar" role="status" aria-label="Walk-in account">
            <span className="walkin-account-bar__icon" aria-hidden="true">
              {person.existing ? <UserCheck size={19} /> : <UserPlus size={19} />}
            </span>
            <p className="walkin-account-bar__copy">
              <b>{person.existing ? 'Existing account found' : 'Minimal account created'}</b> for {person.fullName} ({person.email}).
            </p>
            <WalkInFormGuide />
            <button type="button" className="btn btn-outline" onClick={() => setPerson(null)}>Change person</button>
          </section>
        </div>
        <NewSubmissionPage
          token={token}
          onUnauthorized={onUnauthorized}
          onBehalfOf={{ submitterId: person.submitterId, name: person.fullName, email: person.email }}
          confirmationPath="/reception/walk-in/confirmation"
          cancelPath="/reception/home"
        />
      </>
    );
  }

  return <WhoIsTheWalkIn findOrCreate={findOrCreate} onFound={setPerson} />;
}

/** Guide for step 2. Keeps its own storage key so each step is introduced once. */
function WalkInFormGuide() {
  const guide = usePageGuide({ storageKey: 'reception-walk-in-form-guide-dismissed', steps: FORM_GUIDE_STEPS, ready: true });
  return (
    <>
      <PageGuideTrigger guide={guide} variant="plain" tooltip="Open a guided walkthrough of this step." />
      <PageGuide guide={guide} steps={FORM_GUIDE_STEPS} label="Walk-in brief form" titleId="walk-in-form-guide" />
    </>
  );
}

function WhoIsTheWalkIn({ findOrCreate, onFound }) {
  const guide = usePageGuide({ storageKey: 'reception-walk-in-guide-dismissed', steps: WHO_GUIDE_STEPS, ready: true });
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(walkInSchema),
    defaultValues: { type: 'student', fullName: '', email: '' },
  });

  function onSubmit(values) {
    findOrCreate.mutate(values, { onSuccess: onFound });
  }

  return (
    <div className="live-page page-enter walkin-page">
      <ReceptionHero
        id="walk-in-title"
        eyebrow="RECEPTION · WALK-IN SUBMISSION"
        title={<>Help a walk-in <em>submit a brief</em></>}
        description="First tell us who you are helping. If they don't have an account yet, a minimal one is created for them."
        metaPrimary="Step 1 of 2"
        metaSecondary="Walk-in stays owner · reception assists"
        icon={UserPlus}
        statValue="01 / 02"
        statLabel="assisted intake"
        actions={(
          <>
            <PageGuideTrigger guide={guide} tooltip="Open a guided walkthrough of walk-in intake." />
            <Link className="btn btn-outline" to="/reception/home"><ArrowLeft size={15} />Back to reception home</Link>
          </>
        )}
      />
      <div className="walkin-layout">
        <section className="walkin-card walkin-card--form" aria-labelledby="walk-in-heading">
          <div className="walkin-card__head">
            <p className="eyebrow">STEP 1 OF 2</p>
            <h2 id="walk-in-heading">Who is the walk-in?</h2>
            <p>We only need a name and an email to find or create their account.</p>
          </div>
          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <fieldset className="walkin-types">
              <legend>The person is a</legend>
              {PERSON_TYPES.map((option) => (
                <label key={option.value} className="walkin-type">
                  <input type="radio" value={option.value} {...register('type')} />
                  <span className="walkin-type__icon" aria-hidden="true"><option.icon size={20} /></span>
                  <span className="walkin-type__label">{option.label}</span>
                </label>
              ))}
            </fieldset>

            <div className="walkin-fields">
              <div className="walkin-field">
                <label htmlFor="walk-in-name">Full name</label>
                <div className="walkin-input">
                  <User size={16} aria-hidden="true" />
                  <input id="walk-in-name" autoComplete="off" placeholder="e.g. Joan Akello" aria-invalid={Boolean(errors.fullName)} {...register('fullName')} />
                </div>
                {errors.fullName && <p className="api-error" role="alert">{errors.fullName.message}</p>}
              </div>

              <div className="walkin-field">
                <label htmlFor="walk-in-email">Email address</label>
                <div className="walkin-input">
                  <Mail size={16} aria-hidden="true" />
                  <input id="walk-in-email" type="email" autoComplete="off" placeholder="name@example.com" aria-invalid={Boolean(errors.email)} {...register('email')} />
                </div>
                {errors.email && <p className="api-error" role="alert">{errors.email.message}</p>}
              </div>
            </div>

            <ErrorBanner error={findOrCreate.error} fallback="Could not find or create the account." />
            <div className="walkin-actions">
              <button type="submit" className="btn btn-primary" disabled={findOrCreate.isPending}>
                {findOrCreate.isPending ? 'Checking…' : 'Continue to the brief form'}<ArrowRight size={15} />
              </button>
            </div>
          </form>
        </section>

        <aside className="walkin-card walkin-card--aside" aria-label="How walk-in intake works">
          <h3>How walk-in intake works</h3>
          <ol className="walkin-steps">
            <li><b>Find or create the account</b><span>We look the person up by email. If they have none, a minimal account is made for them.</span></li>
            <li><b>Fill in the brief together</b><span>You complete the five-step form on their behalf. They stay the owner of the submission.</span></li>
            <li><b>Track it like any other brief</b><span>The brief appears in the reception queue, and they can follow it from their own login.</span></li>
          </ol>
          <p className="walkin-tip"><Lightbulb size={16} aria-hidden="true" />Use the email the person checks most often. Updates about their brief are sent there.</p>
        </aside>
      </div>
      <PageGuide guide={guide} steps={WHO_GUIDE_STEPS} label="Walk-in intake" titleId="walk-in-guide" />
    </div>
  );
}
