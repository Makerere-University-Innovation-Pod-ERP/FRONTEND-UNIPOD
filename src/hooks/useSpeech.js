import { useCallback, useEffect, useRef, useState } from 'react';
import { forSpeech } from '@/lib/assistantVoice';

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

/**
 * One always-on, continuous listener. It never stops between phrases (no restart gap that swallows the first
 * words) and it does not wait for the browser to finalise: a short pause after you stop talking is enough.
 *
 *   onInterim(text)    the words heard so far in the current phrase, live ('' when the phrase is handed on)
 *   onUtterance(text)  a finished phrase
 *   onError(message)   the microphone is blocked / missing
 *
 * It keeps itself alive across the browser's own session limits. Audio goes to the browser's speech service
 * for as long as `enabled` is true.
 */
export function useEar({ enabled, lang = 'en-GB', endpointMs = 650, onInterim, onUtterance, onError }) {
  const [active, setActive] = useState(false);
  const handlers = useRef({});
  handlers.current = { onInterim, onUtterance, onError };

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
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        clearTimeout(endpoint);
        let waiting = null;
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0].transcript.trim();
          if (!text) continue;
          const fresh = remainder(text, handled.get(i));
          if (result.isFinal) {
            if (fresh) handlers.current.onUtterance?.(fresh);
            handled.set(i, text);
            handlers.current.onInterim?.('');
          } else if (fresh) {
            handlers.current.onInterim?.(fresh);
            waiting = { index: i, text, fresh };
          }
        }
        if (waiting) {
          endpoint = setTimeout(() => {
            handled.set(waiting.index, waiting.text);
            handlers.current.onInterim?.('');
            handlers.current.onUtterance?.(waiting.fresh);
          }, endpointMs);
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
