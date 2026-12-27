import { describe, expect, it } from 'vitest';
import { briefly, forSpeech, looksLikeEcho, matchWake, voiceCommand } from './assistantVoice';

describe('matchWake', () => {
  it('hears the wake phrase and keeps whatever follows it', () => {
    expect(matchWake('hey navi')).toEqual({ woke: true, rest: '' });
    expect(matchWake('Hey Navi, I want to add an availability')).toEqual({ woke: true, rest: 'I want to add an availability' });
    expect(matchWake('ok navy reschedule Mukasa')).toEqual({ woke: true, rest: 'reschedule Mukasa' });
    expect(matchWake('navi add John')).toEqual({ woke: true, rest: 'add John' });
  });
  it('ignores ordinary speech that merely sounds similar', () => {
    expect(matchWake('the navy ship docked')).toEqual({ woke: false, rest: '' });
    expect(matchWake('we need to add an availability')).toEqual({ woke: false, rest: '' });
  });
});

describe('voiceCommand', () => {
  it('recognises ending the call and repeating', () => {
    for (const end of ['stop listening', 'hang up', 'End the call', 'okay goodbye', 'thanks, that is all'.replace('that is', "that's"), "I'm done"]) {
      expect(voiceCommand(end)).toBe('end');
    }
    for (const again of ['repeat that', 'say that again', 'pardon', 'what was that?']) expect(voiceCommand(again)).toBe('repeat');
  });
  it('recognises hiding the assistant', () => {
    for (const hide of ['hide', 'Hide.', 'hide yourself', 'please hide', 'ok navi hide', 'go away', 'minimise', 'disappear for now']) {
      expect(voiceCommand(hide)).toBe('hide');
    }
    expect(voiceCommand('hide the end date')).toBeNull();
  });
  it('leaves everything else for the form', () => {
    expect(voiceCommand('add an availability')).toBeNull();
    expect(voiceCommand('Tuesday')).toBeNull();
    expect(voiceCommand('repeat the details')).toBeNull();
  });
});

describe('forSpeech', () => {
  it('says times, ranges and dates the way a person would', () => {
    expect(forSpeech('Dr. Mukasa — every Monday, 09:00–13:00, from Mon 4 Jan 2027 with no end date.'))
      .toBe('Doctor Mukasa, every Monday, 9 AM to 1 PM, from Mon 4 Jan 2027 with no end date.');
    expect(forSpeech('14:30')).toBe('2:30 PM');
    expect(forSpeech('12:00')).toBe('noon');
    expect(forSpeech('starting 2027-02-03')).toBe('starting 3 February 2027');
  });
  it('reads list options and drops decoration', () => {
    expect(forSpeech('1. Sarah Nakato · Tue 14:00–16:00')).toBe('Option 1: Sarah Nakato, Tue 2 PM to 4 PM');
    expect(forSpeech('Say “yes” to confirm')).toBe('Say yes to confirm');
  });
});

describe('looksLikeEcho', () => {
  const spoken = 'Which day of the week is Sarah Nakato available? You can name several, like Monday and Wednesday.';
  it('spots Navi hearing itself', () => {
    expect(looksLikeEcho('which day of the week is Sarah', spoken)).toBe(true);
    expect(looksLikeEcho('you can name several like Monday', spoken)).toBe(true);
  });
  it('lets real answers and interruptions through', () => {
    expect(looksLikeEcho('Tuesday', spoken)).toBe(false);
    expect(looksLikeEcho('Tuesdays from nine to one', spoken)).toBe(false);
    expect(looksLikeEcho('no wait change the instructor', spoken)).toBe(false);
  });

  it('understands polite ways of sending Navi away', () => {
    for (const phrase of ['thank you, you can now hide', 'thanks you can leave', 'ok thank you, you can stop', 'you can go away now', 'hide, thank you']) {
      expect(['hide', 'end']).toContain(voiceCommand(phrase));
    }
    expect(voiceCommand('thank you, you can now hide')).toBe('hide');
    expect(voiceCommand('thank you you can now stop')).toBe('end');
    expect(voiceCommand('okay thanks, you can go now')).toBe('hide');
    expect(voiceCommand('add Mary on Monday')).toBe(null);
    expect(voiceCommand('thanks, set it to start at 9')).toBe(null);
  });
});

describe('briefly', () => {
  it('keeps just the question and drops coaching', () => {
    expect(briefly('Which day of the week is Sarah available? You can name several, like Monday and Wednesday.')).toBe('Which day of the week is Sarah available?');
    expect(briefly('From which date? Say “today”, “next Monday” or a date.')).toBe('From which date? Say “today”, “next Monday” or a date.'.split('? ')[0] + '?');
  });
  it('turns the acknowledgement into "Got it."', () => {
    expect(briefly('Got it: Sarah Nakato, Mondays, 09:00–13:00. What time does Sarah become available?')).toBe('Got it. What time does Sarah become available?');
  });
  it('never speaks more than two sentences and keeps the question', () => {
    expect(briefly('Got it: Sarah. Mondays noted. That clashes with something. Which day instead?')).toBe('Got it. Which day instead?');
    expect(briefly('Sorry, I didn’t catch that. Until what time?')).toBe('Sorry, I didn’t catch that. Until what time?');
  });
  it('drops parentheses', () => {
    expect(briefly('And until what time? (starting 09:00)')).toBe('And until what time?');
  });
});
