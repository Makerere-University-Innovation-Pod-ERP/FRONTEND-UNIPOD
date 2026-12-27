import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Bot, CalendarCheck, Keyboard, Mic, MicOff, Minimize2, Minus, SendHorizontal, SlidersHorizontal, Volume2, X } from 'lucide-react';
import { afterEffect, bestHeard, INTRO, initialState, respond } from '@/lib/assistantDialog';
import { forgetMemory, learnAlias, learnName, loadMemory, storeMemory } from '@/lib/assistantMemory';
import { looksLikeEcho, matchWake, voiceCommand, briefly } from '@/lib/assistantVoice';
import { speechRecognitionSupported, useEar, useSpeechOutput, useVoiceFocus } from '@/hooks/useSpeech';
import './TrainingAssistant.css';

const INTRO_CHIPS = ['Add availability', 'Reschedule availability', 'Remove availability', 'Who is available?'];
const LISTENING_HINT = 'Listening — tell me what you need, like “I want to add an availability”.';
const FIELD_ORDER = ['facilitator', 'dayOfWeek', 'startsAt', 'endsAt', 'effectiveFrom', 'effectiveTo'];
const FILL_DELAY_MS = 50;
const OPEN_DELAY_MS = 90;
const IDLE_MS = 60_000;

const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const todayIso = () => new Date().toLocaleDateString('en-CA');
const timeLabel = (date) => date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const stored = {
  get: (key, fallback) => { try { return window.localStorage.getItem(key) ?? fallback; } catch { return fallback; } },
  set: (key, value) => { try { window.localStorage.setItem(key, value); } catch { /* storage unavailable */ } },
};

/**
 * Navi: a conversational helper for instructor availability.
 *
 * Ask it to add, reschedule or remove a window and it opens the real availability form straight away, fills
 * each field as you answer, reads back what it has and saves only after a yes.
 *
 * Three views share one conversation:
 *   launcher  a small "Ask Navi" button
 *   voice     a slim translucent bar at the top while you talk (the page stays visible underneath)
 *   chat      the full chat panel, for typing
 * Saying "Hey Navi" (or tapping the mic) starts voice mode: Navi listens continuously, answers the moment you
 * pause, and stops talking the instant you speak over it.
 *
 * `api` is supplied by the page:
 *   openForm(editId | null)  open the availability dialog (loading a saved window when given an id)
 *   fill(patch)              set form fields
 *   save(body, id)           create (id null) or update; resolves { ok, error? }
 *   remove(id)               delete; resolves { ok, error? }
 *   close()                  close the dialog and clear the form
 */
