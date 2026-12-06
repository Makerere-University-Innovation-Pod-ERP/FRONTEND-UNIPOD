import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { backendApi } from '@/services/backend-api';
import { InformationReplyForm } from './InformationReplyForm';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const OPEN_ITEMS = [
  { id: 'item-1', kind: 'DOCUMENT', label: 'Recommendation letter', status: 'OPEN' },
  { id: 'item-2', kind: 'DOCUMENT', label: 'Budget sheet', status: 'OPEN' },
];

function renderForm(overrides = {}) {
  const onSent = vi.fn();
  render(<InformationReplyForm token="t" submissionId="sub-1" onSent={onSent} onUnauthorized={vi.fn()} {...overrides} />);
  return { onSent };
}

describe('InformationReplyForm', () => {
  it('sends the attached files with the item each one answers and an optional note', async () => {
    const user = userEvent.setup();
    vi.spyOn(backendApi, 'caseFile').mockResolvedValue({ openRequests: OPEN_ITEMS });
    const respond = vi.spyOn(backendApi, 'respondToInformationRequest').mockResolvedValue({ stage: 'SUBMITTED' });
    const { onSent } = renderForm();

    const letter = new File(['letter'], 'letter.pdf', { type: 'application/pdf' });
    await user.upload(await screen.findByLabelText('Attach file for Recommendation letter'), letter);
    expect(screen.getByText('letter.pdf')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Your reply/), 'Letter attached.');
    await user.click(screen.getByRole('button', { name: /send reply to reception/i }));

    await waitFor(() => expect(respond).toHaveBeenCalledTimes(1));
    const [token, id, form] = respond.mock.calls[0];
    expect([token, id]).toEqual(['t', 'sub-1']);
    expect(form.get('note')).toBe('Letter attached.');
    expect(form.getAll('documentItemIds')).toEqual(['item-1']);
    expect(form.getAll('files')).toEqual([letter]);
    expect(onSent).toHaveBeenCalledWith({ stage: 'SUBMITTED' });
  });

  it('sends a file on its own without a note', async () => {
    const user = userEvent.setup();
    vi.spyOn(backendApi, 'caseFile').mockResolvedValue({ openRequests: OPEN_ITEMS });
    const respond = vi.spyOn(backendApi, 'respondToInformationRequest').mockResolvedValue({ stage: 'SUBMITTED' });
    renderForm();

    await user.upload(await screen.findByLabelText('Attach file for Budget sheet'), new File(['x'], 'budget.xlsx'));
    await user.click(screen.getByRole('button', { name: /send reply to reception/i }));

    await waitFor(() => expect(respond).toHaveBeenCalled());
    expect(respond.mock.calls[0][2].has('note')).toBe(false);
  });

  it('rejects unsupported file types before sending', async () => {
    const user = userEvent.setup({ applyAccept: false });
    vi.spyOn(backendApi, 'caseFile').mockResolvedValue({ openRequests: OPEN_ITEMS });
    const respond = vi.spyOn(backendApi, 'respondToInformationRequest');
    renderForm();

    await user.upload(await screen.findByLabelText('Attach file for Budget sheet'), new File(['x'], 'virus.exe'));

    expect(await screen.findByRole('alert')).toHaveTextContent('not a supported file type');
    expect(respond).not.toHaveBeenCalled();
  });

  it('requires a file or a note', async () => {
    const user = userEvent.setup();
    vi.spyOn(backendApi, 'caseFile').mockResolvedValue({ openRequests: OPEN_ITEMS });
    renderForm();

    await user.click(await screen.findByRole('button', { name: /send reply to reception/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Attach the missing files or write a reply');
  });

  it('falls back to a note-only reply when no requested items can be loaded', async () => {
    const user = userEvent.setup();
    vi.spyOn(backendApi, 'caseFile').mockRejectedValue(new Error('nope'));
    const reply = vi.spyOn(backendApi, 'replySubmission').mockResolvedValue({ stage: 'SUBMITTED' });
    renderForm();

    await user.type(await screen.findByLabelText(/Your reply/), 'Details.');
    await user.click(screen.getByRole('button', { name: /send reply to reception/i }));

    await waitFor(() => expect(reply).toHaveBeenCalledWith('t', 'sub-1', { note: 'Details.' }));
  });
});
