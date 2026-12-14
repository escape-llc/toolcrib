import { describe, it, expect } from 'vitest';
import { getLivingColorVariables, LivingColorThemeSlice } from '../theme/livingColor';
import { TOOLCRIB_SHARED_KEYFRAMES_CSS } from '../theme/animationKeyframes';

describe('Living Color Theme Slice Engine', () => {
  // #1308 A6: living color's timings are closed terms: a unitless multiple of a
  // motion tier, so the loop follows the preset, speed and reduced motion, and
  // the theme's own easing. At the default theme (contract A6: slow is 380ms)
  // the loop still lasts `duration` seconds.
  it.each([6, 8, 20])('generates a duration of %s seconds at the default theme as a multiple of the slow tier', (duration) => {
    const vars = getLivingColorVariables({ enabled: 'on', duration });
    const term = /^calc\(var\(--ai-duration-slow\) \* (\d+(?:\.\d+)?)\)$/.exec(vars['--ai-living-color-duration']);
    expect(term, vars['--ai-living-color-duration']).not.toBeNull();
    // The factor is rounded to 3 decimals, so the product is within half a millisecond.
    expect(Math.abs(Number(term![1]) * 380 - duration * 1000)).toBeLessThan(0.5);
    expect(vars['--ai-living-color-easing']).toBe('var(--ai-easing)');
  });

  it('collapses to a static 0s/linear value when disabled', () => {
    const vars = getLivingColorVariables({ enabled: 'off', duration: 8 });
    expect(vars['--ai-living-color-duration']).toBe('0s');
    expect(vars['--ai-living-color-easing']).toBe('linear');
  });

  it('exports correct ThemeSlice metadata', () => {
    expect(LivingColorThemeSlice.id).toBe('livingColor');
    expect(LivingColorThemeSlice.defaultState.enabled).toBe('on');
    expect(LivingColorThemeSlice.defaultState.duration).toBe(6);
    expect(LivingColorThemeSlice.category).toBe('Layout Primitives');
  });

  it('adds its shared keyframes to the same TOOLCRIB_SHARED_KEYFRAMES_CSS constant SSR relies on', () => {
    expect(TOOLCRIB_SHARED_KEYFRAMES_CSS).toContain('@keyframes ai-color-breathe');
    expect(TOOLCRIB_SHARED_KEYFRAMES_CSS).toContain('@keyframes ai-glow-pulse');
  });
});
