import { describe, it, expect } from 'vitest';
import { getTabVariables, TabThemeSlice } from '../components/TabStrip/TabSlice';
import { scaleVariables } from '../theme/scale';
import { evalCss } from './testUtils/cssCalc';

const rems = (value: string) => value.split(/ (?=calc\()/).map((t) => evalCss(t, scaleVariables()));
// var() fallbacks are not part of the contract (#1308 step 5, B1).
const bare = (value: string) => value.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');
const HAIRLINE = { line: 'solid', width: 'hairline' };
const state = (size: string, active: Record<string, unknown>, transition: string) =>
  ({ size: { step: size }, active, inactive: {}, panel: { transition } }) as never;

describe('TabThemeSlice Engine', () => {
  it('generates correct CSS variables for pills variant', () => {
    const vars = getTabVariables(state('md', { variant: 'pills', subtheme: 'primary' }, 'fade'));

    expect(rems(vars['--ai-tab-padding'])).toEqual([0.5, 0.875]); // old md
    expect(vars['--ai-tab-font-size']).toBe('var(--ai-font-size-md)'); // ladder reference (#1238), 14px at the default master
    expect(bare(vars['--ai-tab-active-bg'])).toBe('var(--ai-color-surface)');
    expect(vars['--ai-tab-active-border']).toBe('none');
    expect(vars['--ai-tab-panel-animation']).toContain('ai-fade-in');
  });

  it('generates underline active border for underline variant', () => {
    const vars = getTabVariables(state('lg', { variant: 'underline', subtheme: 'success' }, 'scale-fade'));

    expect(rems(vars['--ai-tab-padding'])).toEqual([0.5 * 1.5, 0.875 * 1.5]); // lg is 1.5x md on the ladder
    expect(vars['--ai-tab-active-bg']).toBe('transparent');
    expect(vars['--ai-tab-active-border']).toContain('var(--ai-color-success');
    expect(vars['--ai-tab-panel-animation']).toContain('ai-scale-in');
  });

  it('generates a bordered surface background for the cards variant', () => {
    const vars = getTabVariables(state('sm', { variant: 'cards', subtheme: 'secondary', edge: HAIRLINE }, 'none'));

    expect(vars['--ai-tab-border-radius']).toContain('0 0');
    expect(bare(vars['--ai-tab-active-bg'])).toBe('var(--ai-color-surface)');
    expect(bare(vars['--ai-tab-active-border'])).toBe('thin solid var(--ai-color-border)');
    expect(bare(vars['--ai-tab-active-color'])).toBe('var(--ai-color-secondary-readable)');
    expect(vars['--ai-tab-panel-animation']).toBe('none');
  });

  it('generates a borderless surface background for the segment variant', () => {
    const vars = getTabVariables(state('md', { variant: 'segment', subtheme: 'info' }, 'fade'));

    expect(vars['--ai-tab-border-radius']).toBe('var(--ai-radius-sm)');
    expect(bare(vars['--ai-tab-active-bg'])).toBe('var(--ai-color-surface)');
    expect(vars['--ai-tab-active-border']).toBe('none');
    expect(bare(vars['--ai-tab-active-color'])).toBe('var(--ai-color-info-text)');
  });

  it('exports correct ThemeSlice metadata', () => {
    expect(TabThemeSlice.id).toBe('tab');
    expect((TabThemeSlice.defaultState as unknown as { active: { variant: string } }).active.variant).toBe('pills');
    expect((TabThemeSlice.defaultState as unknown as { panel: { transition: string } }).panel.transition).toBe('fade');
  });
});
