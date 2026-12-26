import { describe, expect, it } from 'vitest';
import { initialState, respond } from './assistantDialog';
import { emptyMemory, learnAlias, learnName, resolveName } from './assistantMemory';

describe('assistantMemory', () => {
  it('remembers a correction and applies it next time', () => {
    const memory = learnAlias(emptyMemory(), 'Peta', 'Peter');
    expect(resolveName('Peta', memory)).toBe('Peter');
    expect(resolveName('peta', memory)).toBe('Peter');
  });

  it('does not treat a different person as a mishearing', () => {
    expect(learnAlias(emptyMemory(), 'Sarah', 'Joseph').aliases).toEqual({});
  });

  it('fixes the spelling of a name learned before, including a one-letter slip', () => {
    const memory = learnName(emptyMemory(), 'Nakato Sarah');
    expect(resolveName('nakato sarah', memory)).toBe('Nakato Sarah');
    expect(resolveName('Nakato Sarag', memory)).toBe('Nakato Sarah');
  });

  it('leaves names alone when nothing matches, and never merges with a saved near-duplicate', () => {
    const memory = learnName(emptyMemory(), 'Peter');
    expect(resolveName('Mary Namutebi', memory)).toBe('Mary Namutebi');
    expect(resolveName('Pete', learnName(emptyMemory(), 'Peter'), ['Peter'])).toBe('Pete');
  });

  it('uses a remembered correction inside the conversation and flags new corrections to learn', () => {
    const ctx = { windows: [], today: '2026-12-26', memory: learnAlias(emptyMemory(), 'Peta', 'Peter') };
    let turn = respond(initialState(), 'I want to add an availability', ctx);
    turn = respond(turn.state, 'Peta', ctx);
    expect(turn.state.slots.facilitator).toBe('Peter');

    const plain = { windows: [], today: '2026-12-26', memory: emptyMemory() };
    let first = respond(initialState(), 'I want to add an availability', plain);
    first = respond(first.state, 'Peta', plain);
    expect(first.state.slots.facilitator).toBe('Peta');
    const fixed = respond(first.state, 'I said Peter', plain);
    expect(fixed.learn).toEqual({ alias: ['Peta', 'Peter'] });
  });
});
