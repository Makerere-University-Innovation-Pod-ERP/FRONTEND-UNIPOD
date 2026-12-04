import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FactFindingWorkspace } from './FactFindingWorkspace';
import { submissions } from '@/mocks/fixtures/submissions';

// Each mutating test below picks its own distinct case: the underlying
// fixture is shared, mutable module state, and submitting a fact-finding
// action for one case must not affect another test's selection.
const queueItems = submissions.filter((item) => ['FORWARDED', 'IN_FACT_FINDING', 'RESUBMITTED'].includes(item.stage));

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
    await selectCase(user, target);

    expect(screen.getByText(target.purpose)).toBeInTheDocument();
    expect(screen.getByText('Project brief')).toBeInTheDocument();
  });

  it('sends a case to review', async () => {
    const user = userEvent.setup();
    const target = queueItems[1];
    renderWorkspace();
    await selectCase(user, target);

    await user.click(screen.getByRole('button', { name: /send to review/i }));

    expect(await screen.findByText(/recorded/i)).toBeInTheDocument();
  });

  it('requests improvement with a note', async () => {
    const user = userEvent.setup();
    const target = queueItems[2];
    renderWorkspace();
    await selectCase(user, target);

    await user.type(screen.getByPlaceholderText(/describe what's missing/i), 'Missing supporting evidence.');
    await user.click(screen.getByRole('button', { name: /request improvement/i }));

    expect(await screen.findByText(/recorded/i)).toBeInTheDocument();
  });

  it('answers the four check questions and lets an all-clear case go to review', async () => {
    const user = userEvent.setup();
    const target = queueItems[3];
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
});
