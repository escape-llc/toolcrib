import { describe, it, expect } from 'vitest';
import { spaceTokens, sizeTokens, shadowValue, unitlessValue, scaleVariables, scaleInitialValuesCSS } from '../theme/scale';
import { getChartVariables } from '../components/Chart/ChartSlice';
import { getPopupVariables } from '../components/Overlay/PopupSlice';
import { getHoverCardVariables } from '../components/HoverCard/HoverCardSlice';
import { getToastVariables } from '../components/Toast/ToastSlice';
import { getDrawerVariables, defaultDrawerState, drawerGrouped } from '../components/Overlay/DrawerSlice';

// Pinned-behaviour tests (#1215). They lock in current output for behaviour that no
// contract covers, produced by a mutation-driven gap-fill pass (phase 2C).
//
// A failure means current output changed. If the change was intended, update the pinned
// value in the same PR. No pre-verification step is needed (owner ruling on #1215).
//
// Every call into source happens inside an `it`; nothing is computed at module or describe scope.

const P = 'pinned behaviour: confirm the change was intended';

describe('scale.ts gaps', () => {
  it("sizeTokens/spaceTokens 'none' keeps the token count: one bare 0 per factor, space separated", () => {
    expect(spaceTokens('none', [1, 2]), `${P} - spaceTokens none, two factors`).toBe('0 0');
    expect(sizeTokens('thickness', 'none', [1, 2, 3]), `${P} - sizeTokens none, three factors`).toBe('0 0 0');
    expect(spaceTokens('none', [5]), `${P} - spaceTokens none, one factor`).toBe('0');
  });

  it('shadowValue joins layers with a comma and one space (CSS box-shadow list)', () => {
    const v = shadowValue('md', [
      [1, 1, 1, 0.1],
      [2, 2, 2, 0.2],
    ]);
    expect(v.split(', 0 '), `${P} - layer separator`).toHaveLength(2);
    expect(v, `${P} - second layer start`).toContain('), 0 calc(');
    expect(v, `${P} - no missing space`).not.toContain(')0 calc(');
  });

  it('unitlessValue falls back to the md step for an unknown step', () => {
    expect(unitlessValue('bogus' as never, 2), `${P} - unknown step`).toBe('calc(var(--ai-unit-alpha) * var(--ai-scale-md) * 2)');
  });

  it('scaleVariables uses the default scale for a non-number, NaN, zero or negative scale', () => {
    const dflt = scaleVariables()['--ai-scale'];
    expect(dflt, `${P} - default scale shape`).toMatch(/^[0-9.]+$/);
    for (const bad of [undefined, NaN, 0, -2, Infinity, '2' as never]) {
      expect(scaleVariables(bad as never)['--ai-scale'], `${P} - invalid scale ${String(bad)}`).toBe(dflt);
    }
    expect(scaleVariables(1.5)['--ai-scale'], `${P} - explicit scale`).toBe('1.5');
  });

  it('scaleInitialValuesCSS emits one @property rule per line (newline separator)', () => {
    const lines = scaleInitialValuesCSS().split('\n');
    expect(lines.length, `${P} - one line per scale variable (13 scale + font-size + extent variables)`).toBe(20);
    for (const l of lines) expect(l.startsWith('@property --ai-'), `${P} - line start`).toBe(true);
  });
});

describe('non-intensity fields of the touched slices', () => {
  it('Chart gridStyle hidden/visible maps to opacity 0/1', () => {
    // #1308 step 7 batch 5: Chart is grouped (`grid` is the choice group `{ style }`, `tooltip` and `hover` are `{ step }`)
    const state = (style: string) => ({ grid: { style }, tooltip: { step: 'md' }, hover: { step: 'md' } }) as never;
    expect(getChartVariables(state('hidden'))['--ai-chart-grid-opacity'], `${P} - hidden grid`).toBe('0');
    expect(getChartVariables(state('visible'))['--ai-chart-grid-opacity'], `${P} - visible grid`).toBe('1');
  });

  it('Popup and HoverCard border', () => {
    // 'none' replaces the old 'borderless'; 'md' (the field default) replaces the old 'bordered'.
    // #1308 step 7 batch 2: grouped (`shadow` and `border`, each a `{ step }`); the literal colour fallback goes, names and values stay
    const noFallback = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');
    const bordered = 'calc(var(--ai-unit-thickness) * var(--ai-scale) * var(--ai-scale-md) * 0.5) solid var(--ai-color-border)';
    expect(getPopupVariables({ shadow: { step: 'md' }, border: { step: 'none' } })['--ai-popup-border'], `${P} - popup none`).toBe('none');
    expect(noFallback(getPopupVariables({ shadow: { step: 'md' }, border: { step: 'md' } })['--ai-popup-border']), `${P} - popup md`).toBe(bordered);
    expect(getHoverCardVariables({ shadow: { step: 'md' }, border: { step: 'none' } })['--ai-hovercard-border'], `${P} - hovercard none`).toBe('none');
    expect(noFallback(getHoverCardVariables({ shadow: { step: 'md' }, border: { step: 'md' } })['--ai-hovercard-border']), `${P} - hovercard md`).toBe(bordered);
  });

  it('Toast accent width', () => {
    expect(getToastVariables({ shadow: { step: 'md' }, accent: { style: 'stripe' } })['--ai-toast-accent-width'], `${P} - stripe`).toBe('calc(var(--ai-unit-thickness) * var(--ai-scale) * var(--ai-scale-md) * 2.5)');
    expect(getToastVariables({ shadow: { step: 'md' }, accent: { style: 'border-only' } })['--ai-toast-accent-width'], `${P} - border-only`).toBe('0');
  });

  it('Drawer detached header always floats inset, unset margin counts as md (documented in slice comment)', () => {
    const md = 'calc(var(--ai-unit-space) * var(--ai-scale) * var(--ai-scale-md) * ';
    const detachedNone = getDrawerVariables({ ...defaultDrawerState, header: drawerGrouped.groups.header.normalize({ detached: true, margin: 'none' }) })['--ai-drawer-header-margin'];
    expect(detachedNone, `${P} - detached, unset margin`).toBe(`${md}1.5) ${md}1.5) ${md}1) ${md}1.5)`);
    const lg = 'calc(var(--ai-unit-space) * var(--ai-scale) * var(--ai-scale-lg) * ';
    expect(getDrawerVariables({ ...defaultDrawerState, header: { detached: true, margin: 'lg' } })['--ai-drawer-header-margin'], `${P} - detached, lg margin`).toBe(`${lg}1.5) ${lg}1.5) ${lg}1) ${lg}1.5)`);
    // not detached and unset: bare zeros, never md
    expect(getDrawerVariables({ ...defaultDrawerState, header: { detached: false, margin: 'none' } })['--ai-drawer-header-margin'], `${P} - not detached, unset margin`).toBe('0 0 0 0');
  });

  it('Drawer easing and duration are the theme tokens, with no literal fallback (#1308 A6)', () => {
    expect(getDrawerVariables()['--ai-drawer-easing'], `${P} - easing`).toBe('var(--ai-easing)');
    expect(getDrawerVariables()['--ai-drawer-duration'], `${P} - duration`).toBe('var(--ai-duration-normal)');
  });
});
