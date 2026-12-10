import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Building2, CircleAlert, CircleCheck, Download, FileText, Folder, PieChart, RotateCw, Wallet } from 'lucide-react';
import { ApiError } from '@/services/api-client';
import { reportsApi } from '@/services/reports';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import './reports-analytics.css';

const STAGES = [
  ['SUBMITTED', 'Submitted'],
  ['AWAITING_INFORMATION', 'Awaiting Information'],
  ['FORWARDED', 'Forwarded'],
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

function downloadBlob(file, filename) {
  const downloadUrl = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0);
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
  const [exporting, setExporting] = useState(null);
  const [exportError, setExportError] = useState(null);

  useEffect(() => {
    if (error instanceof ApiError && error.status === 401) onUnauthorized?.();
  }, [error, onUnauthorized]);

  async function handleExport(report) {
    setExporting(report);
    setExportError(null);
    try {
      const created = await reportsApi.createExport(report, 'CSV', token);
      const file = await reportsApi.downloadExport(created.id, token);
      downloadBlob(file, created.fileName);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        onUnauthorized?.();
        return;
      }
      setExportError(reason instanceof Error ? reason.message : 'Could not export this report.');
    } finally {
      setExporting(null);
    }
  }

  function ExportButton({ report, label }) {
    return (
      <button
        type="button"
        className="reports-export reports-card-export"
        onClick={() => handleExport(report)}
        disabled={exporting === report}
        aria-label={`Export ${label} as CSV`}
      >
        <Download size={14} />
        {exporting === report ? 'Exporting…' : 'Export'}
      </button>
    );
  }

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
          <h1>Reports &amp; Analytics</h1>
          <p>Department and management dashboards. Export any report below as CSV.</p>
        </div>
      </header>

      {exportError && (
        <div className="api-error api-error-banner" role="alert">
          <CircleAlert size={17} />
          {exportError}
        </div>
      )}

      <section className="reports-metrics" aria-label="Submission metrics">
        <article className="reports-metric-card">
          <div className="reports-metric-heading">
            <p>Active submissions</p>
            <span className="reports-metric-icon" aria-hidden="true"><Folder size={15} /></span>
          </div>
          <strong>{active}</strong>
          <small>{stages.total} total · {completed} completed</small>
        </article>
        <article className="reports-metric-card">
          <div className="reports-metric-heading">
            <p>Awaiting action</p>
            <span className="reports-metric-icon" aria-hidden="true"><CircleAlert size={15} /></span>
          </div>
          <strong>{awaitingAction}</strong>
          <small>Submitted or awaiting information</small>
        </article>
        <article className="reports-metric-card">
          <div className="reports-metric-heading">
            <p>Awaiting review</p>
            <span className="reports-metric-icon" aria-hidden="true"><FileText size={15} /></span>
          </div>
          <strong>{awaitingReview}</strong>
          <small>Ready, in review, or resubmitted</small>
        </article>
        <article className="reports-metric-card reports-metric-card--highlight">
          <div className="reports-metric-heading">
            <p>Improvement requested</p>
            <span className="reports-metric-icon" aria-hidden="true"><RotateCw size={15} /></span>
          </div>
          <strong>{refinementRequested}</strong>
          <small>Waiting for updated information</small>
        </article>
      </section>

      <div className="reports-grid">
        <section className="reports-card reports-stages" aria-labelledby="reports-stages-title">
          <div className="reports-card-heading">
            <h2 id="reports-stages-title">Submissions by stage</h2>
            <ExportButton report="SUBMISSIONS_BY_STAGE" label="submissions by stage" />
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
            <h2 id="reports-split-title">Student vs. public split</h2>
            <ExportButton report="STUDENT_VS_PUBLIC" label="student vs. public split" />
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
            <h2 id="reports-completion-title">Completion rate</h2>
            <ExportButton report="COMPLETION_RATE" label="completion rate" />
          </div>
          <strong>{completionRate}%</strong>
          <p>
            {completed} of {completion.submitted} submissions completed
            {closed > 0 ? ` · ${closedRate}% closed` : ''}
          </p>
        </section>

        <section className="reports-card reports-income" aria-labelledby="reports-income-title">
          <div className="reports-card-heading">
            <h2 id="reports-income-title">Income trend</h2>
            <ExportButton report="INCOME_TREND" label="income trend" />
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
            <ExportButton report="DEPARTMENT_WORKLOAD" label="department workload" />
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
