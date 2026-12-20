import { describe, it, expect } from 'vitest';
import { getViewportVariables, ViewportThemeSlice, defaultViewportState, VIEWPORT_INSET, VIEWPORT_EDGES } from '../theme/viewport';
import { globalThemeSliceRegistry } from '../theme/slice';
import { ensureThemeSlicesRegistered } from '../theme/registerThemeSlices';

// #1308 step 7, batch 9a: viewport is grouped. The state is ONE group, `inset`, a sum over `auto | manual | none`: `auto` and `manual`
// carry the four insets as bare numbers (rem), `none` carries nothing. Every behavioural assertion of the flat tests is kept.
const inset = (mode: 'auto' | 'manual', top = 0, right = 0, bottom = 0, left = 0) => ({ inset: { mode, top, right, bottom, left } });

describe('ViewportThemeSlice', () => {
  it('is registered and defaults to auto with zero insets', () => {
    ensureThemeSlicesRegistered();
    expect(globalThemeSliceRegistry.getAll().some(s => s.id === 'viewport')).toBe(true);
    expect(defaultViewportState).toEqual({ inset: { mode: 'auto', top: 0, right: 0, bottom: 0, left: 0 } });
  });

  it('auto: platform env() values, top also the title bar', () => {
    const vars = getViewportVariables();
    expect(vars['--ai-viewport-inset-top']).toBe('max(env(titlebar-area-height, 0px), env(safe-area-inset-top, 0px), 0rem)');
    expect(vars['--ai-viewport-inset-right']).toBe('max(env(safe-area-inset-right, 0px), 0rem)');
    expect(vars['--ai-viewport-inset-bottom']).toBe('max(env(safe-area-inset-bottom, 0px), 0rem)');
    expect(vars['--ai-viewport-inset-left']).toBe('max(env(safe-area-inset-left, 0px), 0rem)');
  });

  it('auto: the rem values are a minimum under the env() values', () => {
    const vars = getViewportVariables(inset('auto', 2.5, 0, 0, 1));
    expect(vars['--ai-viewport-inset-top']).toBe('max(env(titlebar-area-height, 0px), env(safe-area-inset-top, 0px), 2.5rem)');
    expect(vars['--ai-viewport-inset-left']).toBe('max(env(safe-area-inset-left, 0px), 1rem)');
  });

  it('manual: only the rem values', () => {
    expect(getViewportVariables(inset('manual', 2.5, 0.25, 1, 0))).toEqual({
      '--ai-viewport-inset-top': '2.5rem',
      '--ai-viewport-inset-right': '0.25rem',
      '--ai-viewport-inset-bottom': '1rem',
      '--ai-viewport-inset-left': '0rem',
    });
  });

  it('none: zero, ignoring the rem values', () => {
    const vars = getViewportVariables({ inset: { mode: 'none', top: 3, right: 3, bottom: 3, left: 3 } } as never);
    expect(Object.values(vars)).toEqual(['0rem', '0rem', '0rem', '0rem']);
  });

  it('clamps negative and non-finite values to 0 in auto and manual', () => {
    const bad = { top: -3, right: NaN, bottom: Infinity, left: undefined as unknown as number };
    const manual = getViewportVariables({ inset: { mode: 'manual', ...bad } } as never);
    expect(Object.values(manual)).toEqual(['0rem', '0rem', '0rem', '0rem']);
    expect(getViewportVariables({ inset: { mode: 'auto', ...bad } } as never)['--ai-viewport-inset-top']).toContain(', 0rem)');
  });

  it('treats a persisted state without a mode as auto', () => {
    const vars = getViewportVariables({ inset: { top: 0 } } as never);
    expect(vars['--ai-viewport-inset-right']).toContain('env(safe-area-inset-right');
  });

  it('declares its derived field map so a partial override emits only the variables it touches', () => {
    // the flat slice listed per field (mode, top, right, bottom, left); the inset is one sum, so its group owns all four variables
    expect([...(ViewportThemeSlice.ownedVars?.inset ?? [])].sort()).toEqual([
      '--ai-viewport-inset-bottom', '--ai-viewport-inset-left', '--ai-viewport-inset-right', '--ai-viewport-inset-top',
    ]);
    expect(Object.keys(ViewportThemeSlice.ownedVars ?? {})).toEqual(['inset']);
  });

  it('readers use the vars with a 0px fallback', () => {
    expect(VIEWPORT_INSET.top).toBe('var(--ai-viewport-inset-top, 0px)');
    expect(VIEWPORT_EDGES).toEqual(VIEWPORT_INSET);
  });
});
