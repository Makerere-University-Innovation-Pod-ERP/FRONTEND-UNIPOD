import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, Plus } from 'lucide-react';
import { groupRequestsByColumn } from '@/lib/telecoms';
import { formatDate } from '@/lib/presentation';
import { useTelecomsForwardedBriefs, useTelecomsRequests } from '@/hooks/useTelecoms';
import { ErrorBanner, Loading, PageHeading, PaymentStatus, RequestStatus } from './shared';
import { useUnauthorizedRedirect } from './helpers';

export function RequestBoardPage({ token, onUnauthorized }) {
  const [briefPage, setBriefPage] = useState(0);
  const { hash } = useLocation();
  const requestsQuery = useTelecomsRequests(token);
  const forwardedBriefsQuery = useTelecomsForwardedBriefs(token, briefPage);
  useUnauthorizedRedirect(onUnauthorized, requestsQuery.error, forwardedBriefsQuery.error);

  useEffect(() => {
    if (hash === '#forwarded-briefs') {
      const section = document.getElementById('forwarded-briefs');
      if (section && typeof section.scrollIntoView === 'function') {
        section.scrollIntoView({ block: 'start' });
      }
    }
  }, [hash]);

  const columns = groupRequestsByColumn(requestsQuery.data ?? []);
  const requests = columns.flatMap((column) =>
    column.requests.map((request) => ({ request, stage: column.label, stageId: column.id })),
  );
  const sentBack = (requestsQuery.data ?? []).filter((req) => req.status === 'RETURNED').length;

  return (
    <div className="live-page page-enter telecoms-request-board-page">
      <PageHeading
        eyebrow="TELECOMS · WORKFLOW 6.1"
        title="Telecoms Request Board"
        intro="Review briefs routed to Telecoms and track diagnostic, calibration and testing requests from intake to delivery."
      >
        <Link className="btn btn-primary" to="/telecoms/requests/new">
          <Plus size={15} />New request
        </Link>
      </PageHeading>

      <ErrorBanner error={requestsQuery.error} fallback="Could not load telecoms board." />

      <section
        id="forwarded-briefs"
        className="live-panel telecoms-forwarded-briefs"
        aria-labelledby="telecoms-forwarded-briefs-title"
      >
        <div className="telecoms-forwarded-briefs__heading">
          <div>
            <h2 id="telecoms-forwarded-briefs-title">Forwarded briefs</h2>
            <p>Read-only cases Reception has routed to the Telecoms department.</p>
          </div>
        </div>
        <ErrorBanner error={forwardedBriefsQuery.error} fallback="Could not load forwarded briefs." />
        {forwardedBriefsQuery.isLoading ? (
          <Loading label="Loading forwarded briefs…" variant="table" />
        ) : forwardedBriefsQuery.isError && !forwardedBriefsQuery.data ? null : (
          <>
            <div className="live-table-wrap" role="region" aria-label="Forwarded briefs table" tabIndex={0}>
              <table className="live-table" aria-label="Forwarded briefs">
                <thead>
                  <tr>
                    <th scope="col">Reference</th>
                    <th scope="col">Brief</th>
                    <th scope="col">Submitter</th>
                    <th scope="col">Received</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(forwardedBriefsQuery.data?.items ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={5}>No briefs are currently forwarded to Telecoms.</td>
                    </tr>
                  ) : forwardedBriefsQuery.data.items.map((brief) => (
                    <tr key={brief.id}>
                      <td>{brief.code || '—'}</td>
                      <td>{brief.title}</td>
                      <td>{brief.submitterName || brief.submitterId || '—'}</td>
                      <td>{formatDate(brief.receivedAt)}</td>
                      <td>
                        <Link
                          className="btn btn-outline"
                          to={`/submissions/${encodeURIComponent(brief.id)}`}
                          aria-label={`Open case ${brief.code || brief.title}`}
                        >
                          Open case<ArrowUpRight size={14} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {(forwardedBriefsQuery.data?.totalPages ?? 0) > 1 && (
              <div className="telecoms-forwarded-briefs__pagination">
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={briefPage === 0 || forwardedBriefsQuery.isFetching}
                  onClick={() => setBriefPage((page) => page - 1)}
                >
                  Previous
                </button>
                <span>
                  Page {briefPage + 1} of {forwardedBriefsQuery.data.totalPages}
                </span>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={
                    briefPage + 1 >= forwardedBriefsQuery.data.totalPages
                    || forwardedBriefsQuery.isFetching
                  }
                  onClick={() => setBriefPage((page) => page + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {sentBack > 0 && (
        <p className="tx-inline-note">
          {sentBack} request{sentBack === 1 ? ' was' : 's were'} sent back to reception and {sentBack === 1 ? 'is' : 'are'} not shown.
        </p>
      )}

      {requestsQuery.isLoading ? (
        <Loading label="Loading board…" variant="table" />
      ) : (
        <div className="live-panel telecoms-request-board-table-panel">
          <div
            className="live-table-wrap telecoms-request-board-table-wrap"
            role="region"
            aria-label="Request board table"
            tabIndex={0}
          >
            <table className="live-table telecoms-request-board-table" aria-label="Telecoms requests">
              <thead>
                <tr>
                  <th scope="col">Request</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Equipment</th>
                  <th scope="col">Preferred date</th>
                  <th scope="col">Stage</th>
                  <th scope="col">Status</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {requests.length === 0 ? (
                  <tr className="telecoms-request-board-table__empty">
                    <td colSpan={7}>No requests to show.</td>
                  </tr>
                ) : requests.map(({ request: req, stage, stageId }) => {
                  const requestUrl = stageId === 'new'
                    ? `/telecoms/review?request=${encodeURIComponent(req.id)}`
                    : `/telecoms/requests/${encodeURIComponent(req.id)}`;
                  const actionLabel = stageId === 'new' ? 'Review' : 'Open';

                  return (
                    <tr key={req.id}>
                      <td>
                        <Link className="telecoms-request-board-table__title" to={requestUrl}>
                          <b>{req.serviceWanted}</b>
                          <small>{req.code}</small>
                        </Link>
                      </td>
                      <td>
                        <span className="telecoms-request-board-table__customer">
                          <b>{req.customerName}</b>
                          <small>{req.customerType}</small>
                        </span>
                      </td>
                      <td>{req.equipmentInvolved || '—'}</td>
                      <td>
                        <span className="telecoms-request-board-table__date">
                          <CalendarDays size={13} aria-hidden="true" />
                          {formatDate(req.preferredDate)}
                        </span>
                      </td>
                      <td>{stage}</td>
                      <td>
                        <span className="telecoms-request-board-table__status">
                          <RequestStatus status={req.status} />
                          {req.status === 'QUOTED' && <PaymentStatus status={req.payment.status} />}
                        </span>
                      </td>
                      <td>
                        <Link
                          className="btn btn-outline telecoms-request-board-table__action"
                          to={requestUrl}
                          aria-label={`${actionLabel} ${req.code}`}
                        >
                          {actionLabel}<ArrowUpRight size={14} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
