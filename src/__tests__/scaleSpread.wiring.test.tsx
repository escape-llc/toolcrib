/**
 * Issue #1242: the kit through the theme context, the persisted snapshot and the SSR path.
 *
 * Oracles: step 0b rulings 3 and 4 and the issue's scope items 2 and 3:
 *  - `setStepFactors` mirrors `setScale`; the step variables on :root are the normalized factors;
 *    `themeContext`'s memo depends on `parameters.stepFactors` (a change must reach :root);
 *  - `computeServerThemeCSS` carries the kit, normalized per step (it merges parameters
 *    shallowly, so a partial `stepFactors` object must be filled per step);
 *  - `stepFactors` is part of the persisted snapshot; restore follows the always-reset pattern
 *    (a snapshot without the field gives the default kit); a snapshot never fails or drops
 *    because of this field, the field is normalized.
 * API choices (the contract names these): `useTheme().setStepFactors(input)`, and
 * `parameters.stepFactors` holds exactly the four keys xs, sm, lg, xl.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, renderHook, act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { defaultParameters } from '../theme/defaultParameters';
import { captureThemeSnapshot, applyThemeSnapshot, isThemeSnapshotLike, describeThemeSnapshotError } from '../theme/themePersistence';
import { readThemeSnapshotFromFile } from '../theme/themeFileTransfer';
import { STEP_KITS, SIZE5_STEPS, scaleVariables, normalizeStepFactors } from '../theme/scale';
import { rootVar } from './testUtils/documentStyles';

const four = (n: Record<string, number>) => ({ xs: n.xs, sm: n.sm, lg: n.lg, xl: n.xl });
const STEP_VARS = SIZE5_STEPS.map((s) => `--ai-scale-${s}`);
const rootSteps = () => STEP_VARS.map((n) => rootVar(n));
const kitSteps = (kit: Record<string, number>) => ['xs', 'sm', 'md', 'lg', 'xl'].map((s) => String(s === 'md' ? 1 : kit[s]));
const parseRootVars = (css: string) => {
  const out: Record<string, string> = {};
  for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) out[m[1]] = m[2].trim();
  return out;
};
const serverSteps = (css: string) => STEP_VARS.map((n) => parseRootVars(css)[n]);
const hook = (initial?: Record<string, unknown>) =>
  renderHook(() => useTheme(), {
    wrapper: ({ children }) => <ThemeProvider initialParameters={initial as never}>{children}</ThemeProvider>,
  });

afterEach(() => {
  document.documentElement.removeAttribute('style');
  document.body.innerHTML = '';
});

describe('defaultParameters.stepFactors', () => {
  it('is the default kit (single source for the fallback)', () => {
    expect(defaultParameters.stepFactors).toEqual(STEP_KITS.default);
  });
});

describe('ThemeProvider writes the kit to :root', () => {
  it('the default kit with no initial parameter', () => {
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    expect(rootSteps()).toEqual(['0.5', '0.75', '1', '1.5', '2']);
  });

  it('honours initialParameters.stepFactors', () => {
    render(<ThemeProvider initialParameters={{ stepFactors: STEP_KITS.wide }}><div>x</div></ThemeProvider>);
    expect(rootSteps()).toEqual(['0.3', '0.75', '1', '1.6', '3']);
  });

  it('normalizes a bad or partial initial kit per step', () => {
    render(<ThemeProvider initialParameters={{ stepFactors: { xs: 0.3, sm: 99, lg: 1.375 } as never }}><div>x</div></ThemeProvider>);
    expect(rootSteps()).toEqual(['0.3', '0.75', '1', '1.4', '2']);
  });

  it('writes to targetDocument instead of the global document', () => {
    const other = document.implementation.createHTMLDocument('other');
    render(<ThemeProvider targetDocument={other} initialParameters={{ stepFactors: STEP_KITS.max }}><div>x</div></ThemeProvider>);
    expect(STEP_VARS.map((n) => rootVar(n, other))).toEqual(kitSteps(STEP_KITS.max));
    expect(document.querySelectorAll('style')).toHaveLength(0);
    expect(document.documentElement.style.getPropertyValue('--ai-scale-xl')).toBe('');
  });
});

describe('setStepFactors', () => {
  it('stores the four factors and reaches :root (the memo depends on parameters.stepFactors)', () => {
    const { result } = hook();
    expect(rootSteps()).toEqual(kitSteps(STEP_KITS.default));
    act(() => { result.current.setStepFactors(STEP_KITS.wide); });
    expect(result.current.parameters.stepFactors).toEqual(four(STEP_KITS.wide));
    expect(rootSteps()).toEqual(kitSteps(STEP_KITS.wide));
    act(() => { result.current.setStepFactors(STEP_KITS.tight); });
    expect(rootSteps()).toEqual(kitSteps(STEP_KITS.tight));
    act(() => { result.current.setStepFactors(STEP_KITS.default); });
    expect(rootSteps()).toEqual(kitSteps(STEP_KITS.default));
  });

  it('a changed single factor reaches :root', () => {
    const { result } = hook();
    act(() => { result.current.setStepFactors({ ...STEP_KITS.default, xl: 2.5 }); });
    expect(rootVar('--ai-scale-xl')).toBe('2.5');
    expect(rootVar('--ai-scale-lg')).toBe('1.5');
  });

  it('an off-grid or out-of-band input resolves exactly as normalizeStepFactors says', () => {
    const { result } = hook();
    act(() => { result.current.setStepFactors({ xs: 0.52, sm: 0.9, lg: 1.375, xl: 2.52 } as never); });
    expect(rootSteps()).toEqual(['0.5', '0.75', '1', '1.4', '2.5']);
    expect(result.current.parameters.stepFactors).toEqual(four(normalizeStepFactors({ xs: 0.52, sm: 0.9, lg: 1.375, xl: 2.52 })));
  });

  it('is independent of the scale: setScale leaves the kit, setStepFactors leaves --ai-scale', () => {
    const { result } = hook({ stepFactors: STEP_KITS.wide });
    act(() => { result.current.setScale(1.5); });
    expect(rootVar('--ai-scale')).toBe('1.5');
    expect(rootSteps()).toEqual(kitSteps(STEP_KITS.wide));
    act(() => { result.current.setStepFactors(STEP_KITS.max); });
    expect(rootVar('--ai-scale')).toBe('1.5');
    expect(rootSteps()).toEqual(kitSteps(STEP_KITS.max));
  });
});

describe('computeServerThemeCSS carries the kit', () => {
  it('the default kit with no parameters', () => {
    expect(serverSteps(computeServerThemeCSS().rootVariablesCSS)).toEqual(kitSteps(STEP_KITS.default));
  });

  it.each(['default', 'tight', 'wide', 'linear', 'min', 'max'])('kit %s reaches rootVariablesCSS', (name) => {
    const kit = (STEP_KITS as Record<string, Record<string, number>>)[name];
    expect(serverSteps(computeServerThemeCSS({ stepFactors: kit as never }).rootVariablesCSS)).toEqual(kitSteps(kit));
  });

  it('a partial stepFactors is filled per step (parameters merge shallowly, the object does not)', () => {
    const css = computeServerThemeCSS({ stepFactors: { xl: 3 } as never }).rootVariablesCSS;
    expect(serverSteps(css)).toEqual(['0.5', '0.75', '1', '1.5', '3']);
  });

  it('a bad factor falls back per step, and the output is exactly the normalized emission', () => {
    const bad = { xs: '0.3', sm: 0.8, lg: 9, xl: 2.52, md: 4 } as never;
    const css = computeServerThemeCSS({ stepFactors: bad }).rootVariablesCSS;
    const vars = parseRootVars(css);
    const want = scaleVariables(1, bad);
    for (const n of STEP_VARS) expect(vars[n], n).toBe(want[n]);
    expect(serverSteps(css)).toEqual(['0.5', '0.8', '1', '1.5', '2.5']);
  });

  it('the kit and the scale stay independent in the same output', () => {
    const vars = parseRootVars(computeServerThemeCSS({ scale: 1.5, stepFactors: STEP_KITS.max }).rootVariablesCSS);
    expect(vars['--ai-scale']).toBe('1.5');
    expect(vars['--ai-scale-xl']).toBe('3');
  });

  it('client and server agree for the same input, including a garbage one', () => {
    for (const input of [STEP_KITS.tight, { xs: 0.3, sm: 'x', lg: 1.4 }, undefined]) {
      const server = parseRootVars(computeServerThemeCSS({ stepFactors: input as never }).rootVariablesCSS);
      render(<ThemeProvider initialParameters={{ stepFactors: input } as never}><div>x</div></ThemeProvider>);
      for (const n of STEP_VARS) expect(rootVar(n), n).toBe(server[n]);
      document.documentElement.removeAttribute('style');
      document.body.innerHTML = '';
    }
  });

  it('renderToString with a kit does not throw', () => {
    expect(() => renderToString(<ThemeProvider initialParameters={{ stepFactors: STEP_KITS.wide }}><p>x</p></ThemeProvider>)).not.toThrow();
  });
});

describe('persistence: stepFactors is part of the snapshot', () => {
  it('captureThemeSnapshot includes the four factors', () => {
    const { result } = hook({ stepFactors: STEP_KITS.wide });
    expect(captureThemeSnapshot(result.current).parameters?.stepFactors).toEqual(four(STEP_KITS.wide));
  });

  it('survives capture, JSON file, read and apply on a fresh theme, deep-equal', async () => {
    const first = hook({ stepFactors: { xs: 0.35, sm: 0.8, lg: 1.35, xl: 2.45 } });
    const snapshot = captureThemeSnapshot(first.result.current, 'spread');
    first.unmount();
    document.documentElement.removeAttribute('style');

    const file = new File([JSON.stringify(snapshot)], 'theme.json', { type: 'application/json' });
    const read = await readThemeSnapshotFromFile(file);
    expect(read.parameters?.stepFactors).toEqual({ xs: 0.35, sm: 0.8, lg: 1.35, xl: 2.45 });

    const second = hook();
    expect(rootSteps()).toEqual(kitSteps(STEP_KITS.default));
    act(() => { applyThemeSnapshot(second.result.current, read); });
    expect(second.result.current.parameters.stepFactors).toEqual({ xs: 0.35, sm: 0.8, lg: 1.35, xl: 2.45 });
    expect(rootSteps()).toEqual(['0.35', '0.8', '1', '1.35', '2.45']);
  });

  it('a snapshot with the field validates', () => {
    expect(isThemeSnapshotLike({ schemaVersion: 1, parameters: { stepFactors: STEP_KITS.max } })).toBe(true);
    expect(describeThemeSnapshotError({ schemaVersion: 1, parameters: { stepFactors: { xs: 0.3 } } })).toBeUndefined();
  });

  it('an old snapshot without the field is valid, and applying it resets a non-default kit to the default kit', () => {
    const old = { schemaVersion: 1 as const, parameters: { baseColor: { h: 10, s: 20, v: 30 } } };
    expect(isThemeSnapshotLike(old)).toBe(true);
    const { result } = hook();
    act(() => { result.current.setStepFactors(STEP_KITS.wide); });
    expect(rootSteps()).toEqual(kitSteps(STEP_KITS.wide));
    act(() => { applyThemeSnapshot(result.current, old); });
    expect(result.current.parameters.stepFactors).toEqual(four(STEP_KITS.default));
    expect(rootSteps()).toEqual(kitSteps(STEP_KITS.default));
  });

  it('a snapshot with no parameters at all also resets the kit (always-reset, like setScale)', () => {
    const { result } = hook({ stepFactors: STEP_KITS.max });
    act(() => { applyThemeSnapshot(result.current, { schemaVersion: 1 }); });
    expect(rootSteps()).toEqual(kitSteps(STEP_KITS.default));
  });

  it('a garbage field is normalized, not rejected: the snapshot validates, applies, and never throws', () => {
    const garbage = { xs: 0.61, sm: 0.8, lg: 1.375, xl: 99 };
    const snap = { schemaVersion: 1 as const, parameters: { stepFactors: garbage } };
    expect(describeThemeSnapshotError(snap)).toBeUndefined();
    const { result } = hook();
    expect(() => act(() => { applyThemeSnapshot(result.current, snap as never); })).not.toThrow();
    expect(result.current.parameters.stepFactors).toEqual(four(normalizeStepFactors(garbage)));
    expect(rootSteps()).toEqual(['0.5', '0.8', '1', '1.4', '2']);
  });

  it('a partial field is filled per step on apply (missing keys never drop the snapshot)', () => {
    const { result } = hook();
    act(() => { applyThemeSnapshot(result.current, { schemaVersion: 1, parameters: { stepFactors: { xs: 0.3 } } } as never); });
    expect(rootSteps()).toEqual(['0.3', '0.75', '1', '1.5', '2']);
  });

  // AMBIGUITY (reported): ruling 4 says "a snapshot never fails or drops because of this field",
  // and also types it as "an optional object of four optional numbers". A value that is not an
  // object at all (or a non-number inside) is read here as covered by "never fails": applied as
  // the default kit / that step's default. If the arbiter rules that a wrong TYPE is a schema
  // rejection, these two tests change; the numeric tests above do not.
  it('a non-object or wrong-typed field is applied as defaults, never rejected', () => {
    for (const bad of ['garbage', 7, null, [1, 2], { xs: '0.3', sm: 0.8 }]) {
      const snap = { schemaVersion: 1 as const, parameters: { stepFactors: bad } };
      const { result, unmount } = hook();
      expect(() => act(() => { applyThemeSnapshot(result.current, snap as never); }), JSON.stringify(bad)).not.toThrow();
      expect(result.current.parameters.stepFactors, JSON.stringify(bad)).toEqual(four(normalizeStepFactors(bad)));
      unmount();
    }
  });

  it('a file carrying a garbage field is read, not rejected', async () => {
    const file = new File([JSON.stringify({ schemaVersion: 1, parameters: { stepFactors: { xs: 9, sm: 0.8, lg: 1.2, xl: 2.5 } } })], 'g.json', { type: 'application/json' });
    await expect(readThemeSnapshotFromFile(file)).resolves.toBeDefined();
  });
});
