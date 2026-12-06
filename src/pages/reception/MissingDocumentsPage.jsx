import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, FileWarning, Search } from 'lucide-react';
import { useMissingDocuments } from '@/hooks/useReception';
import { BriefTable, ErrorBanner, Loading, ReceptionHero } from './shared';
import { useSignOutOn401 } from './helpers';

/** Briefs where reception has asked the submitter for missing information. */
export function MissingDocumentsPage({ token, onUnauthorized }) {
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const { data, isLoading, error, refetch } = useMissingDocuments(token, deferredSearch);
  useSignOutOn401(error, onUnauthorized);

  return (
    <div className="live-page page-enter">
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
          <Link className="btn btn-outline" to="/reception/home"><ArrowLeft size={15} />Reception home</Link>
        )}
      />

      <ErrorBanner error={error} fallback="Could not load the missing documents list." onRetry={() => void refetch()} />

      <section className="live-panel">
        <label className="live-search">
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
    </div>
  );
}
