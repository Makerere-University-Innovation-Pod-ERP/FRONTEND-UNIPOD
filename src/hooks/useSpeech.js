import { useCallback, useEffect, useRef, useState } from 'react';
import { forSpeech } from '@/lib/assistantVoice';
import { isKnown, judge, learn, pitchOf, rmsOf, summarise } from '@/lib/voiceFocus';

const recognitionClass = () => (typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null);

const ERROR_TEXT = {
  'not-allowed': 'Microphone access is blocked. Allow it in the browser address bar, then try again.',
  'service-not-allowed': 'Microphone access is blocked. Allow it in the browser address bar, then try again.',
  'audio-capture': 'No microphone was found.',
  network: 'Voice recognition needs an internet connection.',
};
const BLOCKED = new Set(['not-allowed', 'service-not-allowed']);

export const speechRecognitionSupported = () => Boolean(recognitionClass());

const storage = {
  get: (key) => { try { return window.localStorage.getItem(key) ?? ''; } catch { return ''; } },
  set: (key, value) => { try { window.localStorage.setItem(key, value); } catch { /* storage unavailable */ } },
};

/* ------------------------------------------------------------------ listening */

/** What is new in `text` once the already-handled `done` prefix is removed. */
const remainder = (text, done) => {
  if (!done) return text;
  return text.toLowerCase().startsWith(done.toLowerCase()) ? text.slice(done.length).trim() : text;
};

/** Words that mean the sentence is not finished ("…from", "…and"): wait a little longer before handing it on. */
const HANGING = /\b(?:and|to|from|at|on|until|till|for|the|a|an|with|every|starting|next|this|then|or|by|between|of|in|is|it's|add|move|change)$/i;
/** A bare hour ("…at nine") is often followed by minutes or am/pm. */
const BARE_HOUR = /\b(?:at|from|to|until|till|by|and)\s+(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d{1,2})$/i;
const holdFor = (text, base) => (HANGING.test(text) ? base + 650 : BARE_HOUR.test(text) ? base + 350 : base);

/**
 * One always-on, continuous listener. It never stops between phrases (no restart gap that swallows the first
 * words) and it does not wait for the browser to finalise: a short pause after you stop talking is enough.
 *
 *   onInterim(text)    the words heard so far in the current phrase, live ('' when the phrase is handed on)
 *   onUtterance(text, alternatives)  a finished phrase, with the browser's other readings of it (best first)
 *   hints              names and words worth listening for (used where the browser supports it)
 *   onError(message)   the microphone is blocked / missing
 *
 * It keeps itself alive across the browser's own session limits. Audio goes to the browser's speech service
 * for as long as `enabled` is true.
 */
export function useEar({ enabled, lang = 'en-GB', endpointMs = 650, hints = [], onInterim, onUtterance, onError }) {
  const [active, setActive] = useState(false);
  const handlers = useRef({});
  handlers.current = { onInterim, onUtterance, onError };
  const hintRef = useRef(hints);
  hintRef.current = hints;

  useEffect(() => {
    const Recognition = recognitionClass();
    if (!enabled || !Recognition) return undefined;
    let stopped = false;
    let recognition = null;
    let restart = null;
    let endpoint = null;
    const handled = new Map(); // result index -> text already handed on

    const begin = () => {
      if (stopped) return;
      handled.clear();
      recognition = new Recognition();
      recognition.lang = lang;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;
      try { // bias the browser towards the saved instructors' names where it can
        const Phrase = window.SpeechRecognitionPhrase;
        if (Phrase && 'phrases' in recognition && hintRef.current.length) {
          recognition.phrases = hintRef.current.slice(0, 40).map((phrase) => new Phrase(phrase, 5));
        }
      } catch { /* not supported: carry on without */ }

      recognition.onresult = (event) => {
        clearTimeout(endpoint);
        let waiting = null;
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0].transcript.trim();
          if (!text) continue;
          const others = [];
          for (let k = 1; k < result.length; k += 1) {
            const alt = result[k].transcript.trim();
            if (alt && alt !== text) others.push(alt);
          }
          const fresh = remainder(text, handled.get(i));
          if (result.isFinal) {
            if (fresh) handlers.current.onUtterance?.(fresh, others.map((alt) => remainder(alt, handled.get(i))));
            handled.set(i, text);
            handlers.current.onInterim?.('');
          } else if (fresh) {
            handlers.current.onInterim?.(fresh);
            waiting = { index: i, text, fresh, others: others.map((alt) => remainder(alt, handled.get(i))) };
          }
        }
        if (waiting) {
          endpoint = setTimeout(() => {
            handled.set(waiting.index, waiting.text);
            handlers.current.onInterim?.('');
            handlers.current.onUtterance?.(waiting.fresh, waiting.others);
          }, holdFor(waiting.fresh, endpointMs));
        }
      };
      recognition.onerror = (event) => {
        if (BLOCKED.has(event.error) || event.error === 'audio-capture') {
          stopped = true;
          handlers.current.onError?.(ERROR_TEXT[event.error]);
        }
      };
      recognition.onend = () => {
        clearTimeout(endpoint);
        setActive(false);
        if (!stopped) restart = setTimeout(begin, 120);
      };
      try {
        recognition.start();
        setActive(true);
      } catch {
        restart = setTimeout(begin, 800);
      }
    };
    begin();

    return () => {
      stopped = true;
      clearTimeout(restart);
      clearTimeout(endpoint);
      recognition?.abort();
      setActive(false);
    };
  }, [enabled, lang, endpointMs]);

  return { active };
}

