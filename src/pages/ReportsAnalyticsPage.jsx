import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Building2, CircleAlert, CircleCheck, Download, PieChart, Wallet } from 'lucide-react';
import { ApiError } from '@/services/api-client';
import { reportsApi } from '@/services/reports';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import './reports-analytics.css';

const STAGES = [
  ['SUBMITTED', 'Submitted'],
  ['AWAITING_INFORMATION', 'Awaiting Information'],
  ['FORWARDED', 'Forwarded'],
  ['IN_FACT_FINDING', 'Fact-finding'],
  ['READY_FOR_REVIEW', 'Ready For Review'],
  ['IN_REVIEW', 'In Review'],
  ['IMPROVEMENT_REQUESTED', 'Improvement Requested'],
  ['RESUBMITTED', 'Resubmitted'],
  ['CONFIRMED_AS_PROJECT', 'Confirmed As Project'],
  ['AWAITING_PAYMENT', 'Awaiting Payment'],
  ['IN_PROGRESS', 'In Progress'],
  ['COMPLETED', 'Completed'],
  ['CLOSED', 'Closed'],
];

const awaitingActionStages = ['SUBMITTED', 'AWAITING_INFORMATION'];
const awaitingReviewStages = ['READY_FOR_REVIEW', 'IN_REVIEW', 'RESUBMITTED'];

const ugxFormatter = new Intl.NumberFormat('en-UG', { maximumFractionDigits: 0 });

function formatUgx(value) {
  return `UGX ${ugxFormatter.format(value)}`;
}

