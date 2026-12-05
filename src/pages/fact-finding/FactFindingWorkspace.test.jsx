import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FactFindingWorkspace } from './FactFindingWorkspace';
import { FactFindingOverview } from './FactFindingOverview';
import { FactFindingCaseFile } from './FactFindingCaseFile';
import { DepartmentQueue } from './DepartmentQueue';
import { submissions } from '@/mocks/fixtures/submissions';

// Each mutating test below picks its own distinct case: the underlying
// fixture is shared, mutable module state, and submitting a fact-finding
// action for one case must not affect another test's selection.
const inFactFindingCases = submissions.filter((item) => item.stage === 'IN_FACT_FINDING');
const forwardedCases = submissions.filter((item) => item.stage === 'FORWARDED');
const queueItems = [...inFactFindingCases, ...forwardedCases];

function renderWorkspace() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <FactFindingWorkspace token="test-token" onUnauthorized={vi.fn()} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function selectCase(user, item) {
  await user.click(await screen.findByRole('button', { name: new RegExp(item.title) }));
  await screen.findByRole('heading', { name: item.title });
}

describe('FactFindingWorkspace', () => {
  beforeEach(() => {
    window.localStorage.setItem('fact-finding-workspace-guide-dismissed', 'true');
  });

  it('opens the guide on a first visit and remembers dismissal', async () => {
    window.localStorage.removeItem('fact-finding-workspace-guide-dismissed');
    renderWorkspace();
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Pick a case')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Close fact-finding guide' }));
    expect(window.localStorage.getItem('fact-finding-workspace-guide-dismissed')).toBe('true');
  });

  it('renders the case summary and documents for the selected case', async () => {
    const user = userEvent.setup();
    const target = queueItems[0];
    renderWorkspace();
    expect(screen.getByRole('region', { name: /assess a case/i })).toHaveClass('inbox-hero', 'fact-finding-hero');
    await selectCase(user, target);

    expect(screen.getByText(target.purpose)).toBeInTheDocument();
    expect(screen.getByText('Project brief')).toBeInTheDocument();
  });

  it('starts fact-finding before showing the assessment actions', async () => {
    const user = userEvent.setup();
    const target = forwardedCases[0];
    renderWorkspace();
    await selectCase(user, target);

    expect(screen.getByRole('button', { name: /start fact-finding/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /send to review/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /request improvement/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /start fact-finding/i }));

    expect(await screen.findByText(/fact-finding started/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /send to review/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /request improvement/i })).toBeInTheDocument();
  });

  it('sends a case to review', async () => {
    const user = userEvent.setup();
    const target = inFactFindingCases[1];
    renderWorkspace();
    await selectCase(user, target);

    for (const question of [/is the title clear/i, /is the purpose clear/i, /is there enough evidence/i, /is it relevant to the hub/i]) {
      await user.click(screen.getByRole('checkbox', { name: question }));
    }
    await user.click(screen.getByRole('button', { name: /send to review/i }));

    expect(await screen.findByText(/recorded/i)).toBeInTheDocument();
  });

  it('answers the four check questions and lets an all-clear case go to review', async () => {
    const user = userEvent.setup();
    const target = inFactFindingCases[0];
    renderWorkspace();
    await selectCase(user, target);

    for (const question of [/is the title clear/i, /is the purpose clear/i, /is there enough evidence/i, /is it relevant to the hub/i]) {
      expect(screen.getByRole('checkbox', { name: question })).toBeInTheDocument();
    }

    // Unticked questions block "Request improvement" until something is
    // noted — either a checked box left unticked, or an explicit note.
    expect(screen.getByRole('button', { name: /request improvement/i })).not.toBeDisabled();
    for (const question of [/is the title clear/i, /is the purpose clear/i, /is there enough evidence/i, /is it relevant to the hub/i]) {
      await user.click(screen.getByRole('checkbox', { name: question }));
    }
    expect(screen.getByRole('button', { name: /request improvement/i })).toBeDisabled();
  });

  it('requests improvement with a note', async () => {
    const user = userEvent.setup();
    const target = inFactFindingCases[0];
    renderWorkspace();
    await selectCase(user, target);

    await user.type(screen.getByPlaceholderText(/describe what's missing/i), 'Missing supporting evidence.');
    await user.click(screen.getByRole('button', { name: /request improvement/i }));

    expect(await screen.findByText(/recorded/i)).toBeInTheDocument();
  });
});

describe('Fact-finding secondary screens', () => {
  it('renders the green hero banner on overview, department queue, and case file', async () => {
    window.localStorage.setItem('fact-finding-overview-guide-dismissed', 'true');
    window.localStorage.setItem('department-queue-guide-dismissed', 'true');
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <FactFindingOverview token="test-token" onUnauthorized={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByRole('region', { name: /fact-finding queue/i })).toHaveClass('inbox-hero', 'fact-finding-hero');
    unmount();

    const dept = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <DepartmentQueue token="test-token" onUnauthorized={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByRole('region', { name: /briefs sent to my department/i })).toHaveClass('inbox-hero', 'fact-finding-hero');
    dept.unmount();

    const target = queueItems[0];
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[`/fact-finding/cases/${target.id}`]}>
          <Routes>
            <Route path="/fact-finding/cases/:id" element={<FactFindingCaseFile token="test-token" onUnauthorized={vi.fn()} />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole('heading', { name: target.title })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: target.title })).toHaveClass('inbox-hero', 'fact-finding-hero');
  });
});
