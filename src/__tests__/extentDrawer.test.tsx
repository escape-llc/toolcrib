/**
 * Issue #1240 (campaign #1202): the Drawer's extent and fill contract, and how the extent
 * stylesheet is wired in (client and SSR).
 *
 * Oracle: the issue body and the "Step 0b rulings" comment. Expected values are built from
 * `resolveExtent` (itself pinned in extent.law.test.ts), the fixed strings 100vw / 100vh for
 * fill, and the ruling text; never from the Drawer's own output. The numbers are not
 * repeated here (extent.law.test.ts pins them once).
 *
 * Interfaces assumed: DrawerSliceState = { extent: Size5; fill: boolean; position;
 * backdropBlur; headerMargin; detached }, getDrawerVariables emits --ai-drawer-width and
 * --ai-drawer-height always, SLICE_EDITOR_CONTROLS.drawer shows an extent ladder and a fill
 * toggle, and the extent tiers are in the root sheet, on the client and in
 * computeServerThemeCSS (#1308 A10).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './testUtils/ladderScan';
import {
  getDrawerVariables, DrawerThemeSlice, defaultDrawerState, drawerGrouped,
  type DrawerSliceState,
} from '../components/Overlay/DrawerSlice';
// @ts-expect-error the old DrawerWidth type is deleted along with the presets
import type { DrawerWidth } from '../components/Overlay/DrawerSlice';
import { Drawer } from '../components/Overlay/Drawer';
import { SLICE_EDITOR_CONTROLS } from './testUtils/slicesBatch8c';
import { getSparseVariables } from '../theme/slice';
import { setTo } from '../theme/patchAlgebra';
import { resolveExtent, scaleVariables, SIZE5_STEPS, EXTENT_UNITS, EXTENT_UNITS_BLOCK, type Size5 } from '../theme/scale';
import { BREAKPOINTS, BREAKPOINT_ORDER } from '../theme/responsive';
import { ThemeProvider } from '../theme/themeContext';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { stripComments } from './testUtils/cssCalc';
import { rootVar } from './testUtils/documentStyles';

const SRC = path.join(REPO_ROOT, 'src');
const readSrc = (p: string) => fs.readFileSync(path.join(SRC, p), 'utf8');
const WIDTH = '--ai-drawer-width';
const HEIGHT = '--ai-drawer-height';
const POSITIONS = ['right', 'left', 'top', 'bottom'] as const;

type Eq<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? (<T>() => T extends B ? 1 : 2) extends (<T>() => T extends A ? 1 : 2) ? true : false : false;

describe('DrawerSliceState: extent and fill replace width', () => {
  // #1307: extent and fill are one sum, so a filled drawer carries no extent.
  it('the size is `{ fill: true }` or `{ fill: false; extent: Size5 }` (type level)', () => {
    type Size = DrawerSliceState['size'];
    const ok: [Eq<Size, { fill: true } | { fill: false; extent: Size5 }>, Eq<Extract<Size, { fill: false }>['extent'], Size5>] = [true, true];
    expect(ok).toEqual([true, true]);
  });

  it('the old width field is gone from the state type', () => {
    // @ts-expect-error `width` is no longer a field of DrawerSliceState
    const bad: DrawerSliceState = { ...defaultDrawerState, width: 'md' };
    expect(bad).toBeTruthy();
    // @ts-expect-error a Size5 is not a legacy width word
    const legacy: Extract<DrawerSliceState['size'], { fill: false }>['extent'] = 'full';
    expect(legacy).toBe('full');
    // @ts-expect-error a filled drawer carries no extent
    const filled: DrawerSliceState['size'] = { fill: true, extent: 'md' };
    expect(filled).toBeTruthy();
  });

  it('defaults: extent md, fill false, and no width key', () => {
    expect(defaultDrawerState.size).toEqual({ fill: false, extent: 'md' });
    expect(DrawerThemeSlice.defaultState.size).toEqual({ fill: false, extent: 'md' });
    expect(defaultDrawerState).not.toHaveProperty('width');
    expect(DrawerThemeSlice.defaultState).not.toHaveProperty('width');
  });

  it('the old presets, the width map and the type are gone from the slice source (comments ignored)', () => {
    const code = stripComments(readSrc('components/Overlay/DrawerSlice.tsx'));
    for (const gone of ['widthMap', 'DrawerWidth', "'25vw'", "'33vw'", "'50vw'", "'75vw'", '33.333vw', '20rem', '26rem', '36rem']) {
      expect(code, gone).not.toContain(gone);
    }
  });
});

describe('getDrawerVariables: both extent variables, always', () => {
  it('emits --ai-drawer-width and --ai-drawer-height at the default (md) for every position', () => {
    for (const position of POSITIONS) {
      const v = getDrawerVariables({ ...defaultDrawerState, placement: { position } });
      expect(v[WIDTH], position).toBe(resolveExtent('md', 'inline'));
      expect(v[HEIGHT], position).toBe(resolveExtent('md', 'block'));
    }
    const d = getDrawerVariables();
    expect(d[WIDTH]).toBe(resolveExtent('md', 'inline'));
    expect(d[HEIGHT]).toBe(resolveExtent('md', 'block'));
  });

  it('each step maps to its own extent on its own axis: width from the inline axis, height from the block axis', () => {
    for (const step of SIZE5_STEPS) {
      const v = getDrawerVariables({ ...defaultDrawerState, size: { fill: false, extent: step } });
      expect(v[WIDTH], step).toBe(resolveExtent(step, 'inline'));
      expect(v[HEIGHT], step).toBe(resolveExtent(step, 'block'));
      expect(v[WIDTH]).toContain('100vw');
      expect(v[HEIGHT]).toContain('100vh');
      expect(v[WIDTH]).not.toContain('vh');
      expect(v[HEIGHT]).not.toContain('vw');
    }
  });

  it('the scale is applied once, through the calc, not baked in: the value is a calc over var(--ai-scale)', () => {
    const v = getDrawerVariables({ ...defaultDrawerState, size: { fill: false, extent: 'lg' } });
    expect(v[WIDTH].split('var(--ai-scale)').length - 1).toBe(1);
    expect(v[HEIGHT].split('var(--ai-scale)').length - 1).toBe(1);
    expect(v[WIDTH]).toContain('var(--ai-scale-lg)');
  });

  it('is independent of position (the Drawer picks the axis, not the slice)', () => {
    const a = getDrawerVariables({ ...defaultDrawerState, placement: { position: 'left' }, size: { fill: false, extent: 'xs' } });
    const b = getDrawerVariables({ ...defaultDrawerState, placement: { position: 'bottom' }, size: { fill: false, extent: 'xs' } });
    expect(a[WIDTH]).toBe(b[WIDTH]);
    expect(a[HEIGHT]).toBe(b[HEIGHT]);
  });

  it('the other variables are untouched (duration, easing, blur, header margin, radius still emitted)', () => {
    const v = getDrawerVariables();
    for (const k of ['--ai-drawer-duration', '--ai-drawer-easing', '--ai-drawer-backdrop-blur', '--ai-drawer-header-margin', '--ai-drawer-header-border-radius']) {
      expect(v[k], k).toBeTruthy();
    }
  });
});

describe('fill: the whole viewport, on the right axis, ignoring extent and scale', () => {
  it.each(POSITIONS)('position %s with fill: width is exactly 100vw and height exactly 100vh', (position) => {
    for (const extent of SIZE5_STEPS) {
      // Extent is ignored by a filled drawer; the sum drops it, so any extent normalizes to the same fill.
      const v = getDrawerVariables({ ...defaultDrawerState, placement: { position }, size: drawerGrouped.groups.size.normalize({ fill: true, extent }) });
      expect(v[WIDTH], `${position} ${extent}`).toBe('100vw');
      expect(v[HEIGHT], `${position} ${extent}`).toBe('100vh');
    }
  });

  it('the fill value ignores the scale: no var() and no calc in it', () => {
    const v = getDrawerVariables({ ...defaultDrawerState, size: { fill: true } });
    expect(v[WIDTH]).not.toMatch(/var\(|calc\(/);
    expect(v[HEIGHT]).not.toMatch(/var\(|calc\(/);
  });

  it('fill false (the default) is the extent, not the viewport', () => {
    const v = getDrawerVariables({ ...defaultDrawerState, size: { fill: false, extent: 'md' } });
    expect(v[WIDTH]).not.toBe('100vw');
    expect(v[HEIGHT]).not.toBe('100vh');
  });

  it('the Drawer panel still carries its viewport-inset max sizes, which cap a fill drawer (not asserted away)', () => {
    render(<Drawer title="Fill" position="right" isOpen={true}><div>x</div></Drawer>);
    expect(screen.getByRole('dialog').style.maxWidth).toContain('100vw');
  });
});

describe('ownedVars and sparse overrides', () => {
  it('the size group (extent and fill together) owns both extent variables', () => {
    expect([...(DrawerThemeSlice.ownedVars!.size as string[])].sort()).toEqual([HEIGHT, WIDTH]);
    expect(DrawerThemeSlice.ownedVars).not.toHaveProperty('width');
    expect(DrawerThemeSlice.ownedVars).not.toHaveProperty('extent');
    expect(DrawerThemeSlice.ownedVars).not.toHaveProperty('fill');
  });

  it('getSparseVariables with only { size: extent lg } emits exactly the two extent variables, with the lg values', () => {
    const s = getSparseVariables(DrawerThemeSlice, { size: setTo({ fill: false, extent: 'lg' }) }) as Record<string, string>;
    expect(Object.keys(s).sort()).toEqual([HEIGHT, WIDTH]);
    expect(s[WIDTH]).toBe(resolveExtent('lg', 'inline'));
    expect(s[HEIGHT]).toBe(resolveExtent('lg', 'block'));
  });

  it('getSparseVariables with only { fill: true } emits exactly the two extent variables at 100vw / 100vh', () => {
    const s = getSparseVariables(DrawerThemeSlice, { size: setTo({ fill: true }) }) as Record<string, string>;
    expect(s).toEqual({ [WIDTH]: '100vw', [HEIGHT]: '100vh' });
  });

  it('an unrelated override emits no extent variable', () => {
    const s = getSparseVariables(DrawerThemeSlice, { backdrop: setTo({ step: 'lg' }) }) as Record<string, string>;
    expect(Object.keys(s)).not.toContain(WIDTH);
    expect(Object.keys(s)).not.toContain(HEIGHT);
  });
});

describe('Drawer.tsx: each position reads its own axis variable', () => {
  const sizeOf = (position: (typeof POSITIONS)[number]) => {
    render(<Drawer title="D" position={position} isOpen={true}><div>x</div></Drawer>);
    return screen.getByRole('dialog').style;
  };

  it.each(['top', 'bottom'] as const)('%s uses the bare var(--ai-drawer-height) for its height, and no 20rem', (position) => {
    expect(sizeOf(position).height).toBe('var(--ai-drawer-height)');
  });

  it.each(['left', 'right'] as const)('%s keeps its width on var(--ai-drawer-width, fallback)', (position) => {
    expect(sizeOf(position).width).toContain('var(--ai-drawer-width');
  });

  it('the 20rem height literal is gone from Drawer.tsx and the height variable is used for both block positions', () => {
    const code = stripComments(readSrc('components/Overlay/Drawer.tsx'));
    expect(code).not.toContain('20rem');
    expect(code.split("'var(--ai-drawer-height)'").length - 1).toBe(2);
    expect(code).not.toContain('var(--ai-drawer-height,');
  });

  it('an explicit width prop still wins on left/right (the width prop stays, #1230)', () => {
    render(<Drawer title="W" position="left" width="12rem" isOpen={true}><div>x</div></Drawer>);
    expect(screen.getByRole('dialog').style.width).toBe('12rem');
  });
});

// ------------------------------------------------------------------ Theme Editor

type Rec = Record<string, unknown>;
interface Call { prev: Rec; next: Rec }

function Host({ defaults, log }: { defaults: Rec; log: Call[] }): ReactNode {
  const [s, setS] = useState<Rec>({ ...defaults });
  // The control emits a patch (compiled from moves); the harness lands it on the state like `setSliceState` does.
  return <>{SLICE_EDITOR_CONTROLS.drawer(s as never, (patch: any) => { const n = DrawerThemeSlice.applyPatch!(s as never, patch) as unknown as Rec; log.push({ prev: s, next: n }); setS(n); })}</>;
}

describe('Theme Editor: the Drawer control shows an extent ladder and a fill toggle, not the old width', () => {
  it('one Select writes `extent`, offering exactly the five steps, with no table numbers or units exposed', () => {
    const log: Call[] = [];
    render(<Host defaults={defaultDrawerState as unknown as Rec} log={log} />);
    const combos = screen.getAllByRole('combobox');
    const written: Array<{ key: string; values: Set<unknown>; labels: string[] }> = [];
    combos.forEach((_, i) => {
      const start = log.length;
      let labels: string[] = [];
      for (let j = 0; ; j++) {
        const combo = screen.getAllByRole('combobox')[i];
        if (!screen.queryByRole('listbox')) fireEvent.click(combo);
        const opts = within(screen.getByRole('listbox')).getAllByRole('option');
        if (j === 0) labels = opts.map((o) => (o.textContent ?? '').replace(/✓\s*$/, '').trim());
        if (j >= opts.length) { fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' }); break; }
        fireEvent.click(opts[j]);
      }
      const calls = log.slice(start);
      const keys = new Set<string>();
      for (const c of calls) for (const k of Object.keys(c.next)) if (c.next[k] !== c.prev[k]) keys.add(k);
      if (keys.size === 1) {
        const key = [...keys][0];
        const values = new Set<unknown>();
        for (const c of calls) { values.add(c.next[key]); values.add(c.prev[key]); }
        written.push({ key, values, labels });
      }
    });
    // The extent is the `extent` leaf of the `size` group (#1307): the written value is the whole group.
    const extent = written.filter((w) => w.key === 'size');
    expect(extent).toHaveLength(1);
    expect([...new Set([...extent[0].values].map((v) => (v as { extent: Size5 }).extent))].sort()).toEqual([...SIZE5_STEPS].sort());
    expect(extent[0].labels).toHaveLength(5);
    expect(extent[0].labels.some((l) => /vw|vh|\d/.test(l))).toBe(false);
    expect(written.some((w) => w.key === 'width')).toBe(false);
  });

  it('a fill toggle writes the boolean `fill`', () => {
    const log: Call[] = [];
    render(<Host defaults={defaultDrawerState as unknown as Rec} log={log} />);
    const toggles = [...screen.queryAllByRole('switch'), ...screen.queryAllByRole('checkbox')];
    const fill = toggles.find((t) => /fill/i.test(t.getAttribute('aria-label') ?? '') || /fill/i.test(t.closest('label')?.textContent ?? '') || /fill/i.test(t.parentElement?.textContent ?? ''));
    expect(fill, 'a fill toggle is present').toBeTruthy();
    fireEvent.click(fill!);
    const last = log[log.length - 1];
    expect(last.next.size).toEqual({ fill: true });
    expect(last.next).not.toHaveProperty('width');
  });

  it('the control no longer offers the old width options', () => {
    const { container } = render(<Host defaults={defaultDrawerState as unknown as Rec} log={[]} />);
    expect(container.textContent).not.toMatch(/20rem|26rem|36rem|25vw|33vw|50vw|75vw|Full Screen/);
  });
});

// ------------------------------------------------------------------ wiring (client and SSR)

// #1308 A10: the extent units are a section over the viewport, in the root sheet (no extent sheet).
/** The `min-width` blocks of `css` that set the extent units, as [width, inline, block], in source order. */
const extentTiers = (css: string) =>
  [...css.matchAll(/@media \(min-width: (\d+)px\) \{\s*:where\(:root\) \{\s*--ai-unit-extent: ([^;]+);\s*--ai-unit-extent-block: ([^;]+);\s*\}\s*\}/g)]
    .map((m) => [Number(m[1]), m[2], m[3]]);
