import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SCROLL_REVEAL_PRESETS,
  getRevealSettleDurationMs,
  getStaggerDelayStep,
  parseRootMarginBottomInsetPx,
  resolveScrollRevealPreset,
  shouldRevealImmediately,
} from './motion';

test('resolveScrollRevealPreset applies preset defaults and respects explicit overrides', () => {
  const section = resolveScrollRevealPreset('section');
  assert.deepEqual(section, SCROLL_REVEAL_PRESETS.section);

  const overridden = resolveScrollRevealPreset('card', {
    threshold: 0.2,
    rootMargin: '0px 0px -100px 0px',
  });
  assert.equal(overridden.threshold, 0.2);
  assert.equal(overridden.rootMargin, '0px 0px -100px 0px');
  assert.equal(overridden.durationMs, SCROLL_REVEAL_PRESETS.card.durationMs);
});

test('parseRootMarginBottomInsetPx parses negative pixel bottom margins safely', () => {
  assert.equal(parseRootMarginBottomInsetPx('0px 0px -78px 0px'), 78);
  assert.equal(parseRootMarginBottomInsetPx('-40px'), 40);
  assert.equal(parseRootMarginBottomInsetPx('-24px 0px'), 24);
  assert.equal(parseRootMarginBottomInsetPx('0px 0px 20px 0px'), 0);
  assert.equal(parseRootMarginBottomInsetPx('0px 0px -10% 0px'), 0);
});

test('shouldRevealImmediately mirrors observer trigger threshold and handles scrolled-past nodes', () => {
  assert.equal(
    shouldRevealImmediately({ top: -120, viewportHeight: 900, bottomInsetPx: 78 }),
    true
  );
  assert.equal(shouldRevealImmediately({ top: 750, viewportHeight: 900, bottomInsetPx: 78 }), true);
  assert.equal(
    shouldRevealImmediately({ top: 830, viewportHeight: 900, bottomInsetPx: 78 }),
    false
  );
  assert.equal(
    shouldRevealImmediately({ top: 960, viewportHeight: 900, bottomInsetPx: 78 }),
    false
  );
});

test('getStaggerDelayStep wraps cleanly per row and clamps to maxStep', () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5].map((idx) => getStaggerDelayStep(idx, 3)),
    [0, 1, 2, 0, 1, 2]
  );
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5].map((idx) => getStaggerDelayStep(idx, 4)),
    [0, 1, 2, 3, 0, 1]
  );
  assert.equal(getStaggerDelayStep(5, 8), 4);
  assert.equal(getStaggerDelayStep(-3, 0), 0);
});

test('getRevealSettleDurationMs matches preset duration plus stagger and settle buffer', () => {
  assert.equal(getRevealSettleDurationMs('section', 0), 720 + 120);
  assert.equal(getRevealSettleDurationMs('card', 2), 680 + 2 * 95 + 120);
  assert.equal(getRevealSettleDurationMs('subtle', 4), 640 + 4 * 95 + 120);
});
