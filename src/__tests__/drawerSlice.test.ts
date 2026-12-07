import { describe, it, expect } from 'vitest';
import { getDrawerVariables, DrawerThemeSlice } from '../components/Overlay/DrawerSlice';
import { scaleVariables } from '../theme/scale';
import { evalCss } from './testUtils/cssCalc';

describe('DrawerThemeSlice Engine', () => {
  it('generates correct CSS variables for md width and subtle backdrop blur', () => {
    const vars = getDrawerVariables({
      width: 'md',
      position: 'right',
      backdropBlur: 'subtle',
      headerMargin: 'none',
      detached: false,
    });

    expect(vars['--ai-drawer-width']).toBe('26rem');
    expect(vars['--ai-drawer-backdrop-blur']).toBe('0.125rem');
    // 'none' is a real zero in every one of the four margin tokens.
    expect(vars['--ai-drawer-header-margin'].split(' ')).toEqual(['0', '0', '0', '0']);
    expect(vars['--ai-drawer-duration']).toBe('var(--ai-transition-duration-normal, 250ms)');
  });

  it('generates 50vw width and detached header margin', () => {
    const vars = getDrawerVariables({
      width: '50vw',
      position: 'left',
      backdropBlur: 'heavy',
      headerMargin: 'md',
      detached: true,
    });

    expect(vars['--ai-drawer-width']).toBe('50vw');
    expect(vars['--ai-drawer-backdrop-blur']).toBe('0.5rem');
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
    expect(DrawerThemeSlice.defaultState.width).toBe('md');
    expect(DrawerThemeSlice.defaultState.headerMargin).toBe('none');
    expect(DrawerThemeSlice.defaultState.detached).toBe(false);
  });
});
