/**
 * Issue #1214 (phase 2D): Progress track radius (Size5 + none, plus `round`) and
 * HoverCard/Popup border (Size3 + none) move onto the scale.
 */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { evalCss } from './testUtils/cssCalc';
import { scaleVariables, STEP_MULTIPLIERS, SIZE5_STEPS, SIZE3_STEPS } from '../theme/scale';
import { getProgressVariables, defaultProgressState } from '../components/Progress/ProgressSlice';
import { getHoverCardVariables, defaultHoverCardState } from '../components/HoverCard/HoverCardSlice';
import { getPopupVariables, defaultPopupState } from '../components/Overlay/PopupSlice';
import { SLICE_EDITOR_CONTROLS } from '../components/ThemeEditor/sliceEditorControls';
import { Progress } from '../components/Progress/Progress';

const vars = (scale = 1) => scaleVariables(scale);
const radius = (state: object, scale = 1) =>
  evalCss(getProgressVariables({ ...defaultProgressState, ...state } as never)['--ai-progress-radius'], vars(scale));
const REM = 0.375; // old `rounded` at default corner mode; evaluator reports rem

describe('Progress radius', () => {
  it('defaults to md + round', () => {
    expect(defaultProgressState).toEqual({ trackRadius: 'md', round: true });
  });
  it('round pill is exactly 0.625rem at scale 1 and ignores the ladder', () => {
    for (const s of [...SIZE5_STEPS, 'none'])
      expect(radius({ trackRadius: s, round: true })).toBeCloseTo(0.625, 10);
    expect(radius({ round: true }, 2)).toBeCloseTo(1.25, 10);
  });
  it('not round: md is the old rounded radius, steps follow the multipliers, none is bare 0', () => {
    expect(radius({ round: false, trackRadius: 'md' })).toBeCloseTo(REM, 10);
    for (const s of SIZE5_STEPS) expect(radius({ round: false, trackRadius: s })).toBeCloseTo(REM * STEP_MULTIPLIERS[s], 10);
    expect(getProgressVariables({ trackRadius: 'none', round: false })['--ai-progress-radius']).toBe('0');
  });
  it('legacy and unknown values fall back to the field defaults', () => {
    for (const bad of ['sharp', 'rounded', 'pill', 7, undefined, null]) {
      const v = getProgressVariables({ trackRadius: bad, round: false } as never)['--ai-progress-radius'];
      expect(v).toBe(getProgressVariables({ trackRadius: 'md', round: false })['--ai-progress-radius']);
    }
    expect(getProgressVariables({ trackRadius: 'lg', round: 'yes' } as never)['--ai-progress-radius']).toBe(
      getProgressVariables({ trackRadius: 'lg', round: true })['--ai-progress-radius'],
    );
  });
  it('Progress paints the bare variable (no rem fallback)', () => {
    render(<Progress value={30} aria-label="p" />);
    const track = screen.getByRole('progressbar').firstElementChild as HTMLElement;
    expect(track.style.borderRadius).toBe('var(--ai-progress-radius)');
  });
});

describe.each([
  ['HoverCard', getHoverCardVariables, defaultHoverCardState, '--ai-hovercard-border'],
  ['Popup', getPopupVariables, defaultPopupState, '--ai-popup-border'],
] as const)('%s border', (_n, get, def, key) => {
  const out = (b: unknown) => (get as (s: unknown) => Record<string, string>)({ ...def, borderStyle: b })[key];
  it('default md is the old 0.0625rem solid border', () => {
    expect(def.borderStyle).toBe('md');
    const m = out('md').match(/^(calc\(.*\)) solid var\(--ai-border, #e5e7eb\)$/);
    expect(m).not.toBeNull();
    expect(evalCss(m![1], vars())).toBeCloseTo(0.0625, 10);
  });
  it('steps scale with the multipliers and --ai-scale; none is the bare word', () => {
    for (const s of SIZE3_STEPS) {
      const m = out(s).match(/^(calc\(.*\)) solid/)!;
      expect(evalCss(m[1], vars())).toBeCloseTo(0.0625 * STEP_MULTIPLIERS[s], 10);
      expect(evalCss(m[1], vars(2))).toBeCloseTo(0.125 * STEP_MULTIPLIERS[s], 10);
    }
    expect(out('none')).toBe('none');
  });
  it('legacy and unknown values fall back to md', () => {
    for (const bad of ['bordered', 'borderless', 'xl', 3, undefined]) expect(out(bad)).toBe(out('md'));
  });
});

describe('Theme Editor controls', () => {
  function Host({ id }: { id: string }) {
    const [s, setS] = useState<Record<string, unknown>>({});
    const def = id === 'progress' ? defaultProgressState : id === 'popup' ? defaultPopupState : defaultHoverCardState;
    const cur = { ...def, ...s };
    return (
      <>
        {(SLICE_EDITOR_CONTROLS[id] as unknown as (s: unknown, o: (n: Record<string, unknown>) => void) => ReactNode)(cur, setS)}
        <output data-testid="state">{JSON.stringify(cur)}</output>
      </>
    );
  }
  const labels = () => within(screen.getByRole('listbox')).getAllByRole('option').map((o) => (o.textContent ?? '').replace(/(?<=\b(?:xs|sm|md|lg|xl|none))\s*\S*$/, '').trim());

  it('Progress: ladder Select with step-name labels plus a Round toggle', () => {
    render(<Host id="progress" />);
    fireEvent.click(screen.getByRole('combobox'));
    expect(labels().map((l) => l.toLowerCase())).toEqual(['none', 'xs', 'sm', 'md', 'lg', 'xl']);
    fireEvent.click(screen.getAllByRole('option').find((o) => /^lg/.test(o.textContent ?? ''))!);
    expect(screen.getByTestId('state').textContent).toContain('"trackRadius":"lg"');
    const toggle = screen.getByRole('switch', { name: /round/i });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(toggle);
    expect(screen.getByTestId('state').textContent).toContain('"round":false');
  });
  it.each(['hoverCard', 'popup'])('%s: border Select offers none, sm, md, lg', (id) => {
    render(<Host id={id} />);
    const combos = screen.getAllByRole('combobox');
    fireEvent.click(combos[1]);
    expect(labels().map((l) => l.toLowerCase())).toEqual(['none', 'sm', 'md', 'lg']);
    fireEvent.click(screen.getAllByRole('option').find((o) => /^none/i.test(o.textContent ?? ''))!);
    expect(screen.getByTestId('state').textContent).toContain('"borderStyle":"none"');
  });
});

describe('no rem fallbacks for the migrated fields', () => {
  const read = (p: string) => fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8');
  it.each([
    'components/Progress/Progress.tsx',
    'components/Meter/Meter.tsx',
    'components/HoverCard/HoverCard.tsx',
    'components/Overlay/Popup.tsx',
  ])('%s has no var(--ai-progress-radius|hovercard-border|popup-border, ...) fallback', (f) => {
    expect(read(f)).not.toMatch(/var\(--ai-(progress-radius|hovercard-border|popup-border)\s*,/);
  });
  it.each(['components/Progress/ProgressSlice.tsx', 'components/HoverCard/HoverCardSlice.tsx', 'components/Overlay/PopupSlice.tsx'])(
    '%s has no rem literal',
    (f) => {
      const code = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(code).not.toMatch(/\d(\.\d+)?rem\b/);
    },
  );
});
