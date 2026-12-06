import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { makeMockToken } from '@/mocks/jwt';
import { server } from '@/mocks/server';
import { API_BASE_URL } from '@/services/api-client';
import { ReceptionHomePage } from './ReceptionHomePage';
import { BriefCheckPage } from './BriefCheckPage';
import { MissingDocumentsPage } from './MissingDocumentsPage';
import { ReceptionQueuePage } from '@/pages/ReceptionQueuePage';
import { receptionBriefs } from '@/mocks/fixtures/reception';

const token = makeMockToken(['ROLE_RECEPTIONIST'], 'Reception Desk');
const GUIDE_DISMISSED_KEY = 'reception-home-guide-dismissed';

const OTHER_GUIDE_KEYS = [
  'reception-queue-guide-dismissed',
  'reception-missing-guide-dismissed',
  'reception-brief-check-guide-dismissed',
];

beforeEach(() => {
  window.localStorage.setItem(GUIDE_DISMISSED_KEY, 'true');
  OTHER_GUIDE_KEYS.forEach((key) => window.localStorage.setItem(key, 'true'));
});

/** Shows one Reception screen at the given address, with fresh data loading. */
function renderAt(path) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/reception" element={<ReceptionQueuePage token={token} onUnauthorized={vi.fn()} />} />
          <Route path="/reception/home" element={<ReceptionHomePage token={token} onUnauthorized={vi.fn()} />} />
          <Route path="/reception/briefs/:id" element={<BriefCheckPage token={token} onUnauthorized={vi.fn()} />} />
          <Route path="/reception/missing-documents" element={<MissingDocumentsPage token={token} onUnauthorized={vi.fn()} />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Reception home', () => {
  it('shows the work-queue counters and filters the list by search', async () => {
    const user = userEvent.setup();
    renderAt('/reception/home');
    const counters = await screen.findByRole('region', { name: 'Reception work queue' });
    expect(screen.getByRole('region', { name: 'Reception home' })).toHaveClass('inbox-hero', 'reception-hero');
    expect(within(counters).getByText('Waiting')).toBeInTheDocument();
    expect(within(counters).getByText('Missing documents')).toBeInTheDocument();
    expect(within(counters).getByText('Updated recently')).toBeInTheDocument();
    expect(await screen.findByText('Solar Dryer for Fruit Vendors')).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Search new briefs' }), 'podcast');
    expect(await screen.findByText('Podcast Series on Local Startups')).toBeInTheDocument();
    await vi.waitFor(() => expect(screen.queryByText('Solar Dryer for Fruit Vendors')).not.toBeInTheDocument());
  });

  it('opens a brief when its table row is clicked, or from its View link', async () => {
    const user = userEvent.setup();
    renderAt('/reception/home');
    expect(await screen.findByRole('link', { name: 'View Solar Dryer for Fruit Vendors' })).toBeInTheDocument();
    await user.click(screen.getByText('Solar Dryer for Fruit Vendors').closest('tr').cells[2]);
    expect(await screen.findByRole('button', { name: 'Forward' })).toBeInTheDocument();
  });

  it('walks through the page guide once and remembers it was dismissed', async () => {
    const user = userEvent.setup();
    window.localStorage.removeItem(GUIDE_DISMISSED_KEY);
    renderAt('/reception/home');

    expect(await screen.findByRole('heading', { name: 'Register a walk-in' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('heading', { name: 'Follow up on missing documents' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Skip guide' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(GUIDE_DISMISSED_KEY)).toBe('true');
    expect(screen.getByRole('button', { name: 'How to use this page' })).toHaveClass('is-compact');
  });
});

describe('Brief check and forward', () => {
  it('guides the first visit to a brief, then shrinks the button to a small ? icon', async () => {
    const user = userEvent.setup();
    window.localStorage.removeItem('reception-brief-check-guide-dismissed');
    renderAt('/reception/briefs/IH-26101');

    expect(await screen.findByRole('heading', { name: 'Check one brief' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Skip guide' }));
    expect(window.localStorage.getItem('reception-brief-check-guide-dismissed')).toBe('true');
    const trigger = screen.getByRole('button', { name: 'How to use this page' });
    expect(trigger).toHaveClass('is-compact');

    await user.click(trigger);
    expect(await screen.findByRole('heading', { name: 'Check one brief' })).toBeInTheDocument();
  });

  it('keeps Forward locked until every check list item is ticked, then records it in history', async () => {
    const user = userEvent.setup();
    renderAt('/reception/briefs/IH-26101');
    const forwardButton = await screen.findByRole('button', { name: 'Forward' });
    expect(forwardButton).toBeDisabled();

    const checkboxes = within(screen.getByRole('group', { name: 'Check list' })).getAllByRole('checkbox');
    for (const box of checkboxes.slice(0, -1)) await user.click(box);
    expect(forwardButton).toBeDisabled();
    await user.click(checkboxes[checkboxes.length - 1]);
    expect(forwardButton).toBeEnabled();

    await user.click(forwardButton);
    expect(await screen.findByText(/forwarded to Innovation/)).toBeInTheDocument();
    expect(screen.getByText('Forwarded → Innovation')).toBeInTheDocument();
  });

  it('shows the submitter content as read only (no text boxes for it)', async () => {
    renderAt('/reception/briefs/IH-26103');
    expect(await screen.findByText('Record stories of young founders to inspire others.')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Record stories of young founders to inspire others.')).not.toBeInTheDocument();
  });

  it('shows what the submitter sent back after a request for information', async () => {
    const base = receptionBriefs.find((brief) => brief.id === 'IH-26101');
    const replied = {
      ...base,
      stage: 'SUBMITTED',
      latestReply: {
        repliedAt: '2026-12-05T09:00:00Z',
        repliedBy: 'grace.namuli@example.com',
        note: 'The letter is attached.',
        answers: [{ label: 'Recommendation letter', kind: 'DOCUMENT', documentId: 'd-1', documentName: 'Project brief' }],
      },
      history: [
        { id: 'h1', at: '2026-12-01T09:00:00Z', by: 'Grace', action: 'SUBMITTED', destination: null, note: '' },
        { id: 'h2', at: '2026-12-02T09:00:00Z', by: 'Reception Desk', action: 'MISSING_INFO_REQUESTED', destination: null, note: 'Need the letter.' },
        { id: 'h3', at: '2026-12-05T09:00:00Z', by: 'grace.namuli@example.com', action: 'SUBMITTED', destination: null, note: 'The letter is attached.' },
      ],
    };
    server.use(http.get(`${API_BASE_URL}/reception/briefs/IH-26101`, () => HttpResponse.json(replied)));
    renderAt('/reception/briefs/IH-26101');

    const card = await screen.findByRole('region', { name: "Submitter's reply" });
    expect(within(card).getByText('The letter is attached.')).toBeInTheDocument();
    expect(within(card).getByText('Recommendation letter')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Preview Project brief' })).toBeInTheDocument();
    expect(within(card).getByText(/back in your queue/i)).toBeInTheDocument();
    // The history names the reply instead of calling it a second submission.
    expect(screen.getByText('Submitter replied')).toBeInTheDocument();
  });

  it('falls back to the history note when the server does not send the reply details', async () => {
    const base = receptionBriefs.find((brief) => brief.id === 'IH-26101');
    const { latestReply: _ignored, ...withoutReply } = base;
    server.use(http.get(`${API_BASE_URL}/reception/briefs/IH-26101`, () => HttpResponse.json({
      ...withoutReply,
      history: [
        { id: 'h2', at: '2026-12-02T09:00:00Z', by: 'Reception Desk', action: 'MISSING_INFO_REQUESTED', destination: null, note: 'Need the letter.' },
        { id: 'h3', at: '2026-12-05T09:00:00Z', by: 'grace.namuli@example.com', action: 'SUBMITTED', destination: null, note: 'Here you go.' },
      ],
    })));
    renderAt('/reception/briefs/IH-26101');

    const card = await screen.findByRole('region', { name: "Submitter's reply" });
    expect(within(card).getByText('Here you go.')).toBeInTheDocument();
  });

  it('opens a preview of an attached document when it is tapped', async () => {
    const user = userEvent.setup();
    const createObjectURL = vi.fn(() => 'blob:preview');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
    server.use(
      http.get(`${API_BASE_URL}/submissions/:id/documents/:documentId/file`, () =>
        HttpResponse.text('Solar dryer project brief — draft 2.')),
    );
    renderAt('/reception/briefs/IH-26101');

    await user.click(await screen.findByRole('button', { name: 'Preview Project brief' }));
    const dialog = await screen.findByRole('dialog', { name: 'Project brief' });
    // jsdom cannot read the fetched body back as text (it comes through as
    // "[object Blob]"), so assert the text viewer is chosen rather than its contents.
    expect(await within(dialog).findByText('Text file')).toBeInTheDocument();
    expect(dialog.querySelector('.doc-preview-text pre')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Download Project brief' })).toHaveAttribute('href', 'blob:preview');

    await user.click(within(dialog).getByRole('button', { name: 'Close preview' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview');
    vi.unstubAllGlobals();
  });

  it('uses document metadata to preview PDFs and images from generic downloads', async () => {
    const user = userEvent.setup();
    const previewBlobs = [];
    const createObjectURL = vi.fn((blob) => {
      previewBlobs.push(blob);
      return `blob:preview-${previewBlobs.length}`;
    });
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
    server.use(
      http.get(`${API_BASE_URL}/submissions/:id/documents/:documentId/file`, () =>
        new HttpResponse(new Blob(['file bytes']), {
          headers: { 'Content-Type': 'application/octet-stream' },
        })),
    );
    renderAt('/reception/briefs/IH-26101');

    await user.click(await screen.findByRole('button', { name: 'Preview Project brief' }));
    const pdfDialog = await screen.findByRole('dialog', { name: 'Project brief' });
    expect(await within(pdfDialog).findByText('PDF document')).toBeInTheDocument();
    expect(pdfDialog.querySelector('iframe')).toHaveAttribute('src', 'blob:preview-1');
    expect(previewBlobs[0].type).toBe('application/pdf');
    await user.click(within(pdfDialog).getByRole('button', { name: 'Close preview' }));

    await user.click(await screen.findByRole('button', { name: 'Preview Supporting photos' }));
    const imageDialog = await screen.findByRole('dialog', { name: 'Supporting photos' });
    expect(await within(imageDialog).findByText('Image')).toBeInTheDocument();
    expect(imageDialog.querySelector('img')).toHaveAttribute('src', 'blob:preview-2');
    expect(previewBlobs[1].type).toBe('image/png');

    await user.click(within(imageDialog).getByRole('button', { name: 'Close preview' }));
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview-1');
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview-2');
    vi.unstubAllGlobals();
  });

  it('needs a due date before asking for missing information', async () => {
    const user = userEvent.setup();
    renderAt('/reception/briefs/IH-26102');
    await user.click(await screen.findByRole('button', { name: 'Ask the submitter' }));
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText('Choose a due date.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Due date'), '2099-12-31');
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText('Missing information requested → Submitter')).toBeInTheDocument();
  });
});

describe('Missing documents list', () => {
  it('lists briefs waiting on the submitter', async () => {
    renderAt('/reception/missing-documents');
    expect(screen.getByRole('region', { name: 'Missing documents' })).toHaveClass('inbox-hero', 'reception-hero');
    expect(await screen.findByText('Low-cost Signal Booster')).toBeInTheDocument();
  });
});

describe('Reception queue', () => {
  it('renders the green reception hero banner', async () => {
    renderAt('/reception');
    expect(screen.getByRole('region', { name: 'Reception queue' })).toHaveClass('inbox-hero', 'reception-hero');
    expect(await screen.findByText('Drafts awaiting review')).toBeInTheDocument();
  });
});
