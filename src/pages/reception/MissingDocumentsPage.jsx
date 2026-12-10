import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, FileWarning, Search } from 'lucide-react';
import { useMissingDocuments } from '@/hooks/useReception';
import { PageGuide, PageGuideTrigger, usePageGuide } from '@/components/PageGuide';
import { BriefTable, ErrorBanner, Loading, ReceptionHero } from './shared';
import { useSignOutOn401 } from './helpers';

const MISSING_GUIDE_STEPS = [
  {
    target: '.missing-documents-page .inbox-hero',
    title: 'Briefs waiting on the submitter',
    description: 'These are briefs where you asked the submitter for missing documents or details. They come back to your queue once the submitter replies.',
  },
  {
    target: '#missing-search',
    title: 'Find a brief',
    description: 'Search by reference, title or submitter name to jump to a particular follow-up.',
  },
  {
    target: '#missing-list',
    title: 'Check what is still outstanding',
    description: 'The date shows when the missing items are due. Select a brief to see what was requested and what the submitter has sent so far.',
  },
];

/** Briefs where reception has asked the submitter for missing information. */
export function MissingDocumentsPage({ token, onUnauthorized }) {
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const { data, isLoading, error, refetch } = useMissingDocuments(token, deferredSearch);
  useSignOutOn401(error, onUnauthorized);
  const guide = usePageGuide({ storageKey: 'reception-missing-guide-dismissed', steps: MISSING_GUIDE_STEPS });

  return (
    <div className="live-page page-enter missing-documents-page">
      <ReceptionHero
        id="missing-documents-title"
        eyebrow="RECEPTION · MISSING DOCUMENTS"
        title={<>Missing <em>documents</em></>}
        description="Briefs waiting for the submitter to send missing information."
        metaPrimary={data ? `${data.length} awaiting documents` : 'Follow-up queue'}
        metaSecondary="Track open document requests sent to submitters"
        icon={FileWarning}
        statValue={data?.length ?? '—'}
        statLabel="briefs waiting"
        actions={(
          <>
            <PageGuideTrigger guide={guide} tooltip="Open a guided walkthrough of the missing documents list." />
            <Link className="btn btn-outline" to="/reception/home"><ArrowLeft size={15} />Reception home</Link>
          </>
        )}
      />

      <ErrorBanner error={error} fallback="Could not load the missing documents list." onRetry={() => void refetch()} />

      <section id="missing-list" className="live-panel">
        <label id="missing-search" className="live-search">
          <Search size={16} />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by reference, title or submitter…"
            aria-label="Search missing documents"
          />
        </label>
        {isLoading ? (
          <Loading label="Loading missing documents…" variant="table" />
        ) : data?.length ? (
          <BriefTable items={data} showDueDate />
        ) : data ? (
          <p className="live-empty">{search ? 'No briefs match your search.' : 'No briefs are waiting on missing documents.'}</p>
        ) : null}
      </section>
      <PageGuide guide={guide} steps={MISSING_GUIDE_STEPS} label="Missing documents" titleId="missing-guide" />
    </div>
  );
}
