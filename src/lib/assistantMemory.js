/**
 * What Navi learns while it is used. Everything stays in this browser (localStorage); nothing is sent anywhere.
 *   names    instructors it has saved before, so it hears them correctly next time
 *   aliases  corrections: what it misheard -> what you meant ("peta" -> "Peter")
 */
const KEY = 'navi-memory';
const MAX_NAMES = 200;
const MAX_ALIASES = 200;

export const emptyMemory = () => ({ names: [], aliases: {} });

const norm = (text) => String(text ?? '').toLowerCase().replace(/[^a-z\s'-]/g, '').replace(/\s+/g, ' ').trim();

export function distance(a, b) {
  const x = norm(a);
  const y = norm(b);
  if (x === y) return 0;
  let previous = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= y.length; j += 1) {
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    previous = row;
  }
  return previous[y.length];
}

export function loadMemory() {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? 'null');
    if (raw && Array.isArray(raw.names) && raw.aliases && typeof raw.aliases === 'object') return raw;
  } catch { /* unreadable: start fresh */ }
  return emptyMemory();
}

export function storeMemory(memory) {
  try { window.localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* storage unavailable */ }
}

export function forgetMemory() {
  try { window.localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
  return emptyMemory();
}

/** Remembers an instructor's name (most recent first). Returns the updated memory. */
export function learnName(memory, name) {
  const clean = String(name ?? '').trim();
  if (!clean) return memory;
  const names = [clean, ...memory.names.filter((known) => norm(known) !== norm(clean))].slice(0, MAX_NAMES);
  return { ...memory, names };
}

/** Remembers a correction, but only when the two names are close enough to be a mishearing. */
export function learnAlias(memory, heard, meant) {
  const from = norm(heard);
  const to = String(meant ?? '').trim();
  if (!from || !to || from === norm(to)) return memory;
  if (distance(from, to) > Math.max(2, Math.ceil(to.length * 0.4))) return memory; // a different person, not a mishearing
  const aliases = { ...memory.aliases, [from]: to };
  const keys = Object.keys(aliases);
  if (keys.length > MAX_ALIASES) delete aliases[keys[0]];
  return learnName({ ...memory, aliases }, to);
}

/**
 * Turns what was heard into the name the officer most likely meant:
 * a remembered correction, then the exact spelling of a known name, then a one-letter slip on a name learned before.
 */
export function resolveName(name, memory, knownNames = []) {
  const heard = String(name ?? '').trim();
  if (!heard || !memory) return heard;
  const alias = memory.aliases[norm(heard)];
  if (alias) return alias;
  const exact = [...knownNames, ...memory.names].find((known) => norm(known) === norm(heard));
  if (exact) return exact;
  const learned = memory.names.filter((known) => distance(known, heard) <= (norm(heard).length <= 5 ? 1 : 2));
  return learned.length === 1 && !knownNames.some((known) => norm(known) === norm(learned[0])) ? learned[0] : heard;
}