/* ------------------------------------------------------------------ one voice */

const PROFILE_KEY = 'navi-voiceprint';
const loadProfile = () => { try { return JSON.parse(storage.get(PROFILE_KEY) || 'null'); } catch { return null; } };

/**
 * Listens to the microphone a second time, only to tell the officer's voice from others in the room: how loud
 * it is and its pitch (see lib/voiceFocus). The first phrases teach it whose voice to follow; after that,
 * fainter or differently pitched speech is ignored. Nothing but those two numbers is kept, on this device.
 * If the microphone cannot be shared, it quietly does nothing and every phrase is accepted.
 *
 *   peek()    would the phrase being spoken right now pass?  (does not use it up)
 *   screen()  the phrase just finished: { ok, reason }; an accepted one also teaches the profile
 *   forget()  start learning a new voice
 */
export function useVoiceFocus({ enabled, isBusy }) {
  const [known, setKnown] = useState(() => isKnown(loadProfile()));
  const profile = useRef(loadProfile());
  const frames = useRef([]);
  const lastTake = useRef(0);
  const live = useRef(false);
  const busy = useRef(isBusy);
  busy.current = isBusy;

  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return undefined;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return undefined;
    let stopped = false;
    let stream = null;
    let context = null;
    let timer = null;
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } })
      .then((media) => {
        if (stopped) { media.getTracks().forEach((track) => track.stop()); return; }
        stream = media;
        context = new AudioContextClass();
        const analyser = context.createAnalyser();
        analyser.fftSize = 2048;
        context.createMediaStreamSource(media).connect(analyser);
        const buffer = new Float32Array(analyser.fftSize);
        let floor = 0.01;
        live.current = true;
        timer = setInterval(() => {
          analyser.getFloatTimeDomainData(buffer);
          const rms = rmsOf(buffer);
          if (rms < floor * 1.5) floor = floor * 0.95 + rms * 0.05;
          if (busy.current?.() || rms < Math.max(0.012, floor * 2.5)) return; // Navi's own voice, or silence
          const now = Date.now();
          frames.current.push({ at: now, rms, pitch: pitchOf(buffer, context.sampleRate) });
          while (frames.current.length && frames.current[0].at < now - 8000) frames.current.shift();
        }, 50);
      })
      .catch(() => { live.current = false; });
    return () => {
      stopped = true;
      live.current = false;
      clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
      context?.close?.().catch(() => {});
      frames.current = [];
    };
  }, [enabled]);

  const recent = () => frames.current.filter((frame) => frame.at > Math.max(lastTake.current, Date.now() - 6000));

  const verdict = (stats) => (live.current ? judge(stats, profile.current) : { ok: true, reason: 'off' });

  const peek = useCallback(() => verdict(summarise(recent())), []); // eslint-disable-line react-hooks/exhaustive-deps

  const screen = useCallback(() => {
    const stats = summarise(recent());
    lastTake.current = Date.now();
    frames.current = [];
    const result = verdict(stats);
    if (live.current && result.ok) {
      profile.current = learn(profile.current, stats);
      storage.set(PROFILE_KEY, JSON.stringify(profile.current));
      setKnown(isKnown(profile.current));
    }
    return result;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const forget = useCallback(() => {
    profile.current = null;
    storage.set(PROFILE_KEY, '');
    setKnown(false);
  }, []);

  return { known, peek, screen, forget };
}

/* ------------------------------------------------------------------ speaking */

const englishVoices = () => window.speechSynthesis.getVoices().filter((voice) => /^en[-_]/i.test(voice.lang));

/** Local voices answer instantly; British/African English suits the audience; the rest is taste. */
function rankVoice(voice) {
  let score = 0;
  if (voice.localService) score += 4;
  if (/^en[-_]GB/i.test(voice.lang)) score += 3;
  else if (/^en[-_](UG|KE|TZ|ZA|NG|IE|AU)/i.test(voice.lang)) score += 2;
  else if (/^en[-_]US/i.test(voice.lang)) score += 1;
  if (/female|hazel|sonia|libby|susan|serena|samantha|zira|aria|jenny/i.test(voice.name)) score += 1.5;
  if (/natural|neural/i.test(voice.name)) score += 1;
  return score;
}

const bestVoice = (preferred) => {
  const list = englishVoices();
  return list.find((voice) => voice.name === preferred) ?? [...list].sort((a, b) => rankVoice(b) - rankVoice(a))[0] ?? null;
};

/**
 * Speaks one reply at a time in ONE chosen voice. Browsers load their voice list late, so the first words
 * wait for it (briefly) instead of coming out in a different default voice. A new reply replaces the old
 * one, so two voices can never overlap.
 */
export function useSpeechOutput() {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [speaking, setSpeaking] = useState(false);
  const [voices, setVoices] = useState([]);
  const [voiceName, setVoiceNameState] = useState(() => storage.get('navi-voice-name'));
  const speakingRef = useRef(false);
  const voiceRef = useRef(voiceName);
  const ticket = useRef(0);
  const last = useRef({ text: '', at: 0 });
  const ready = useRef(false);

  useEffect(() => {
    if (!supported) return undefined;
    const refresh = () => setVoices(englishVoices().map((voice) => ({ name: voice.name, lang: voice.lang })));
    refresh();
    window.speechSynthesis.addEventListener?.('voiceschanged', refresh);
    return () => window.speechSynthesis?.removeEventListener?.('voiceschanged', refresh);
  }, [supported]);

  const voicesReady = useCallback(() => {
    if (ready.current || englishVoices().length > 0) { ready.current = true; return Promise.resolve(); }
    return new Promise((resolve) => {
      const done = () => { ready.current = true; window.speechSynthesis.removeEventListener?.('voiceschanged', done); resolve(); };
      window.speechSynthesis.addEventListener?.('voiceschanged', done);
      setTimeout(done, 900);
    });
  }, []);

  const cancel = useCallback(() => {
    ticket.current += 1;
    window.speechSynthesis?.cancel();
    speakingRef.current = false;
    setSpeaking(false);
  }, []);

  const speak = useCallback(async (text) => {
    const line = forSpeech(text);
    if (!supported || !line) return;
    const mine = ticket.current + 1;
    ticket.current = mine;
    await voicesReady();
    if (ticket.current !== mine) return; // replaced or cancelled while the voices loaded
    window.speechSynthesis.cancel();
    await new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(line);
      const voice = bestVoice(voiceRef.current);
      utterance.lang = voice?.lang ?? 'en-GB';
      if (voice) utterance.voice = voice;
      utterance.rate = 0.97;
      utterance.pitch = 1;
      utterance.volume = 1;
      last.current = { text: line, at: Date.now() };
      utterance.onstart = () => { if (ticket.current === mine) { speakingRef.current = true; setSpeaking(true); } };
      const done = () => {
        if (ticket.current === mine) {
          speakingRef.current = false;
          setSpeaking(false);
          last.current.at = Date.now();
        }
        resolve();
      };
      utterance.onend = done;
      utterance.onerror = done;
      speakingRef.current = true;
      setSpeaking(true);
      window.speechSynthesis.speak(utterance);
    });
  }, [supported, voicesReady]);

  const setVoiceName = useCallback((name) => {
    voiceRef.current = name;
    setVoiceNameState(name);
    storage.set('navi-voice-name', name);
  }, []);

  useEffect(() => cancel, [cancel]);

  return {
    supported,
    speaking,
    speak,
    cancel,
    voices,
    voiceName,
    setVoiceName,
    isSpeaking: () => speakingRef.current,
    /** What Navi last said, and whether it was just now: used to tell an echo from the officer. */
    spoken: () => last.current.text,
    recentlySpoke: () => speakingRef.current || Date.now() - last.current.at < 900,
  };
}
