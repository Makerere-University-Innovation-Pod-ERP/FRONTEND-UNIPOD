/**
 * Keeping Navi on ONE voice.
 *
 * A browser's speech service cannot say who is talking, so Navi listens to the microphone a second way and learns
 * two things about the officer's voice: how loud it arrives (a person across the room is much fainter than the one
 * at the screen) and its pitch. A phrase that is much fainter, or pitched like somebody else, is ignored.
 * Only those two numbers are kept (on this device); never audio.
 */

/** Frames needed before the voice is "known" and other voices start being ignored. */
export const KNOWN_AFTER = 3;
/** Fainter than this share of the officer's usual loudness counts as somebody further away. */
const FAINT_SHARE = 0.45;
/** How far a phrase's pitch may drift from the officer's (in octaves) before it counts as another person. */
const PITCH_TOLERANCE = 0.3;

export function rmsOf(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) sum += samples[i] * samples[i];
  return Math.sqrt(sum / (samples.length || 1));
}

/** Fundamental frequency (Hz) of a voiced frame by normalised autocorrelation, or null when there is no clear pitch. */
export function pitchOf(samples, sampleRate, min = 70, max = 400) {
  const minLag = Math.floor(sampleRate / max);
  const maxLag = Math.min(Math.floor(sampleRate / min), samples.length >> 1);
  const span = samples.length - maxLag;
  if (span < minLag * 2) return null;
  let base = 0;
  for (let i = 0; i < span; i += 2) base += samples[i] * samples[i];
  if (base === 0) return null;
  const scores = new Float32Array(maxLag + 1);
  let best = 0;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let cross = 0;
    let shifted = 0;
    for (let i = 0; i < span; i += 2) {
      cross += samples[i] * samples[i + lag];
      shifted += samples[i + lag] * samples[i + lag];
    }
    const score = cross / Math.sqrt(base * shifted || 1);
    scores[lag] = score;
    if (score > best) best = score;
  }
  if (best < 0.5) return null;
  // the first strong peak, so a voice is not read an octave low
  for (let lag = minLag + 1; lag < maxLag; lag += 1) {
    if (scores[lag] >= best * 0.9 && scores[lag] >= scores[lag - 1] && scores[lag] >= scores[lag + 1]) return sampleRate / lag;
  }
  return null;
}

const median = (values) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[sorted.length >> 1];
};

/** One phrase's worth of voiced frames ({ rms, pitch }) boiled down to what is compared. */
export function summarise(frames) {
  const loud = frames.map((f) => f.rms).sort((a, b) => a - b);
  return {
    frames: frames.length,
    level: loud.length ? loud[Math.floor(loud.length * 0.75)] : 0,
    pitch: frames.filter((f) => f.pitch).length >= 3 ? median(frames.filter((f) => f.pitch).map((f) => f.pitch)) : null,
  };
}

export const emptyProfile = () => ({ level: 0, pitch: null, samples: 0 });
export const isKnown = (profile) => Boolean(profile) && profile.samples >= KNOWN_AFTER;

/** Is this phrase the officer's voice? While the voice is still being learned, everything passes. */
export function judge(stats, profile) {
  if (!isKnown(profile)) return { ok: true, reason: 'learning' };
  if (stats.frames < 2) return { ok: false, reason: 'faint' };
  if (stats.level < profile.level * FAINT_SHARE) return { ok: false, reason: 'faint' };
  if (stats.pitch && profile.pitch && Math.abs(Math.log2(stats.pitch / profile.pitch)) > PITCH_TOLERANCE) {
    return { ok: false, reason: 'other-voice' };
  }
  return { ok: true, reason: 'match' };
}

/** Folds an accepted phrase into the profile: a plain average while learning, then a slow drift. */
export function learn(profile, stats) {
  if (stats.frames < 3) return profile;
  const have = profile ?? emptyProfile();
  const weight = have.samples < KNOWN_AFTER ? 1 / (have.samples + 1) : 0.15;
  const mix = (old, fresh) => (old == null || have.samples === 0 ? fresh : fresh == null ? old : old + (fresh - old) * weight);
  return { level: mix(have.level, stats.level), pitch: mix(have.pitch, stats.pitch), samples: have.samples + 1 };
}