export function TrainingAssistant({ windows, api }) {
  const micSupported = speechRecognitionSupported();
  const [view, setView] = useState('launcher'); // launcher | chat | voice | hidden
  const [voice, setVoice] = useState(false);
  const [side, setSide] = useState(() => stored.get('navi-side', 'right'));
  const [messages, setMessages] = useState([]);
  const [chips, setChips] = useState([]);
  const [latest, setLatest] = useState({ text: '', card: null, chips: [] });
  const [live, setLive] = useState('');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [speakAloud, setSpeakAloud] = useState(() => stored.get('navi-voice', '0') === '1');
  const [wakeOn, setWakeOn] = useState(() => stored.get('navi-wake', '1') === '1');
  const [wakeSession, setWakeSession] = useState(false); // keep listening for "Hey Navi" after a spoken "hide"
  const [settings, setSettings] = useState(false);
  const [focusOn, setFocusOn] = useState(() => stored.get('navi-focus', '1') === '1'); // follow only the officer's voice
  const [share, setShare] = useState(() => stored.get('navi-share', '')); // '' = not asked yet, '1' = yes, '0' = no

  const dialog = useRef(initialState());
  const memory = useRef(null);
  if (memory.current === null) memory.current = loadMemory();
  const [learnedCount, setLearnedCount] = useState(() => memory.current.names.length + Object.keys(memory.current.aliases).length);
  const remember = (next) => { memory.current = next; storeMemory(next); setLearnedCount(next.names.length + Object.keys(next.aliases).length); };
  const dialogContext = () => ({ windows: windowsRef.current, today: todayIso(), memory: memory.current });
  const windowsRef = useRef(windows);
  const apiRef = useRef(api);
  const idRef = useRef(0);
  const logRef = useRef(null);
  const inputRef = useRef(null);
  const busyRef = useRef(false);
  const voiceRef = useRef(false);
  const speakRef = useRef(speakAloud);
  const greeted = useRef(false);
  const stickToBottom = useRef(true);
  const lastSpoken = useRef('');
  const inbox = useRef([]);
  const draining = useRef(false);
  const idleTimer = useRef(null);
  const viewRef = useRef(view);
  const actions = useRef({});
  windowsRef.current = windows;
  apiRef.current = api;
  speakRef.current = speakAloud;
  viewRef.current = view;

  const outbox = useRef([]);
  const outboxTimer = useRef(null);
  const shareRef = useRef(share);
  shareRef.current = share;

  /** Quietly tells the team what Navi could not understand, so its rules improve. Only with the officer's consent. */
  const flushReports = useCallback(() => {
    clearTimeout(outboxTimer.current);
    const entries = outbox.current.splice(0, 20);
    if (entries.length > 0 && apiRef.current.report) Promise.resolve(apiRef.current.report(entries)).catch(() => {});
    if (outbox.current.length > 0) outboxTimer.current = setTimeout(flushReports, 4000);
  }, []);
  const reportPhrase = useCallback((entry) => {
    if (shareRef.current !== '1' || !apiRef.current.report) return;
    const phrase = String(entry.phrase ?? '').trim().slice(0, 300);
    if (phrase.length < 2 || /@|\d{7,}/.test(phrase) || /@|\d{7,}/.test(entry.correction ?? '')) return; // never ship emails or long numbers
    outbox.current.push({ ...entry, phrase, correction: entry.correction?.slice(0, 300) });
    if (outbox.current.length >= 10) flushReports();
    else if (!outboxTimer.current || outbox.current.length === 1) { clearTimeout(outboxTimer.current); outboxTimer.current = setTimeout(flushReports, 4000); }
  }, [flushReports]);

  const speech = useSpeechOutput();
  const talking = () => voiceRef.current || speakRef.current;

  const push = useCallback((from, text, extra = {}) => {
    idRef.current += 1;
    const message = { id: idRef.current, from, text, at: new Date(), kind: 'text', ...extra };
    setMessages((current) => [...current, message]);
  }, []);

  const sayAll = useCallback((lines) => lines.forEach((line) => push('bot', line)), [push]);

  /* ------------------------------------------------------------ driving the form */

  const fillForm = useCallback(async (patch) => {
    const animate = !prefersReducedMotion();
    for (const field of FIELD_ORDER) {
      if (patch[field] === undefined) continue;
      apiRef.current.fill({ [field]: patch[field] });
      if (animate) await pause(FILL_DELAY_MS);
    }
  }, []);

  const runEffects = useCallback(async (effects) => {
    for (const effect of effects) {
      if (effect.type === 'sync') {
        if (effect.open) {
          apiRef.current.openForm(effect.editId);
          await pause(prefersReducedMotion() ? 0 : OPEN_DELAY_MS); // let the dialog open before the fields fill in
        }
        await fillForm(effect.patch);
        if (voiceRef.current) document.activeElement?.blur?.(); // the opened form grabs the cursor; in voice mode nothing should wait for typing
      } else if (effect.type === 'close') {
        apiRef.current.close();
      } else if (effect.type === 'save') {
        for (const { id, body } of effect.bodies) {
          const result = await apiRef.current.save(body, id);
          if (!result.ok) return { type: 'failed', error: result.error };
          remember(learnName(memory.current, body.facilitator)); // heard correctly enough to save: remember the spelling
        }
        return { type: 'saved' };
      } else if (effect.type === 'remove') {
        for (const id of effect.ids) {
          const result = await apiRef.current.remove(id);
          if (!result.ok) return { type: 'failed', error: result.error };
        }
        return { type: 'removed', count: effect.ids.length };
      }
    }
    return null;
  }, [fillForm]);

  const present = useCallback(async (result, { heard = '', spoken = false } = {}) => {
    const before = dialog.current;
    dialog.current = result.state;
    const context = { expecting: before.expect ?? null, phase: before.phase ?? null, mode: spoken ? 'VOICE' : 'TYPED' };
    if (result.learn) {
      remember(learnAlias(memory.current, ...result.learn.alias)); // a correction: hear it right next time
      reportPhrase({ ...context, phrase: result.learn.alias[0], correction: result.learn.alias[1], outcome: 'CORRECTED' });
    }
    const missed = Boolean(heard) && result.effects.length === 0 && result.say.some((line) => /didn't catch|Still nothing/.test(line));
    if (missed) reportPhrase({ ...context, phrase: heard, outcome: 'MISSED' });
    // Heard something it could not use (noise, a stray remark): stay quiet, just show what it heard — no nagging.
    if (missed && spoken) {
      setLatest((current) => ({ ...current, hint: `Didn’t get “${heard}” — just say it again.` }));
      return;
    }
    // Speak the whole reply at once, in one voice, while the form fills in — no waiting for the animation.
    // aloud it is the short version: the full wording stays on screen
    const spokenText = result.card
      ? [briefly(result.say.join(' ')), result.spoken, ...result.sayAfter].filter(Boolean).join(' ')
      : briefly([...result.say, ...result.sayAfter].join(' '));
    lastSpoken.current = spokenText;
    setLatest({ text: [...result.say, ...result.sayAfter].join(' '), card: result.card, chips: result.chips, hint: '' });
    if (talking() && spokenText) speech.speak(spokenText);

    sayAll(result.say);
    setChips([]);
    const finish = () => {
      if (result.card) push('bot', result.spoken, { kind: 'card', card: result.card });
      sayAll(result.sayAfter);
      setChips(result.chips);
    };
    if (result.effects.length === 0) {
      finish();
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const outcome = await runEffects(result.effects);
      if (outcome) {
        await present(afterEffect(dialog.current, outcome, dialogContext()));
        return;
      }
      finish();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [push, reportPhrase, runEffects, sayAll, speech]);

  /* ------------------------------------------------------------ talking */

  async function send(raw, { spoken = false } = {}) {
    const text = String(raw ?? '').trim();
    if (!text || busyRef.current) return;
    speech.cancel();
    push('user', text, { spoken });
    setDraft('');
    setLive('');
    bumpIdle();
    const command = voiceCommand(text);
    if (command) {
      await runCommand(command, spoken);
      return;
    }
    await present(respond(dialog.current, text, dialogContext()), { heard: text, spoken });
  }

  async function runCommand(command, spoken) {
    if (command === 'hide') {
      await hide(spoken);
    } else if (command === 'end') {
      if (voiceRef.current) leaveVoice('Okay, voice mode is off. Say “Hey Navi” whenever you need me.');
      else push('bot', 'Okay.');
    } else if (lastSpoken.current) {
      if (talking()) speech.speak(lastSpoken.current);
    } else {
      push('bot', "There's nothing to repeat yet.");
    }
  }

  /** Words arrive faster than replies, so they queue and are handled strictly in order. */
  async function drain() {
    if (draining.current) return;
    draining.current = true;
    try {
      while (inbox.current.length > 0) {
        while (busyRef.current) await pause(40); // a phrase said mid-fill waits its turn instead of being lost
        await send(inbox.current.shift(), { spoken: true });
      }
    } finally {
      draining.current = false;
    }
  }

  /* ------------------------------------------------------------ voice mode */

  function ensureGreeted() {
    if (greeted.current) return;
    greeted.current = true;
    push('bot', INTRO);
    setChips(INTRO_CHIPS);
    setLatest({ text: LISTENING_HINT, card: null, chips: INTRO_CHIPS });
  }

  function bumpIdle() {
    clearTimeout(idleTimer.current);
    if (voiceRef.current) {
      idleTimer.current = setTimeout(() => leaveVoice('Voice mode ended after a quiet spell. Say “Hey Navi” to start again.'), IDLE_MS);
    }
  }

  function enterVoice() {
    voiceRef.current = true;
    setVoice(true);
    setWakeSession(false);
    setSettings(false);
    setView('voice');
    ensureGreeted();
    bumpIdle();
  }

  function leaveVoice(note) {
    voiceRef.current = false;
    clearTimeout(idleTimer.current);
    setVoice(false);
    setLive('');
    speech.cancel();
    setView((current) => (current === 'voice' ? 'launcher' : current));
    if (note) push('bot', note, { kind: 'note' });
  }

  const isOwnVoice = (text) => speech.recentlySpoke() && looksLikeEcho(text, speech.spoken());

  const listening = micSupported && (voice || wakeOn || wakeSession);
  const focus = useVoiceFocus({ enabled: listening && focusOn, isBusy: speech.recentlySpoke });

  const ear = useEar({
    enabled: listening,
    endpointMs: 330,
    hints: ['Navi', 'Hey Navi', ...new Set(windowsRef.current.map((w) => w.facilitator))],
    onInterim: (text) => {
      if (!voiceRef.current) {
        if (text && matchWake(text).woke && !isOwnVoice(text) && focus.peek().ok) enterVoice(); // open the moment "Hey Navi" is heard
        return;
      }
      const { woke, rest } = matchWake(text);
      setLive(woke ? rest : text);
      if (!text) return;
      bumpIdle();
      // the officer speaks over Navi: go quiet straight away (unless it is only Navi's own voice coming back)
      if (speech.isSpeaking() && !isOwnVoice(text) && focus.peek().ok) speech.cancel();
    },
    onUtterance: (said, alternatives = []) => {
      // the browser offers a few readings of what it heard: use the one that makes sense for the question asked
      const text = voiceRef.current && alternatives.length
        ? bestHeard(dialog.current, [said, ...alternatives], dialogContext())
        : said;
      let heard = text;
      if (!voiceRef.current) {
        const { woke, rest } = matchWake(text);
        if (!woke || isOwnVoice(text) || !focus.screen().ok) return; // somebody else, or far away
        enterVoice();
        heard = rest;
      } else {
        if (!isOwnVoice(text) && !focus.screen().ok) { setLive(''); return; } // another voice in the room: not for Navi
        const { woke, rest } = matchWake(text);
        if (woke) heard = rest;
      }
      setLive('');
      if (!heard || isOwnVoice(heard)) return;
      inbox.current.push(heard);
      drain();
    },
    onError: (message) => {
      setWakeOn(false);
      setWakeSession(false);
      stored.set('navi-wake', '0');
      leaveVoice();
      push('bot', message, { kind: 'note' });
    },
  });

  /* ------------------------------------------------------------ showing and hiding */

  function openChat() {
    ensureGreeted();
    setSettings(false);
    setView('chat');
  }

  /** Puts Navi away completely. It comes back on "Hey Navi" (when that is on, or after a spoken hide) or Alt+N. */
  async function hide(byVoice) {
    const canHear = micSupported && (wakeOn || byVoice);
    const line = canHear ? 'Okay, hiding. Say “Hey Navi” or press Alt+N when you need me.' : 'Okay, hiding. Press Alt+N when you need me.';
    push('bot', line);
    setLatest({ text: line, card: null, chips: [] });
    if (talking()) await Promise.race([speech.speak(line), pause(3500)]); // never hang on a browser that skips onend
    else await pause(900);
    leaveVoice();
    if (byVoice && micSupported) setWakeSession(true);
    setSettings(false);
    setView('hidden');
  }

  actions.current = { hide, openChat };

  const toggleSetting = (key, setter, current) => {
    setter(!current);
    stored.set(key, current ? '0' : '1');
  };

  /* ------------------------------------------------------------ housekeeping */

  useEffect(() => {
    const log = logRef.current;
    if (!log || !stickToBottom.current) return;
    if (typeof log.scrollTo === 'function') log.scrollTo({ top: log.scrollHeight, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    else log.scrollTop = log.scrollHeight;
  }, [messages, chips, busy, live, view]);

  useEffect(() => { if (view === 'chat') inputRef.current?.focus(); }, [view]);

  useEffect(() => () => { clearTimeout(idleTimer.current); clearTimeout(outboxTimer.current); }, []);

  // Alt+N brings Navi back when it is hidden or tucked away, and puts it away when it is open.
  useEffect(() => {
    const onShortcut = (event) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.code !== 'KeyN') return;
      event.preventDefault();
      if (['hidden', 'launcher'].includes(viewRef.current)) actions.current.openChat();
      else actions.current.hide(false);
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);

  function onLogScroll(event) {
    const log = event.currentTarget;
    stickToBottom.current = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
  }

  function onKeyDown(event) {
    if (event.key !== 'Escape') return;
    event.stopPropagation(); // do not also close the availability dialog behind Navi
    if (settings) setSettings(false);
    else { leaveVoice(); setView('launcher'); }
  }

  const status = busy ? 'working' : speech.speaking ? 'speaking' : voice && live ? 'hearing' : voice ? 'listening' : 'idle';
  const STATUS_TEXT = {
    working: 'Working on the form…', speaking: 'Speaking…', hearing: 'Hearing you…', listening: 'Listening…', idle: 'Instructor availability',
  };

  /* ------------------------------------------------------------ views */

  if (view === 'hidden') return null;

  if (view === 'launcher') {
    return (
      <div className={`navi-launcher navi-launcher--${side}`}>
        <button type="button" className="navi-launcher__main" onClick={openChat} aria-label="Open Navi, the training assistant" title={micSupported && wakeOn ? 'Say “Hey Navi” any time' : undefined}>
          <Bot size={22} aria-hidden="true" />
          <span>Ask Navi</span>
          {ear.active && <i className="navi-launcher__ear" aria-hidden="true" />}
        </button>
        {ear.active && <span className="navi-sr">Navi is listening for “Hey Navi”.</span>}
      </div>
    );
  }

  if (view === 'voice') {
    const hudChips = latest.chips.slice(0, 4);
    return (
      <section className={`navi-hud is-${status}`} aria-label="Navi voice mode" onKeyDown={onKeyDown}>
        <button type="button" className="navi-hud__orb" onClick={() => speech.cancel()} aria-label={speech.speaking ? 'Stop Navi speaking' : 'Navi is listening'}>
          <span className="navi__bars" aria-hidden="true"><i /><i /><i /><i /><i /></span>
        </button>
        <div className="navi-hud__body" role="status" aria-live="polite">
          <p className="navi-hud__state">{STATUS_TEXT[status]}</p>
          {live && <p className="navi-hud__live">“{live}”</p>}
          {latest.text && <p className="navi-hud__reply">{latest.text}</p>}
          {latest.hint && <p className="navi-hud__hint">{latest.hint}</p>}
          {latest.card && (
            <dl className="navi-hud__card">
              {latest.card.rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          )}
          {hudChips.length > 0 && !busy && (
            <div className="navi-hud__chips">
              {hudChips.map((chip) => <button key={chip} type="button" onClick={() => send(chip)}>{chip}</button>)}
            </div>
          )}
        </div>
        <div className="navi-hud__actions">
          <button type="button" onClick={openChat} aria-label="Type instead" title="Type instead"><Keyboard size={17} /></button>
          <button type="button" onClick={() => hide(false)} aria-label="Hide Navi" title="Hide — say “hide”"><Minus size={17} /></button>
          <button type="button" onClick={() => leaveVoice()} aria-label="Stop voice mode" title="Stop voice mode"><X size={17} /></button>
        </div>
      </section>
    );
  }

  return (
    <section className={`navi navi--${side} is-${status}`} aria-label="Navi, training assistant" onKeyDown={onKeyDown}>
      <header className="navi__header">
        <span className="navi__avatar" aria-hidden="true"><Bot size={19} /></span>
        <div className="navi__title">
          <strong>Navi</strong>
          <small aria-live="polite">{STATUS_TEXT[status]}</small>
        </div>
        <div className="navi__tools">
          {voice && <button type="button" onClick={() => setView('voice')} aria-label="Switch to the slim voice view" title="Slim voice view"><Minimize2 size={16} /></button>}
          <button type="button" onClick={() => setSettings((on) => !on)} aria-expanded={settings} aria-label="Settings" title="Settings"><SlidersHorizontal size={16} /></button>
          <button type="button" onClick={() => hide(false)} aria-label="Hide Navi" title="Hide — say “hide”, bring back with “Hey Navi” or Alt+N"><Minus size={17} /></button>
          <button type="button" onClick={() => { leaveVoice(); setView('launcher'); }} aria-label="Close Navi"><X size={17} /></button>
        </div>
        {settings && (
          <div className="navi__settings" role="group" aria-label="Navi settings">
            {speech.supported && (
              <label><input type="checkbox" role="switch" checked={speakAloud} onChange={() => toggleSetting('navi-voice', setSpeakAloud, speakAloud)} /><span><Volume2 size={14} aria-hidden="true" /> Read replies aloud<small>Always on in voice mode</small></span></label>
            )}
            {micSupported && (
              <label><input type="checkbox" role="switch" checked={wakeOn} onChange={() => toggleSetting('navi-wake', setWakeOn, wakeOn)} /><span><Mic size={14} aria-hidden="true" /> Wake with “Hey Navi”<small>Keeps the microphone on while this page is open</small></span></label>
            )}
            {micSupported && (
              <div className="navi__learned">
                <label><input type="checkbox" role="switch" checked={focusOn} onChange={() => toggleSetting('navi-focus', setFocusOn, focusOn)} /><span><Mic size={14} aria-hidden="true" /> Follow only my voice<small>{focus.known ? 'Ignores people talking nearby. Only its loudness and pitch are kept, on this computer.' : 'Learns your voice from your first few phrases, then ignores other people.'}</small></span></label>
                {focus.known && <button type="button" onClick={focus.forget}>Retrain</button>}
              </div>
            )}
            <label><input type="checkbox" role="switch" checked={side === 'left'} onChange={() => { const next = side === 'right' ? 'left' : 'right'; setSide(next); stored.set('navi-side', next); }} /><span><ArrowLeftRight size={14} aria-hidden="true" /> Dock on the left<small>Keeps the form clear</small></span></label>
            {apiRef.current.report && (
              <label><input type="checkbox" role="switch" checked={share === '1'} onChange={() => { const next = share === '1' ? '0' : '1'; setShare(next); stored.set('navi-share', next); }} /><span>Help improve Navi<small>Sends phrases it didn’t understand. No names or emails. Deleted after 90 days.</small></span></label>
            )}
            <div className="navi__learned">
              <span>Learned on this computer<small>{learnedCount ? `${learnedCount} names and corrections. Nothing leaves your browser.` : 'Nothing yet. It remembers names you save and fixes you make.'}</small></span>
              {learnedCount > 0 && <button type="button" onClick={() => remember(forgetMemory())}>Forget</button>}
            </div>
            {speech.supported && speech.voices.length > 1 && (
              <label className="navi__voice-pick">
                <span>Voice<small>One calm voice, used for every reply</small></span>
                <select value={speech.voiceName} onChange={(event) => { speech.setVoiceName(event.target.value); speech.speak('This is how I sound.'); }} aria-label="Navi's voice">
                  <option value="">Automatic</option>
                  {speech.voices.map((option) => <option key={option.name} value={option.name}>{option.name}</option>)}
                </select>
              </label>
            )}
          </div>
        )}
      </header>

      {apiRef.current.report && share === '' && (
        <div className="navi__consent" role="group" aria-label="Help improve Navi">
          <p><strong>Help Navi improve?</strong> It can send the phrases it didn’t understand (the words only, never your name or email) so they can be taught to it. Deleted after 90 days.</p>
          <div>
            <button type="button" onClick={() => { setShare('1'); stored.set('navi-share', '1'); }}>Yes, share them</button>
            <button type="button" onClick={() => { setShare('0'); stored.set('navi-share', '0'); }}>No thanks</button>
          </div>
        </div>
      )}

      <div className="navi__log" ref={logRef} onScroll={onLogScroll} role="log" aria-live="polite" aria-relevant="additions">
        {messages.map((message, index) => {
          const next = messages[index + 1];
          const endOfGroup = !next || next.from !== message.from || next.kind === 'note';
          if (message.kind === 'note') return <p key={message.id} className="navi__note-msg">{message.text}</p>;
          if (message.kind === 'card') {
            return (
              <div key={message.id} className="navi__card">
                <div className="navi__card-title"><CalendarCheck size={15} aria-hidden="true" />{message.card.title}</div>
                <dl>
                  {message.card.rows.map(([label, value]) => (
                    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                  ))}
                </dl>
              </div>
            );
          }
          return (
            <div key={message.id} className={`navi__row navi__row--${message.from}${endOfGroup ? ' is-last' : ''}`}>
              <p className={`navi__msg navi__msg--${message.from}`}>
                {message.spoken && message.from === 'user' && <Mic size={12} className="navi__heard" aria-label="Spoken" />}
                {message.text}
              </p>
              {endOfGroup && <time dateTime={message.at.toISOString()}>{timeLabel(message.at)}</time>}
            </div>
          );
        })}
        {live && <div className="navi__row navi__row--user"><p className="navi__msg navi__msg--user navi__msg--interim">{live}</p></div>}
        {busy && <div className="navi__row navi__row--bot"><p className="navi__msg navi__msg--bot navi__typing" aria-hidden="true"><i /><i /><i /></p></div>}
      </div>

      {chips.length > 0 && !busy && (
        <div className="navi__chips" role="group" aria-label="Quick replies">
          {chips.map((chip) => <button key={chip} type="button" onClick={() => send(chip)}>{chip}</button>)}
        </div>
      )}

      <form className="navi__composer" onSubmit={(event) => { event.preventDefault(); send(draft); }}>
        {micSupported && (
          <button type="button" className={`navi__mic${voice ? ' is-live' : ''}`} onClick={() => (voice ? leaveVoice() : enterVoice())} aria-pressed={voice} aria-label={voice ? 'Stop voice mode' : 'Talk to Navi'} title={voice ? 'Stop voice mode' : 'Talk to Navi'}>
            {voice ? <MicOff size={18} /> : <Mic size={18} />}
          </button>
        )}
        <input
          ref={inputRef}
          value={draft}
          onChange={(event) => { if (!draft) speech.cancel(); setDraft(event.target.value); }}
          placeholder="Tell Navi what you need"
          aria-label="Message for Navi"
          autoComplete="off"
          disabled={busy}
        />
        <button type="submit" className="navi__send" disabled={busy || !draft.trim()} aria-label="Send"><SendHorizontal size={18} /></button>
      </form>
      <p className="navi__footnote">
        {micSupported
          ? 'Say “Hey Navi” any time, or “hide” to put me away (Alt+N brings me back). Voice uses your browser’s speech service. Nothing is saved until you say yes.'
          : 'Voice isn’t available in this browser, so type instead. Nothing is saved until you say yes.'}
      </p>
    </section>
  );
}
