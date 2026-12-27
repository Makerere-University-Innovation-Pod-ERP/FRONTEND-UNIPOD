/*
 * Voice helpers for the training assistant: making replies sound natural when read aloud, spotting the
 * "Hey Navi" wake phrase, and recognising the few commands that control the call itself.
 */

const NAME = '(?:navi|navy|nevi|navie|navvy|nawi|naavi|nabi|knavi|nari|neve|nave[ey])';
const GREETING = '(?:hey|hi|hello|okay|ok|yo|hay|hei|oh)';
const WAKE_ANYWHERE = new RegExp(`\\b${GREETING}[\\s,.!-]+${NAME}\\b[\\s,.!?:-]*`, 'i');
const WAKE_AT_START = new RegExp(`^\\s*${NAME}\\b[\\s,.!?:-]*`, 'i');

/** "hey navi add an availability" -> { woke: true, rest: 'add an availability' } */
export function matchWake(transcript) {
  const text = String(transcript ?? '');
  const anywhere = text.match(WAKE_ANYWHERE);
  if (anywhere) return { woke: true, rest: text.slice(anywhere.index + anywhere[0].length).trim() };
  const start = text.match(WAKE_AT_START);
  if (start) return { woke: true, rest: text.slice(start[0].length).trim() };
  return { woke: false, rest: '' };
}

const END_CALL = /^\s*(?:(?:ok|okay|alright|right|thanks?|thank you)[\s,]+)*(?:stop listening|hang up|end (?:the )?call|goodbye|good bye|bye(?: bye)?|that'?s all(?: for now)?|i'?m done|that'?s it|go to sleep|dismiss|talk later)\b/i;
const REPEAT = /^\s*(?:please\s+)?(?:repeat(?: that| it)?|say (?:that |it )?again|come again|pardon(?: me)?|sorry\??|what did you say|what was that|i didn'?t (?:hear|catch) (?:that|you))\s*[.?!]*\s*$/i;

const HIDE = /^\s*(?:(?:please|ok|okay|alright|navi|hey navi)[\s,]+)*(?:hide|go away|disappear|vanish|minimi[sz]e|dismiss|get lost)(?:\s+(?:yourself|navi|now|please|the (?:assistant|chat|panel|bot)|it|for now))*\s*[.!]*\s*$/i;

const POLITE_LEAD = '(?:(?:ok|okay|alright|right|thanks?|thank you(?: very much| so much)?|great|perfect|cool|nice|good|that\\\'?s all|i\\\'?m done)[\\s,.!]+)*(?:navi[\\s,]+)?(?:(?:you can|you may|please|now|go ahead and)[\\s,]+)*';
const POLITE_TAIL = '(?:\\s+(?:now|please|yourself|navi|for now|listening|the chat|it))*(?:[\\s,]+(?:thanks?|thank you))?\\s*[.!]*\\s*$';
const POLITE_HIDE = new RegExp(`^\\s*${POLITE_LEAD}(?:hide|leave|go away|disappear|vanish|minimi[sz]e|rest|sleep)${POLITE_TAIL}`, 'i');
const POLITE_STOP = new RegExp(`^\\s*${POLITE_LEAD}(?:stop(?: listening)?|be quiet|that'?s enough)${POLITE_TAIL}`, 'i');

/** Commands aimed at the call or the panel rather than the form: 'end' | 'repeat' | 'hide' | null. */
export function voiceCommand(text) {
  const t = String(text ?? '').trim();
  if (HIDE.test(t) || POLITE_HIDE.test(t)) return 'hide';
  // any short, polite sign-off that names a way out: "okay thanks, you can go now", "we're done, leave"
  if (t.split(/\s+/).length <= 10 && /\b(?:thanks?|thank you|you can|we'?re done|that'?s all|i'?m done)\b/i.test(t)) {
    if (/\b(?:hide|leave|go away|go now|go on|disappear|vanish|go to sleep|rest now)\b/i.test(t)) return 'hide';
    if (/\b(?:stop|enough|quiet|end)\b/i.test(t) && !/\b(?:add|remove|change|set|make|from|to)\b/i.test(t)) return 'end';
  }
  if (POLITE_STOP.test(t)) return 'end';
  if (END_CALL.test(t)) return 'end';
  if (REPEAT.test(t)) return 'repeat';
  return null;
}

const speakTime = (hours, minutes) => {
  if (hours === 0 && minutes === 0) return 'midnight';
  if (hours === 12 && minutes === 0) return 'noon';
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const h = hours % 12 === 0 ? 12 : hours % 12;
  return minutes === 0 ? `${h} ${suffix}` : `${h}:${String(minutes).padStart(2, '0')} ${suffix}`;
};

/** Rewrites a chat line the way a person would say it: "09:00–13:00" -> "9 AM to 1 PM". */
export function forSpeech(text) {
  return String(text ?? '')
    .replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, (_, h, m) => speakTime(Number(h), Number(m)))
    .replace(/(\d{4})-(\d{2})-(\d{2})/g, (_, y, m, d) => new Date(Date.UTC(+y, +m - 1, +d))
      .toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }))
    .replace(/\s*[–—]\s*(?=\d|noon|midnight)/g, ' to ')
    .replace(/\s*—\s*/g, ', ')
    .replace(/\s·\s/g, ', ')
    .replace(/^(\d)\.\s+/gm, 'Option $1: ')
    .replace(/\bDr\./g, 'Doctor')
    .replace(/\bMr\./g, 'Mister')
    .replace(/\bMrs\./g, 'Missus')
    .replace(/\bProf\./g, 'Professor')
    .replace(/[“”"]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Sentences that only coach ("You can say…", "For example…") are for the eye, not the ear. */
const COACHING = /^(?:you can|you could|you may|say |for example|for instance|e\.g\.|try saying|just say|or say|tip:)/i;

/**
 * What Navi says aloud: the short version. "Got it: Sarah, Mondays, 9–1." becomes "Got it.", coaching and
 * asides are dropped, and at most two sentences are spoken, always keeping the question being asked. The full
 * text stays on screen.
 */
export function briefly(text) {
  const sentences = String(text ?? '')
    .replace(/\b(Dr|Mr|Mrs|Prof)\./g, '$1')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\bGot it:[^.?!]*[.?!]/gi, 'Got it.')
    .split(/(?<=[.?!])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence && !COACHING.test(sentence));
  if (sentences.length <= 2) return sentences.join(' ');
  const question = [...sentences].reverse().find((sentence) => sentence.endsWith('?')) ?? sentences[sentences.length - 1];
  const lead = sentences[0] === question ? '' : sentences[0];
  return [/^(?:got it|okay|done|added|saved)\b/i.test(lead) ? lead : '', question].filter(Boolean).join(' ');
}

const wordsOf = (text) => String(text ?? '').toLowerCase().match(/[a-z0-9']+/g) ?? [];

/**
 * True when what the microphone heard is mostly Navi's own voice coming back through the speakers, so it
 * should not be mistaken for the officer talking (or for an interruption).
 */
export function looksLikeEcho(heard, spoken) {
  const said = wordsOf(heard);
  if (said.length < 2) return false;
  const known = new Set(wordsOf(spoken));
  const shared = said.filter((word) => known.has(word)).length;
  return shared / said.length >= 0.6;
}
