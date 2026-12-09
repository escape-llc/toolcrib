import { describe, it, expect } from 'vitest';
import { getDrawerVariables, DrawerThemeSlice, defaultDrawerState } from '../components/Overlay/DrawerSlice';
import { scaleVariables, resolveExtent } from '../theme/scale';
import { evalCss } from './testUtils/cssCalc';

describe('DrawerThemeSlice Engine', () => {
  it('generates correct CSS variables for md extent and md backdrop blur', () => {
    const vars = getDrawerVariables({
      extent: 'md',
      fill: false,
      position: 'right',
      backdropBlur: 'md',
      headerMargin: 'none',
      detached: false,
    });

    // #1240: the width is the viewport-relative extent, not a rem preset; the height is its block twin.
    expect(vars['--ai-drawer-width']).toBe(resolveExtent('md', 'inline'));
    expect(vars['--ai-drawer-height']).toBe(resolveExtent('md', 'block'));
    // md reproduces the old default 'subtle' blur, 0.125rem (#1212 ruling 1).
    expect(evalCss(vars['--ai-drawer-backdrop-blur'], scaleVariables())).toBeCloseTo(0.125, 9);
    // 'none' is a real zero in every one of the four margin tokens.
    expect(vars['--ai-drawer-header-margin'].split(' ')).toEqual(['0', '0', '0', '0']);
    expect(vars['--ai-drawer-duration']).toBe('var(--ai-transition-duration-normal, 250ms)');
  });

  it('generates a filled viewport width and detached header margin', () => {
    const vars = getDrawerVariables({
      extent: 'xl',
      fill: true,
      position: 'left',
      backdropBlur: 'lg',
      headerMargin: 'md',
      detached: true,
    });

    expect(vars['--ai-drawer-width']).toBe('100vw');
    expect(vars['--ai-drawer-height']).toBe('100vh');
    // lg is 1.5x the md step (ladder multiplier), heavier than the old
    // 'subtle' default; the old 'heavy' value is not asserted exact (#1212 ruling 1).
    expect(evalCss(vars['--ai-drawer-backdrop-blur'], scaleVariables())).toBeCloseTo(0.125 * 1.5, 9);
    // a legacy word falls back to the default step
    expect(evalCss(getDrawerVariables({ ...defaultDrawerState, backdropBlur: 'heavy' as never })['--ai-drawer-backdrop-blur'], scaleVariables())).toBeCloseTo(0.125, 9);
    // The old 'detached' margin, 0.75rem 0.75rem 0.5rem 0.75rem; `detached`
    // is its own boolean now (#1208) and md is the identity step.
    expect(vars['--ai-drawer-header-margin'].split(/ (?=calc\()/).map((t) => evalCss(t, scaleVariables()) * 16)).toEqual([12, 12, 8, 12]);
    expect(vars['--ai-drawer-header-border-radius']).toBe('var(--ai-radius-md)');
  });

  it('no longer owns an inset (the Viewport slice does)', () => {
    expect(Object.keys(getDrawerVariables())).not.toContain('--ai-drawer-inset-top');
    expect(DrawerThemeSlice.defaultState).not.toHaveProperty('insetTop');
  });

  it('exports correct ThemeSlice metadata', () => {
    expect(DrawerThemeSlice.id).toBe('drawer');
    expect(DrawerThemeSlice.defaultState.extent).toBe('md');
    expect(DrawerThemeSlice.defaultState.fill).toBe(false);
    expect(DrawerThemeSlice.defaultState.headerMargin).toBe('none');
    expect(DrawerThemeSlice.defaultState.detached).toBe(false);
  });
});