function csvCell(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function exportReport(reports, metrics) {
  const rows = [
    ['Report', 'Reports & Analytics'],
    ['Generated', new Date().toLocaleDateString()],
    ['Total submissions', reports.stages.total],
    ['Active submissions', metrics.active],
    ['Awaiting action', metrics.awaitingAction],
    ['Awaiting review', metrics.awaitingReview],
    ['Improvement requested', metrics.refinementRequested],
    ['Student projects', reports.split.student],
    ['General innovations', reports.split.general],
    ['Service requests', reports.split.serviceRequests],
    ['Completion rate', `${metrics.completionRate}%`],
    ['Closed rate', `${metrics.closedRate}%`],
    ['Confirmed income (UGX)', reports.income.totalUgx],
    [],
    ['Pipeline stage', 'Submissions'],
    ...metrics.stageRows,
    [],
    ['Department', 'Open cases', 'Open invoices'],
    ...reports.workload.departments.map((department) => [
      department.departmentName,
      department.openCases,
      department.openInvoices,
    ]),
  ];
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `reports-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function stageLabel(key) {
  return key.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function countStages(byStage, stages) {
  return stages.reduce((total, stage) => total + (byStage[stage] ?? 0), 0);
}

function openLabel(count, noun) {
  return `${count} open ${noun}${count === 1 ? '' : 's'}`;
}

export function ReportsAnalyticsPage({ token, onUnauthorized }) {
  const { data: reports, isLoading, error } = useQuery({
    queryKey: ['reports', 'overview'],
    queryFn: ({ signal }) => reportsApi.getOverview(token, signal),
  });

  useEffect(() => {
    if (error instanceof ApiError && error.status === 401) onUnauthorized?.();
  }, [error, onUnauthorized]);

  if (isLoading) {
    return <LoadingSkeleton label="Loading reports…" variant="reports" />;
  }

  if (error) {
    return (
      <div className="reports-state reports-state-error" role="alert">
        <CircleAlert size={18} />
        {error instanceof Error ? error.message : 'Could not load reports.'}
      </div>
    );
  }

  const { stages, split, completion, income, workload } = reports;
  const stageRows = [
    ...STAGES.map(([key, label]) => [label, stages.byStage[key] ?? 0]),
    ...Object.entries(stages.byStage)
      .filter(([key]) => !STAGES.some(([stage]) => stage === key))
      .map(([key, count]) => [stageLabel(key), count]),
  ].filter(([, count]) => count > 0);
  const completed = completion.completed;
  const closed = completion.closed;
  const completionRate = Math.round(completion.completionRate * 100);
  const closedRate = Math.round(completion.closedRate * 100);
  const active = Math.max(0, completion.submitted - closed);
  const awaitingAction = countStages(stages.byStage, awaitingActionStages);
  const awaitingReview = countStages(stages.byStage, awaitingReviewStages);
  const refinementRequested = stages.byStage.IMPROVEMENT_REQUESTED ?? 0;
  const splitTotal = split.total || split.student + split.general + split.serviceRequests;
  const other = Math.max(0, splitTotal - split.student - split.general - split.serviceRequests);
  const studentRate = splitTotal ? (split.student / splitTotal) * 100 : 0;
  const generalRate = splitTotal ? (split.general / splitTotal) * 100 : 0;
  const serviceRate = splitTotal ? (split.serviceRequests / splitTotal) * 100 : 0;
  const otherRate = splitTotal ? (other / splitTotal) * 100 : 0;
  const maxStageCount = Math.max(1, ...stageRows.map(([, count]) => count));
  const maxIncome = Math.max(1, ...income.series.map((week) => week.incomeUgx));
  const splitLabel = [
    `${split.student} student projects`,
    `${split.general} general innovations`,
    split.serviceRequests
      ? `${split.serviceRequests} service ${split.serviceRequests === 1 ? 'request' : 'requests'}`
      : null,
    other ? `${other} unclassified` : null,
  ].filter(Boolean).join(', ');

  return (
    <div className="reports-page page-enter">
      <header className="reports-heading">
        <div>
          <p className="reports-eyebrow">Management</p>
          <h1>Reports &amp; Analytics</h1>
          <p>Department and management dashboards with exportable summaries.</p>
        </div>
        <button
          type="button"
          className="reports-export"
          onClick={() => exportReport(reports, {
            active,
            awaitingAction,
            awaitingReview,
            refinementRequested,
            completionRate,
            closedRate,
            stageRows,
          })}
        >
          <Download size={15} />
          Export summary
        </button>
      </header>

      <section className="reports-metrics" aria-label="Submission metrics">
        <article className="reports-metric-card">
          <p>Active submissions</p>
          <strong>{active}</strong>
          <small>{stages.total} total · {completed} completed</small>
        </article>
        <article className="reports-metric-card">
          <p>Awaiting action</p>
          <strong>{awaitingAction}</strong>
          <small>Submitted or awaiting information</small>
        </article>
        <article className="reports-metric-card">
          <p>Awaiting review</p>
          <strong>{awaitingReview}</strong>
          <small>Ready, in review, or resubmitted</small>
        </article>
        <article className="reports-metric-card">
          <p>Improvement requested</p>
          <strong>{refinementRequested}</strong>
          <small>Waiting for updated information</small>
        </article>
      </section>

      <div className="reports-grid">
        <section className="reports-card reports-stages" aria-labelledby="reports-stages-title">
          <div className="reports-card-heading">
            <span className="reports-card-icon" aria-hidden="true"><BarChart3 size={18} /></span>
            <h2 id="reports-stages-title">Submissions by stage</h2>
          </div>
          {stageRows.length ? (
            <div className="reports-stage-list">
              {stageRows.map(([label, count]) => (
                <div className="reports-stage-row" key={label}>
                  <div className="reports-stage-label">
                    <span>{label}</span>
                    <strong>{count}</strong>
                  </div>
                  <div
                    className="reports-track"
                    role="progressbar"
                    aria-label={`${label} submissions`}
                    aria-valuemin={0}
                    aria-valuemax={maxStageCount}
                    aria-valuenow={count}
                  >
                    <span style={{ width: `${(count / maxStageCount) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="reports-empty">No submissions have been recorded yet.</p>
          )}
        </section>

        <section className="reports-card reports-split" aria-labelledby="reports-split-title">
          <div className="reports-card-heading">
            <span className="reports-card-icon" aria-hidden="true"><PieChart size={18} /></span>
            <h2 id="reports-split-title">Student vs. public split</h2>
          </div>
          <div className="reports-split-content">
            <div
              className="reports-donut"
              role="img"
              aria-label={splitLabel}
              style={{
                '--student-rate': `${studentRate}%`,
                '--general-end': `${studentRate + generalRate}%`,
                '--service-end': `${studentRate + generalRate + serviceRate}%`,
                '--unclassified-end': `${studentRate + generalRate + serviceRate + otherRate}%`,
              }}
            >
              <span>{Math.round(studentRate)}%</span>
            </div>
            <ul className="reports-legend">
              <li><span className="reports-legend-dot reports-legend-student" />Student projects <b>{split.student}</b></li>
              <li><span className="reports-legend-dot reports-legend-general" />General innovations <b>{split.general}</b></li>
              {split.serviceRequests > 0 && (
                <li><span className="reports-legend-dot reports-legend-service" />Service requests <b>{split.serviceRequests}</b></li>
              )}
              {other > 0 && (
                <li><span className="reports-legend-dot reports-legend-other" />Other <b>{other}</b></li>
              )}
            </ul>
          </div>
        </section>

        <section className="reports-card reports-completion" aria-labelledby="reports-completion-title">
          <div className="reports-card-heading">
            <span className="reports-card-icon" aria-hidden="true"><CircleCheck size={18} /></span>
            <h2 id="reports-completion-title">Completion rate</h2>
          </div>
          <strong>{completionRate}%</strong>
          <p>
            {completed} of {completion.submitted} submissions completed
            {closed > 0 ? ` · ${closedRate}% closed` : ''}
          </p>
        </section>

        <section className="reports-card reports-income" aria-labelledby="reports-income-title">
          <div className="reports-card-heading">
            <span className="reports-card-icon" aria-hidden="true"><Wallet size={18} /></span>
            <h2 id="reports-income-title">Income trend</h2>
          </div>
          {income.totalUgx > 0 ? (
            <>
              <div className="reports-income-summary">
                <strong>{formatUgx(income.totalUgx)}</strong>
                <small>Last {income.weeks} weeks</small>
              </div>
              <div
                className="reports-income-chart"
                role="img"
                aria-label={`Confirmed income for the last ${income.weeks} weeks: ${formatUgx(income.totalUgx)}`}
              >
                {income.series.map((week) => (
                  <div
                    className="reports-income-bar"
                    key={week.weekStart}
                    title={`Week of ${week.weekStart}: ${formatUgx(week.incomeUgx)}`}
                  >
                    <span style={{ height: `${(week.incomeUgx / maxIncome) * 100}%` }} />
                  </div>
                ))}
              </div>
              <p>Verified payments across the last {income.weeks} weeks.</p>
            </>
          ) : (
            <div className="reports-income-empty">
              <span className="reports-income-icon" aria-hidden="true"><Wallet size={18} /></span>
              <span>No confirmed payments in the last {income.weeks} weeks.</span>
            </div>
          )}
        </section>

        <section className="reports-card reports-workload" aria-labelledby="reports-workload-title">
          <div className="reports-card-heading">
            <span className="reports-card-icon" aria-hidden="true"><Building2 size={18} /></span>
            <h2 id="reports-workload-title">Department workload</h2>
          </div>
          {workload.departments.length ? (
            <div className="reports-workload-list">
              {workload.departments.map((department) => (
                <article className="reports-workload-row" key={department.departmentId}>
                  <strong>{department.departmentName}</strong>
                  <span>{openLabel(department.openCases, 'case')}</span>
                  <span>{openLabel(department.openInvoices, 'invoice')}</span>
                </article>
              ))}
            </div>
          ) : (
            <p className="reports-empty">No active departments have open work.</p>
          )}
        </section>
      </div>
    </div>
  );
}