const RULED_TIERS = BREAKPOINT_ORDER.map((bp) => [BREAKPOINTS[bp], `${EXTENT_UNITS[bp]}vw`, `${EXTENT_UNITS_BLOCK[bp]}vh`]);

describe('the extent tiers are always on (client)', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('style');
  });
  const allStyleText = (doc: Document) => [...doc.querySelectorAll('style')].map((s) => s.textContent ?? '').join('\n');

  it('a ThemeProvider with no responsive mode configured puts every extent tier into a style element', () => {
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    expect(extentTiers(allStyleText(document))).toEqual(RULED_TIERS);
  });

  it('it honours targetDocument: injected into that document, not the global one', () => {
    const other = document.implementation.createHTMLDocument('other');
    render(<ThemeProvider targetDocument={other}><div>x</div></ThemeProvider>);
    expect(extentTiers(allStyleText(other))).toEqual(RULED_TIERS);
    expect(extentTiers(allStyleText(document))).toEqual([]);
  });

  it('the root rule holds the base row and nothing is inline on :root (an inline value would defeat the media blocks)', () => {
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    expect(rootVar('--ai-unit-extent')).toBe(`${EXTENT_UNITS.base}vw`);
    expect(rootVar('--ai-unit-extent-block')).toBe(`${EXTENT_UNITS_BLOCK.base}vh`);
    expect(document.documentElement.style.getPropertyValue('--ai-unit-extent')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--ai-unit-extent-block')).toBe('');
    for (const k of Object.keys(scaleVariables(1))) expect(k.startsWith('--ai-unit-extent')).toBe(false);
  });

  it('the Drawer variables ARE in the root sheet and reference the extent through resolveExtent', () => {
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    expect(rootVar(WIDTH)).toBe(resolveExtent('md', 'inline'));
    expect(rootVar(HEIGHT)).toBe(resolveExtent('md', 'block'));
  });

  it('a Drawer slice state { fill: true } writes 100vw / 100vh to the root sheet', () => {
    render(<ThemeProvider initialSliceStates={{ drawer: { size: setTo({ fill: true }) } }}><div>x</div></ThemeProvider>);
    expect(rootVar(WIDTH)).toBe('100vw');
    expect(rootVar(HEIGHT)).toBe('100vh');
  });
});

