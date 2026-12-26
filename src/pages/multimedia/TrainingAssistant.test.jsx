import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TrainingAssistant } from './TrainingAssistant';

const saved = (id, facilitator, dayOfWeek, startsAt, endsAt) => ({
  id, facilitator, dayOfWeek, startsAt, endsAt, effectiveFrom: '2026-12-01', effectiveTo: null,
});

function setup(windows = []) {
  const api = {
    openForm: vi.fn(),
    fill: vi.fn(),
    save: vi.fn().mockResolvedValue({ ok: true }),
    remove: vi.fn().mockResolvedValue({ ok: true }),
    close: vi.fn(),
    report: vi.fn().mockResolvedValue(undefined),
  };
  const user = userEvent.setup();
  render(<TrainingAssistant windows={windows} api={api} />);
  return { api, user };
}

async function say(user, text) {
  await user.click(screen.getByLabelText('Message for Navi'));
  await user.paste(text);
  await user.keyboard('{Enter}');
}

describe('TrainingAssistant', () => {
  beforeEach(() => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  });
  afterEach(() => {
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;
    delete window.speechSynthesis;
    delete window.SpeechSynthesisUtterance;
    window.localStorage.clear();
  });

  it('starts closed and greets the officer when opened', async () => {
    const { user } = setup();
    expect(screen.queryByLabelText('Message for Navi')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /open navi/i }));
    expect(screen.getByText(/I'm Navi/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add availability' })).toBeInTheDocument();
  });

  it('opens the form, fills it, waits for a yes, then saves', async () => {
    const { api, user } = setup();
    await user.click(screen.getByRole('button', { name: /open navi/i }));
    await say(user, 'Add Dr Mukasa on Tuesdays from 10am to 1pm from today, no end date');

    await screen.findByText('Is everything correct? Shall I add it?');
    expect(api.openForm).toHaveBeenCalledWith(null);
    const filled = Object.assign({}, ...api.fill.mock.calls.map(([patch]) => patch));
    expect(filled).toMatchObject({ facilitator: 'Dr. Mukasa', dayOfWeek: 'TUESDAY', startsAt: '10:00', endsAt: '13:00' });
    expect(api.save).not.toHaveBeenCalled(); // nothing is saved before the yes

    await user.click(screen.getByRole('button', { name: 'Yes, add it' }));
    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(1));
    expect(api.save).toHaveBeenCalledWith(expect.objectContaining({ facilitator: 'Dr. Mukasa', dayOfWeek: 'TUESDAY', effectiveTo: null }), null);
    expect(await screen.findByText('Anything else?')).toBeInTheDocument();
  });

  it('asks for what is missing and accepts quick replies', async () => {
    const { api, user } = setup();
    await user.click(screen.getByRole('button', { name: /open navi/i }));
    await say(user, 'we need to add a new instructor');
    await screen.findByText('Who is the instructor?');
    await say(user, 'Sarah Nakato');
    await screen.findByText(/Which day of the week is Sarah Nakato available/);
    await user.click(screen.getByRole('button', { name: 'Friday' }));
    await screen.findByText(/What time does Sarah Nakato become available/);
    await say(user, '10am to 12');
    await screen.findByText(/From which date/);
    await user.click(screen.getByRole('button', { name: 'Today' }));
    await user.click(await screen.findByRole('button', { name: 'No end date' }));
    await screen.findByText(/Shall I add it/);
    expect(api.openForm).toHaveBeenCalledTimes(1);
  });

  it('reschedules a saved window by loading it into the form', async () => {
    const { api, user } = setup([saved('w1', 'Dr. John Mukasa', 'MONDAY', '09:00:00', '11:00:00')]);
    await user.click(screen.getByRole('button', { name: /open navi/i }));
    await say(user, 'reschedule Mukasa to Wednesday');
    await screen.findByText('Shall I save these changes?');
    expect(api.openForm).toHaveBeenCalledWith('w1');
    await user.click(screen.getByRole('button', { name: 'Yes, save changes' }));
    await waitFor(() => expect(api.save).toHaveBeenCalledWith(expect.objectContaining({ dayOfWeek: 'WEDNESDAY' }), 'w1'));
  });

  it('asks before removing, and removes only after a yes', async () => {
    const { api, user } = setup([saved('w1', 'John Okello', 'MONDAY', '09:00:00', '11:00:00')]);
    await user.click(screen.getByRole('button', { name: /open navi/i }));
    await say(user, 'remove Okello');
    await screen.findByText(/can't be undone/);
    expect(api.remove).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Yes, remove it' }));
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith('w1'));
  });

  it('shows the server error and keeps the form when saving fails', async () => {
    const { api, user } = setup();
    api.save.mockResolvedValue({ ok: false, error: 'Overlaps another window.' });
    await user.click(screen.getByRole('button', { name: /open navi/i }));
    await say(user, 'Add Mary Namutebi Tuesday 9am to 11am from today no end date');
    await user.click(await screen.findByRole('button', { name: 'Yes, add it' }));
    expect(await screen.findByText(/Overlaps another window\./)).toBeInTheDocument();
    expect(api.close).not.toHaveBeenCalled();
  });

  it('closes the form when the officer cancels', async () => {
    const { api, user } = setup();
    await user.click(screen.getByRole('button', { name: /open navi/i }));
    await say(user, 'Add Mary Namutebi Tuesday 9am to 11am from today no end date');
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(api.close).toHaveBeenCalled());
  });

  it('sends nothing until the officer agrees, then reports what it could not understand', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { api, user } = setup();
    await user.click(screen.getByRole('button', { name: /open navi/i }));
    expect(screen.getByText(/Help Navi improve/)).toBeInTheDocument();

    await say(user, 'I want to add an availability');
    await screen.findByText('Who is the instructor?');
    await say(user, 'zzzz qqqq');
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(api.report).not.toHaveBeenCalled(); // no consent yet

    await user.click(screen.getByRole('button', { name: 'Yes, share them' }));
    expect(screen.queryByText(/Help Navi improve/)).not.toBeInTheDocument();
    await say(user, 'blorp flarg');
    await say(user, 'mail me at a@b.com');
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(api.report).toHaveBeenCalledTimes(1);
    const sent = api.report.mock.calls[0][0];
    expect(sent).toEqual([expect.objectContaining({ phrase: 'blorp flarg', outcome: 'MISSED', mode: 'TYPED', expecting: 'days' })]);
    expect(JSON.stringify(sent)).not.toContain('a@b.com'); // emails are never sent
    vi.useRealTimers();
  });

  it('has no call button, only "Ask Navi"', () => {
    setup();
    expect(screen.getByRole('button', { name: /open navi/i })).toHaveTextContent('Ask Navi');
    expect(screen.queryByRole('button', { name: /call navi/i })).not.toBeInTheDocument();
  });

  it('says so and has no mic when the browser has no speech recognition', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /open navi/i }));
    expect(screen.queryByRole('button', { name: /talk to navi/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Voice isn’t available in this browser/)).toBeInTheDocument();
  });

  it('opens the form the moment the officer says they want to add, then fills each answer in', async () => {
    const { api, user } = setup();
    await user.click(screen.getByRole('button', { name: /open navi/i }));
    await say(user, 'I want to add an availability');
    await screen.findByText('Who is the instructor?');
    expect(api.openForm).toHaveBeenCalledWith(null);
    await say(user, 'Sarah Nakato');
    await screen.findByText(/Which day of the week/);
    expect(api.fill).toHaveBeenCalledWith({ facilitator: 'Sarah Nakato' });
    expect(api.openForm).toHaveBeenCalledTimes(1);
  });

  it('shows what it filled in as a review card', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /open navi/i }));
    await say(user, 'Add Mary Namutebi Friday 9am to 11am from today no end date');
    await screen.findByText('Review the availability');
    expect(screen.getByText('Mary Namutebi')).toBeInTheDocument();
    expect(screen.getByText('09:00–11:00 · 2 hours')).toBeInTheDocument();
  });

  it('disappears completely on "hide" and comes back with Alt+N', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /open navi/i }));
    await say(user, 'hide');
    await waitFor(() => expect(screen.queryByLabelText('Message for Navi')).not.toBeInTheDocument(), { timeout: 4000 });
    expect(screen.queryByRole('button', { name: /open navi/i })).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'n', code: 'KeyN', altKey: true });
    expect(await screen.findByLabelText('Message for Navi')).toBeInTheDocument();
    expect(screen.getByText(/Okay, hiding/)).toBeInTheDocument();
  });

  describe('voice', () => {
    let ears;
    let speechLog;
    let cancelled;
    beforeEach(() => {
      ears = [];
      speechLog = [];
      cancelled = 0;
      window.webkitSpeechRecognition = class {
        constructor() { ears.push(this); }
        start() {}
        stop() {}
        abort() {}
      };
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
      window.speechSynthesis = {
        speak(utterance) { speechLog.push(utterance.text); utterance.onstart?.(); window.lastUtterance = utterance; },
        cancel() { cancelled += 1; },
        getVoices: () => [{ name: 'Test UK', lang: 'en-GB', localService: true }],
      };
    });
    const ear = () => ears[ears.length - 1];
    const result = (text, isFinal = false) => ({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal })] });
    const hearing = (text, isFinal = false) => act(() => ear().onresult(result(text, isFinal)));

    it('listens for "Hey Navi" without any click and opens the slim bar straight away', async () => {
      setup();
      await waitFor(() => expect(ears.length).toBeGreaterThan(0));
      await hearing('hey navi');
      expect(await screen.findByLabelText('Navi voice mode')).toBeInTheDocument();
      expect(screen.queryByLabelText('Message for Navi')).not.toBeInTheDocument(); // the big chat is not covering the page
    });

    it('shows what is being said as it is said, then acts on it after a short pause', async () => {
      const { api } = setup();
      await waitFor(() => expect(ears.length).toBeGreaterThan(0));
      await hearing('hey navi');
      await screen.findByLabelText('Navi voice mode');
      await hearing('I want to add an availability');
      expect(document.querySelector('.navi-hud__live')).toHaveTextContent('I want to add an availability'); // typed live
      await waitFor(() => expect(api.openForm).toHaveBeenCalledWith(null), { timeout: 2500 });
      await waitFor(() => expect(speechLog.join(' ')).toMatch(/Who is the instructor\?/));
      expect(screen.getAllByText(/Who is the instructor\?/).length).toBeGreaterThan(0);
    });

    it('speaks each reply as one utterance, in one voice', async () => {
      setup();
      await waitFor(() => expect(ears.length).toBeGreaterThan(0));
      await hearing('hey navi', true);
      await screen.findByLabelText('Navi voice mode');
      await hearing('Add Mary Namutebi Friday 9am to 11am from today no end date', true);
      await waitFor(() => expect(speechLog.length).toBeGreaterThan(0), { timeout: 3000 });
      await waitFor(() => expect(speechLog.some((line) => /Mary Namutebi/.test(line) && /correct/i.test(line))).toBe(true));
    });

    it('goes quiet the moment the officer talks over it, but ignores its own echo', async () => {
      setup();
      await waitFor(() => expect(ears.length).toBeGreaterThan(0));
      await hearing('hey navi', true);
      await screen.findByLabelText('Navi voice mode');
      await hearing('I want to add an availability', true);
      await waitFor(() => expect(speechLog.length).toBeGreaterThan(0), { timeout: 3000 });
      const before = cancelled;
      await hearing('Who is the instructor'); // Navi's own words coming back through the speakers
      expect(cancelled).toBe(before);
      await hearing('Sarah Nakato'); // the officer interrupts
      expect(cancelled).toBeGreaterThan(before);
    });

    it('hides on a spoken "hide" and wakes again on "Hey Navi"', async () => {
      setup();
      await waitFor(() => expect(ears.length).toBeGreaterThan(0));
      await hearing('hey navi', true);
      await screen.findByLabelText('Navi voice mode');
      await hearing('hide', true);
      await waitFor(() => expect(speechLog.some((line) => /hiding/i.test(line))).toBe(true));
      act(() => window.lastUtterance.onend());
      await waitFor(() => expect(screen.queryByLabelText('Navi voice mode')).not.toBeInTheDocument(), { timeout: 4000 });
      expect(screen.queryByRole('button', { name: /open navi/i })).not.toBeInTheDocument();
      await hearing('hey navi add an availability', true);
      await screen.findByText(/Who is the instructor\?/);
    });

    it('lets the officer switch to typing from the bar', async () => {
      const { user } = setup();
      await waitFor(() => expect(ears.length).toBeGreaterThan(0));
      await hearing('hey navi', true);
      await user.click(await screen.findByRole('button', { name: 'Type instead' }));
      expect(await screen.findByLabelText('Message for Navi')).toBeInTheDocument();
    });
  });
});
