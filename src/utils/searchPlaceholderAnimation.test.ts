import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEARCH_PLACEHOLDER_PROMPTS,
  computeNextSearchPlaceholderState,
  getAnimatedSearchTextSlice,
  getSearchPlaceholderPrompts,
} from './searchPlaceholderAnimation';

test('provides non-empty localized prompts for English and Burmese', () => {
  const en = getSearchPlaceholderPrompts('en');
  const my = getSearchPlaceholderPrompts('my');
  assert.ok(en.length >= 4);
  assert.ok(my.length >= 4);
  assert.equal(en, SEARCH_PLACEHOLDER_PROMPTS.en);
  assert.equal(my, SEARCH_PLACEHOLDER_PROMPTS.my);
});

test('slices Myanmar Unicode grapheme characters safely without corrupting code points', () => {
  const sample = ['"မုန့်ဟင်းခါး" ရှာပါ...'];
  const sliced3 = getAnimatedSearchTextSlice(sample, 0, 3);
  assert.equal(sliced3, '"မုန့်');
  assert.equal(getAnimatedSearchTextSlice(sample, 0, 0), '');
  assert.equal(getAnimatedSearchTextSlice(sample, 0, 999), sample[0]);
});

test('transitions smoothly through appearing -> holding -> disappearing -> switching -> next phrase', () => {
  const prompts = ['Hi', 'Bye'];
  let state = { phraseIndex: 0, visibleChars: 0, phase: 'appearing' as const, opacity: 1 };

  let step = computeNextSearchPlaceholderState(state, prompts);
  assert.equal(step.next.phase, 'appearing');
  assert.equal(step.next.visibleChars, 1);

  step = computeNextSearchPlaceholderState(step.next, prompts);
  assert.equal(step.next.phase, 'holding');
  assert.equal(step.next.visibleChars, 2);
  assert.equal(step.next.opacity, 1);

  step = computeNextSearchPlaceholderState(step.next, prompts);
  assert.equal(step.next.phase, 'disappearing');
  assert.ok(step.next.opacity < 1);

  step = computeNextSearchPlaceholderState(step.next, prompts);
  assert.equal(step.next.phase, 'switching');
  assert.equal(step.next.phraseIndex, 1);
  assert.equal(step.next.visibleChars, 0);
  assert.equal(step.next.opacity, 0);

  step = computeNextSearchPlaceholderState(step.next, prompts);
  assert.equal(step.next.phase, 'appearing');
  assert.equal(step.next.phraseIndex, 1);
  assert.equal(step.next.visibleChars, 1);
});
