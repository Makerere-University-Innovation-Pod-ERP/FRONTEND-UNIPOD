import { describe, expect, it } from 'vitest';
import { emptyProfile, isKnown, judge, learn, pitchOf, summarise } from './voiceFocus';

const tone = (hz, rate = 48000, n = 2048, amp = 0.3) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / rate));
const frames = (n, rms, pitch) => Array.from({ length: n }, () => ({ rms, pitch }));
const owner = () => [1, 2, 3].reduce((p) => learn(p, summarise(frames(10, 0.1, 120))), emptyProfile());

describe('voiceFocus', () => {
  it('reads the pitch of a voiced frame', () => {
    expect(pitchOf(tone(120), 48000)).toBeGreaterThan(115);
    expect(pitchOf(tone(120), 48000)).toBeLessThan(125);
    expect(pitchOf(tone(220), 48000)).toBeGreaterThan(210);
    expect(pitchOf(new Float32Array(2048), 48000)).toBeNull();
  });

  it('lets everyone through until the voice is known', () => {
    const profile = learn(emptyProfile(), summarise(frames(10, 0.1, 120)));
    expect(isKnown(profile)).toBe(false);
    expect(judge(summarise(frames(10, 0.01, 260)), profile).ok).toBe(true);
  });

  it('keeps the officer and ignores a fainter voice and a differently pitched one', () => {
    const profile = owner();
    expect(isKnown(profile)).toBe(true);
    expect(judge(summarise(frames(8, 0.09, 125)), profile)).toEqual({ ok: true, reason: 'match' });
    expect(judge(summarise(frames(8, 0.03, 120)), profile)).toEqual({ ok: false, reason: 'faint' });
    expect(judge(summarise(frames(8, 0.1, 210)), profile)).toEqual({ ok: false, reason: 'other-voice' });
  });

  it('does not reject on pitch when none could be read', () => {
    expect(judge(summarise(frames(8, 0.1, null)), owner()).ok).toBe(true);
  });

  it('drifts slowly with the officer rather than jumping', () => {
    const next = learn(owner(), summarise(frames(10, 0.1, 140)));
    expect(next.pitch).toBeGreaterThan(120);
    expect(next.pitch).toBeLessThan(130);
  });
});
