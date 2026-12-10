import { describe, it, expect } from 'vitest';
import { getTabVariables, TabThemeSlice } from '../components/TabStrip/TabSlice';
import { scaleVariables } from '../theme/scale';
import { evalCss } from './testUtils/cssCalc';

const rems = (value: string) => value.split(/ (?=calc\()/).map((t) => evalCss(t, scaleVariables()));

describe('TabThemeSlice Engine', () => {
  it('generates correct CSS variables for pills variant', () => {
    const vars = getTabVariables({
      variant: 'pills',
      size: 'md',
      activeSubtheme: 'primary',
      activeBorderWidth: 'hairline',
      panelTransition: 'fade',
    });

    expect(rems(vars['--ai-tab-padding'])).toEqual([0.5, 0.875]); // old md
    expect(vars['--ai-tab-font-size']).toBe('var(--ai-font-size-md)'); // ladder reference (#1238), 14px at the default master
    expect(vars['--ai-tab-active-bg']).toBe('var(--ai-color-surface, #ffffff)');
    expect(vars['--ai-tab-active-border']).toBe('none');
    expect(vars['--ai-tab-panel-animation']).toContain('ai-fade-in');
  });

  it('generates underline active border for underline variant', () => {
    const vars = getTabVariables({
      variant: 'underline',
      size: 'lg',
      activeSubtheme: 'success',
      activeBorderWidth: 'hairline',
      panelTransition: 'scale-fade',
    });

    expect(rems(vars['--ai-tab-padding'])).toEqual([0.5 * 1.5, 0.875 * 1.5]); // lg is 1.5x md on the ladder
    expect(vars['--ai-tab-active-bg']).toBe('transparent');
    expect(vars['--ai-tab-active-border']).toContain('var(--ai-color-success');
    expect(vars['--ai-tab-panel-animation']).toContain('ai-scale-in');
  });

  it('generates a bordered surface background for the cards variant', () => {
    const vars = getTabVariables({
      variant: 'cards',
      size: 'sm',
      activeSubtheme: 'secondary',
      activeBorderWidth: 'hairline',
      panelTransition: 'none',
    });

    expect(vars['--ai-tab-border-radius']).toContain('0 0');
    expect(vars['--ai-tab-active-bg']).toBe('var(--ai-color-surface, #ffffff)');
    expect(vars['--ai-tab-active-border']).toBe('thin solid var(--ai-color-border, #e5e7eb)');
    expect(vars['--ai-tab-active-color']).toBe('var(--ai-color-secondary-readable, #334155)');
    expect(vars['--ai-tab-panel-animation']).toBe('none');
  });

  it('generates a borderless surface background for the segment variant', () => {
    const vars = getTabVariables({
      variant: 'segment',
      size: 'md',
      activeSubtheme: 'info',
      activeBorderWidth: 'hairline',
      panelTransition: 'fade',
    });

    expect(vars['--ai-tab-border-radius']).toBe('var(--ai-radius-sm)');
    expect(vars['--ai-tab-active-bg']).toBe('var(--ai-color-surface, #ffffff)');
    expect(vars['--ai-tab-active-border']).toBe('none');
    expect(vars['--ai-tab-active-color']).toBe('var(--ai-color-info-text, #075985)');
  });

  it('exports correct ThemeSlice metadata', () => {
    expect(TabThemeSlice.id).toBe('tab');
    expect(TabThemeSlice.defaultState.variant).toBe('pills');
    expect(TabThemeSlice.defaultState.panelTransition).toBe('fade');
  });
});
