/**
 * Issue #1204 wiring (law 7) and law 8. Oracle: the issue's "Wiring" and "Defaults and
 * parameters" ruling text. API choices made here because the ruling names no live setter:
 * `useTheme().setScale(n: number)` exists and `TOOLCRIB_SCALE_STYLE_ID` is exported from
 * '../theme/themeContext' (beside the other TOOLCRIB_*_STYLE_ID constants).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, renderHook, act } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { ThemeProvider, useTheme, TOOLCRIB_SCALE_STYLE_ID } from '../theme/themeContext';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { defaultParameters } from '../theme/defaultParameters';
import { captureThemeSnapshot, applyThemeSnapshot } from '../theme/themePersistence';
import { readThemeSnapshotFromFile } from '../theme/themeFileTransfer';
import { scaleVariables, scaleInitialValuesCSS } from '../theme/scale';

const SCALE_VAR_NAMES = Object.keys(scaleVariables(1));

function rootVar(name: string, doc: Document = document): string {
  return doc.documentElement.style.getPropertyValue(name);
}

function parseRootVars(css: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) out[m[1]] = m[2].trim();
  return out;
}

afterEach(() => {
  document.documentElement.removeAttribute('style');
  document.getElementById(TOOLCRIB_SCALE_STYLE_ID)?.remove();
});

describe('defaultParameters.scale', () => {
  it('is 1 (ruling: the single source for the default)', () => {
    expect(defaultParameters.scale).toBe(1);
  });
});

describe('ThemeProvider writes the scale variables', () => {
  it('puts every scale variable on :root at the default scale', () => {
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    const expected = scaleVariables(defaultParameters.scale);
    for (const name of SCALE_VAR_NAMES) expect(rootVar(name), name).toBe(expected[name]);
    expect(rootVar('--ai-scale')).toBe('1');
  });

  it('honours initialParameters.scale', () => {
    render(<ThemeProvider initialParameters={{ scale: 1.5 }}><div>x</div></ThemeProvider>);
    expect(rootVar('--ai-scale')).toBe('1.5');
  });

  it('changing parameters.scale changes --ai-scale', () => {
    const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    expect(rootVar('--ai-scale')).toBe('1');
    act(() => { result.current.setScale(1.25); });
    expect(result.current.parameters.scale).toBe(1.25);
    expect(rootVar('--ai-scale')).toBe('1.25');
    act(() => { result.current.setScale(0.8); });
    expect(rootVar('--ai-scale')).toBe('0.8');
  });

  it('writes to targetDocument instead of the global document', () => {
    const other = document.implementation.createHTMLDocument('other');
    render(<ThemeProvider targetDocument={other} initialParameters={{ scale: 2 }}><div>x</div></ThemeProvider>);
    expect(rootVar('--ai-scale', other)).toBe('2');
    expect(rootVar('--ai-scale')).toBe('');
  });

  it('injects the @property rules once, under TOOLCRIB_SCALE_STYLE_ID', () => {
    const { rerender } = render(<ThemeProvider><div>x</div></ThemeProvider>);
    rerender(<ThemeProvider><div>y</div></ThemeProvider>);
    const tags = document.querySelectorAll(`#${TOOLCRIB_SCALE_STYLE_ID}`);
    expect(tags.length).toBe(1);
    expect(tags[0].textContent).toBe(scaleInitialValuesCSS());
  });
});

describe('computeServerThemeCSS (law 7, SSR/CSR parity)', () => {
  it('includes every scale variable in rootVariablesCSS at the default scale', () => {
    const vars = parseRootVars(computeServerThemeCSS().rootVariablesCSS);
    const expected = scaleVariables(defaultParameters.scale);
    for (const name of SCALE_VAR_NAMES) expect(vars[name], name).toBe(expected[name]);
  });

  it('reflects initialParameters.scale', () => {
    const vars = parseRootVars(computeServerThemeCSS({ scale: 1.5 }).rootVariablesCSS);
    const expected = scaleVariables(1.5);
    for (const name of SCALE_VAR_NAMES) expect(vars[name], name).toBe(expected[name]);
  });

  it('returns the @property rules as a non-empty scaleCSS', () => {
    const { scaleCSS } = computeServerThemeCSS();
    expect(typeof scaleCSS).toBe('string');
    expect(scaleCSS.length).toBeGreaterThan(0);
    expect(scaleCSS).toBe(scaleInitialValuesCSS());
  });

  it('emits the same scale variables as ThemeProvider for the same scale', () => {
    for (const scale of [1, 0.75, 1.5]) {
      const server = parseRootVars(computeServerThemeCSS({ scale }).rootVariablesCSS);
      render(<ThemeProvider initialParameters={{ scale }}><div>x</div></ThemeProvider>);
      for (const name of SCALE_VAR_NAMES) expect(rootVar(name), `${name} @ ${scale}`).toBe(server[name]);
      document.documentElement.removeAttribute('style');
      document.body.innerHTML = '';
    }
  });
});

describe('scale persistence and file round trip (law 7)', () => {
  it('captureThemeSnapshot includes scale', () => {
    const { result } = renderHook(() => useTheme(), {
      wrapper: ({ children }) => <ThemeProvider initialParameters={{ scale: 1.5 }}>{children}</ThemeProvider>,
    });
    expect(captureThemeSnapshot(result.current).parameters?.scale).toBe(1.5);
  });

  it('survives capture, JSON file, read, and apply on a fresh theme', async () => {
    const first = renderHook(() => useTheme(), {
      wrapper: ({ children }) => <ThemeProvider initialParameters={{ scale: 1.25 }}>{children}</ThemeProvider>,
    });
    const snapshot = captureThemeSnapshot(first.result.current, 'scaled');
    first.unmount();

    const file = new File([JSON.stringify(snapshot)], 'theme.json', { type: 'application/json' });
    const read = await readThemeSnapshotFromFile(file);
    expect(read.parameters?.scale).toBe(1.25);

    const second = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    expect(second.result.current.parameters.scale).toBe(1);
    act(() => { applyThemeSnapshot(second.result.current, read); });
    expect(second.result.current.parameters.scale).toBe(1.25);
    expect(rootVar('--ai-scale')).toBe('1.25');
  });

  it('an imported file without scale yields the default', async () => {
    const file = new File(
      [JSON.stringify({ schemaVersion: 1, parameters: { baseColor: { h: 10, s: 20, v: 30 } } })],
      'old.json',
      { type: 'application/json' },
    );
    const read = await readThemeSnapshotFromFile(file);
    const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    act(() => { applyThemeSnapshot(result.current, read); });
    expect(result.current.parameters.scale ?? defaultParameters.scale).toBe(1);
    expect(rootVar('--ai-scale')).toBe('1');
  });
});

describe('ruling 4: a snapshot without scale resets scale to the default', () => {
  it('resets a non-default scale to defaultParameters.scale when applied', () => {
    const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    act(() => { result.current.setScale(1.25); });
    expect(rootVar('--ai-scale')).toBe('1.25');
    act(() => {
      applyThemeSnapshot(result.current, { schemaVersion: 1, parameters: { baseColor: { h: 10, s: 20, v: 30 } } });
    });
    expect(result.current.parameters.scale).toBe(defaultParameters.scale);
    expect(rootVar('--ai-scale')).toBe(String(defaultParameters.scale));
  });

  it('resets a non-default scale when a file without scale is imported and applied', async () => {
    const file = new File([JSON.stringify({ schemaVersion: 1 })], 'old.json', { type: 'application/json' });
    const read = await readThemeSnapshotFromFile(file);
    const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    act(() => { result.current.setScale(1.25); });
    act(() => { applyThemeSnapshot(result.current, read); });
    expect(result.current.parameters.scale).toBe(1);
    expect(rootVar('--ai-scale')).toBe('1');
  });
});

describe('law 8: no literal sizing rem outside scale.ts and defaultParameters.ts', () => {
  const root = path.resolve(__dirname, '..', '..');
  const themeDir = path.join(root, 'src', 'theme');
  // src/theme source files that existed before this issue (frozen from main f70bc29).
  // Anything else added under src/theme must be free of sizing rem.
  const PRE_EXISTING = new Set([
    'animation.tsx', 'animationKeyframes.ts', 'colorVariant.ts', 'connectedPopoverStyles.ts',
    'controlSize.ts', 'cssContrast.ts', 'cvd.ts', 'defaultParameters.ts', 'harmonies.ts', 'hsv.ts',
    'iconWrapperStyle.ts', 'injectGlobalStyle.ts', 'interactionStyles.ts', 'livingColor.tsx',
    'livingColorStyles.ts', 'margin.ts', 'nonceContext.tsx', 'padding.ts', 'presetThemes.ts',
    'radius.ts', 'registerThemeSlices.ts', 'responsive.ts', 'safeAreaBoundary.ts', 'safeProps.ts',
    'serverThemeCSS.ts', 'shadow.ts', 'slice.ts', 'SliceContextContext.tsx', 'sliceStateMap.ts',
    'StyleDomainContext.tsx', 'subtheme.ts', 'targetDocumentContext.tsx', 'themeContext.tsx',
    'themeFileTransfer.ts', 'themeLibrary.ts', 'themePersistence.ts', 'typography.tsx',
    'useSliceOverrides.ts', 'viewport.ts', 'zIndex.ts', 'zIndexStack.tsx',
  ]);
  const EXEMPT = new Set(['scale.ts', 'defaultParameters.ts']);
  const SIZING_REM = /(?<![\w.])\d*\.?\d+\s*rem\b/;

  it('scale.ts exists and is where the sizing rem lives', () => {
    const src = fs.readFileSync(path.join(themeDir, 'scale.ts'), 'utf8');
    expect(src).toMatch(SIZING_REM);
  });

  it('new src/theme files (added by this issue) contain no literal sizing rem', () => {
    const added = fs
      .readdirSync(themeDir)
      .filter((f) => /\.(ts|tsx)$/.test(f) && !PRE_EXISTING.has(f) && !EXEMPT.has(f));
    for (const f of added) {
      const text = fs.readFileSync(path.join(themeDir, f), 'utf8');
      expect(SIZING_REM.test(text), `${f} contains a literal sizing rem`).toBe(false);
    }
  });
});
