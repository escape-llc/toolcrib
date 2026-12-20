/**
 * #1308 step 6, the Z laws for the new spacing sites (contract item 1: "a `spacingGroup` single-factor site per
 * slice; `none` is bare `0`"): the Card's `--ai-card-inset` (on the Card `spacing` group) and the sidebar's
 * `--ai-appshell-sidebar-inset` (on the AppShell `density` group).
 *
 * Laws: Z03 (value = unit x scale x step x factor, steps monotonic, `none` a bare `0`, `md` the identity, scale
 * rescales proportionally), Z07 (value(step) = value(md) x factor(step)), Z09 (not constrained: the names are
 * outside the four token families, checked here by name).
 *
 * Sources: the md value at scale 1 is what the part's inline padding is today, read from the frozen fixture
 * `fixtures/insetPre1308s6.json` (1.5rem for the Card, 0.75rem for the sidebar); STEP_MULTIPLIERS and the formula
 * are the scale laws' (`scale.ts`, owner ruling #1202); one factor means one token.
 *
 * API designed here: the variable names `--ai-card-inset` and `--ai-appshell-sidebar-inset`.
 */
import { describe, it, expect } from 'vitest';
import { STEP_MULTIPLIERS, SIZE5_STEPS } from '../theme/scale';
import { evalTokens, varsFor, type FieldRef } from './testUtils/spacingFields';
import { CARD_INSET_VAR, CARD_PART_PADDING, SIDEBAR_INSET_VAR, SIDEBAR_PART_PADDING } from './testUtils/insetApi';

const SITES: Array<{ name: string; field: FieldRef; variable: string; md: number }> = [
  { name: 'Card', field: { slice: 'card', group: 'spacing', key: 'step' }, variable: CARD_INSET_VAR, md: Number(CARD_PART_PADDING[1]) },
  { name: 'AppShell sidebar', field: { slice: 'appshell', group: 'density', key: 'step' }, variable: SIDEBAR_INSET_VAR, md: Number(SIDEBAR_PART_PADDING[1]) },
  // Accepted extra sites (arbiter, step 6-tests-3): the block side of the longhand padding, which the two-token padding var cannot supply.
  { name: 'Card block', field: { slice: 'card', group: 'spacing', key: 'step' }, variable: '--ai-card-padding-block', md: Number(CARD_PART_PADDING[0]) },
  { name: 'AppShell sidebar block', field: { slice: 'appshell', group: 'density', key: 'step' }, variable: '--ai-appshell-sidebar-padding-block', md: Number(SIDEBAR_PART_PADDING[0]) },
];
const SCALES = [0.5, 1, 1.5, 3];

describe.each(SITES)('Z03, Z07: $name inset ($variable)', ({ field, variable, md }) => {
  it('is emitted, as one token (a single-factor site)', () => {
    const value = varsFor(field, 'md')[variable];
    expect(value, `${variable} is emitted`).toBeTypeOf('string');
    expect(evalTokens(value, 1)).toHaveLength(1);
  });

  it('at md and scale 1 it is the inline inset the part has today (from the fixture)', () => {
    expect(evalTokens(varsFor(field, 'md')[variable], 1)[0]).toBeCloseTo(md, 9);
  });

  it.each([...SIZE5_STEPS])('step %s is md times the step multiplier, at every scale', (step) => {
    const at = evalTokens(varsFor(field, step)[variable], 1)[0];
    expect(at).toBeCloseTo(md * STEP_MULTIPLIERS[step as keyof typeof STEP_MULTIPLIERS], 9);
    for (const k of SCALES) expect(evalTokens(varsFor(field, step)[variable], k)[0], `scale ${k}`).toBeCloseTo(k * at, 9);
  });

  it('none is a bare 0', () => {
    expect(varsFor(field, 'none')[variable]).toBe('0');
  });

  it('steps are monotonic', () => {
    const values = [...SIZE5_STEPS].map((s) => evalTokens(varsFor(field, s)[variable], 1)[0]);
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThan(values[i - 1]);
  });

  it('the name is outside the radius, padding, margin and shadow families that Z09 constrains', () => {
    expect(variable).not.toMatch(/^--ai-(radius|padding|margin|shadow)-/);
  });
});