describe('the extent tiers are in the SSR output', () => {
  const parse = (css: string) => {
    const out: Record<string, string> = {};
    for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) out[m[1]] = m[2].trim();
    return out;
  };

  it('every extent tier is in the root sheet, with no responsive mode configured', () => {
    expect(extentTiers(computeServerThemeCSS().rootVariablesCSS)).toEqual(RULED_TIERS);
  });

  it('the root rule declares the base row before any tier (so a tier wins), and the Drawer variables', () => {
    const css = computeServerThemeCSS().rootVariablesCSS;
    const vars = parse(css.slice(0, css.indexOf('@media')));
    expect(vars['--ai-unit-extent']).toBe(`${EXTENT_UNITS.base}vw`);
    expect(vars['--ai-unit-extent-block']).toBe(`${EXTENT_UNITS_BLOCK.base}vh`);
    expect(vars[WIDTH]).toBe(resolveExtent('md', 'inline'));
    expect(vars[HEIGHT]).toBe(resolveExtent('md', 'block'));
  });

  it('SSR has no @property rule, extent included (the client alone registers them)', () => {
    const out = computeServerThemeCSS();
    for (const v of Object.values(out)) if (typeof v === 'string') expect(v).not.toContain('@property');
  });

  it('a Drawer fill state reaches the SSR root declarations as 100vw / 100vh', () => {
    const vars = parse(computeServerThemeCSS(undefined, { drawer: { size: setTo({ fill: true }) } }).rootVariablesCSS);
    expect(vars[WIDTH]).toBe('100vw');
    expect(vars[HEIGHT]).toBe('100vh');
  });
});
