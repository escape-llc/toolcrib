/**
 * Issue #1244: the Avatar shape word becomes a radius ladder plus a `round`
 * boolean (mirroring Progress). Example-based laws.
 *
 * Oracles: the issue's contract and the step-0b rulings. `round` true: the exact
 * string `50%` for every radius incl. none. Otherwise resolveSize('radius', step, 1)
 * (the ladder formula; none = bare `0`), checked also by the independent evaluator
 * in testUtils/cssCalc.ts against STEP_MULTIPLIERS. `round` is accepted only if it
 * is a boolean. The old default (a circle, `50%`) is the regression oracle for
 * "default output equals the component fallback".
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { getSparseVariables } from '../theme/slice';
import { STEP_MULTIPLIERS, SCALE_UNITS, resolveSize, type Size5, type SizeNone } from '../theme/scale';
import { defaultAvatarState, type AvatarSliceState, type AvatarRadius } from '../components/Avatar/AvatarSlice';
import { setTo } from '../theme/patchAlgebra';
import { cornerRaw } from './testUtils/slicesBatch6';
import { stripComments } from './testUtils/cssCalc';
import { evalLength } from './testUtils/radiusBorderFields';
import {
  AVATAR, AVATAR_VALUES, AVATAR_STEPS, ROUND_VALUE, REM_LITERAL, sliceOf, avatarVars, avatarRadius, avatarRadiusRaw, unknownRadius, nonBooleanRound,
} from './testUtils/avatarFields';

const ROOT = path.resolve(__dirname, '..');
const REPO = path.resolve(ROOT, '..');
const RADIUS_UNIT = parseFloat(SCALE_UNITS.radius);

type Eq<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

describe('the state type (type-level, checked by tsc)', () => {
  it('AvatarSliceState is exactly { corner: round | rounded with a Size5 | none radius } (#1308 step 7 batch 6: the flat radius and round became the sum)', () => {
    type Corner = AvatarSliceState['corner'];
    const checks: true[] = [
      true as Eq<AvatarRadius, Size5 | SizeNone>,
      true as Eq<keyof AvatarSliceState, 'corner'>,
      true as Eq<Corner extends { kind: 'rounded'; radius: infer R } ? R : never, Size5 | SizeNone>,
      true as Eq<Corner['kind'], 'round' | 'rounded'>,
    ];
    expect(checks).toHaveLength(4);
  });
});

describe('defaults', () => {
  it('the exported default state is { corner: { kind: round } } (the old { radius: md, round: true })', () => {
    expect(defaultAvatarState).toEqual({ corner: { kind: 'round' } });
  });

  it('the registered slice default is that same state', () => {
    expect(sliceOf(AVATAR.slice).defaultState).toEqual({ corner: { kind: 'round' } });
  });

  it('the default output is exactly 50%', () => {
    const s = sliceOf(AVATAR.slice);
    expect((s.getCSSVariables(s.defaultState) as Record<string, string>)[AVATAR.variable]).toBe(ROUND_VALUE);
  });

  it('the slice emits exactly the one variable', () => {
    expect(Object.keys(avatarVars({}))).toEqual([AVATAR.variable]);
  });

  it('the default output equals the component fallback var(--ai-avatar-radius, <fallback>) in Avatar.tsx', () => {
    const src = stripComments(fs.readFileSync(path.join(ROOT, 'components/Avatar/Avatar.tsx'), 'utf8'));
    const m = /var\(\s*--ai-avatar-radius\s*,\s*([^)]+?)\s*\)/.exec(src);
    expect(m, 'Avatar.tsx has a var(--ai-avatar-radius, fallback)').not.toBeNull();
    expect(m![1]).toBe(avatarRadius({}));
  });
});

describe('round true: exactly 50%, whatever the radius', () => {
  it('every radius value, none included, gives exactly 50%', () => {
    for (const r of AVATAR_VALUES) expect(avatarRadius({ round: true, radius: r }), r).toBe(ROUND_VALUE);
  });

  it('round wins over none and over junk radius', () => {
    expect(avatarRadius({ round: true, radius: 'none' })).toBe('50%');
    for (const bad of unknownRadius()) expect(avatarRadius({ round: true, radius: bad }), JSON.stringify(bad)).toBe('50%');
  });

  it('round defaults to true: a radius without round changes nothing visible', () => {
    for (const r of AVATAR_VALUES) expect(avatarRadiusRaw({ radius: r }), r).toBe('50%');
    expect(avatarRadiusRaw({})).toBe('50%');
  });
});

describe('round false: the radius ladder', () => {
  const flat = (r: unknown) => avatarRadius({ round: false, radius: r });

  it('each step is resolveSize("radius", step, 1), and none is the bare 0', () => {
    for (const s of AVATAR_STEPS) expect(flat(s), s).toBe(resolveSize('radius', s as Size5, 1));
    expect(flat('none')).toBe('0');
    expect(flat('none')).toBe(resolveSize('radius', 'none', 1));
  });

  it('never the round value, and never a rem literal', () => {
    for (const s of AVATAR_VALUES) {
      expect(flat(s), s).not.toBe(ROUND_VALUE);
      expect(flat(s), s).not.toMatch(/%/);
      expect(flat(s), s).not.toMatch(REM_LITERAL);
    }
  });

  it('md is the radius unit at scale 1 and the ratio law holds for the five steps', () => {
    expect(evalLength(flat('md'))).toBeCloseTo(RADIUS_UNIT, 9);
    const md = evalLength(flat('md'));
    for (const s of AVATAR_STEPS) expect(evalLength(flat(s)) / md, s).toBeCloseTo(STEP_MULTIPLIERS[s as Size5], 9);
  });

  it('none < xs < sm < md < lg < xl, strictly, at several scales', () => {
    for (const k of [0.5, 1, 2, 3]) {
      const seq = AVATAR_VALUES.map((s) => evalLength(flat(s), k));
      expect(seq[0]).toBe(0);
      for (let i = 1; i < seq.length; i++) expect(seq[i], `${AVATAR_VALUES[i]} @${k}`).toBeGreaterThan(seq[i - 1]);
    }
  });

  it('an invalid radius falls back to the default radius (md), not to a circle and not through', () => {
    for (const bad of unknownRadius()) {
      expect(() => flat(bad), JSON.stringify(bad)).not.toThrow();
      expect(flat(bad), JSON.stringify(bad)).toBe(resolveSize('radius', 'md', 1));
    }
  });

  it('a persisted state with round false and no radius key falls back to the default radius', () => {
    expect(avatarRadiusRaw({ round: false })).toBe(resolveSize('radius', 'md', 1));
  });
});

describe('both round values are enumerated: only the boolean true gives 50%', () => {
  it('round in {true, false} x every radius value', () => {
    for (const round of [true, false]) {
      for (const r of AVATAR_VALUES) {
        const v = avatarRadius({ round, radius: r });
        if (round) expect(v, `true ${r}`).toBe('50%');
        else expect(v, `false ${r}`).toBe(resolveSize('radius', r as Size5 | SizeNone, 1));
      }
    }
  });

  it('a non-boolean round becomes the default (true), never coerced by truthiness', () => {
    for (const bad of nonBooleanRound()) {
      expect(() => avatarRadius({ round: bad, radius: 'lg' }), String(bad)).not.toThrow();
      expect(avatarRadius({ round: bad, radius: 'lg' }), `round=${JSON.stringify(bad)}`).toBe('50%');
    }
  });

  it('the fallback for an unknown tag is the default corner, round', () => {
    expect(defaultAvatarState.corner.kind).toBe('round');
    expect(cornerRaw('false', 'lg')).toEqual({ kind: 'false', radius: 'lg' });
  });
});

describe('global corner-radius mode: Avatar radius with round false does not follow it', () => {
  it('the slice output is pure: it does not read --ai-radius-md', () => {
    for (const s of AVATAR_VALUES) expect(avatarRadius({ round: false, radius: s })).not.toMatch(/--ai-radius-/);
  });
});

describe('sparse overrides (getSparseVariables)', () => {
  const slice = () => sliceOf(AVATAR.slice);
  const sparse = (patch: unknown) => getSparseVariables(slice(), patch as never);
  const corner = (round: unknown, radius?: unknown) => ({ corner: setTo(cornerRaw(round, radius)) });
  /** A patch of the radius alone: it acts on the rounded fiber, so under a round theme it shows nothing. */
  const radiusOnly = (r: unknown) => ({ corner: { kind: 'fiber', fibers: { rounded: { radius: setTo(r) } } } });

  it('fieldVars maps the corner to --ai-avatar-radius', () => {
    expect(slice().fieldVars).toEqual({ corner: [AVATAR.variable] });
  });

  it('flipping to rounded emits exactly the one variable, with the default radius md; round is 50%', () => {
    const out = sparse(corner(false, 'md'));
    expect(Object.keys(out)).toEqual([AVATAR.variable]);
    expect(out[AVATAR.variable]).toBe(resolveSize('radius', 'md', 1));
    expect(sparse(corner(true))[AVATAR.variable]).toBe('50%');
  });

  it('a radius patch alone under the default (round) shows nothing: the value stays 50%', () => {
    for (const r of AVATAR_VALUES) {
      const out = sparse(radiusOnly(r));
      expect(Object.keys(out)).toEqual([AVATAR.variable]);
      expect(out[AVATAR.variable], r).toBe('50%');
    }
  });

  it('rounded with a radius shows the ladder value', () => {
    expect(sparse(corner(false, 'lg'))[AVATAR.variable]).toBe(resolveSize('radius', 'lg', 1));
    expect(sparse(corner(false, 'none'))[AVATAR.variable]).toBe('0');
  });

  it('round with a stray radius is still round (the round fiber has no radius)', () => {
    expect(sparse(corner(true, 'xl'))[AVATAR.variable]).toBe('50%');
    expect(sparse(corner(true, 'none'))[AVATAR.variable]).toBe('50%');
  });

  it('nothing provided emits nothing', () => {
    expect(sparse({})).toEqual({});
    expect(sparse({ corner: undefined })).toEqual({});
  });

  it('an invalid radius in an override does not throw and falls back like the full output', () => {
    for (const w of unknownRadius()) {
      expect(() => sparse(corner(false, w)), String(w)).not.toThrow();
      expect(sparse(corner(false, w)), String(w)).toEqual(sparse(corner(false, 'md')));
    }
  });
});

describe('source scan: AvatarSlice.tsx and the removed shape vocabulary', () => {
  const sliceSrc = () => stripComments(fs.readFileSync(path.join(ROOT, 'components/Avatar/AvatarSlice.tsx'), 'utf8'));

  it('AvatarSlice.tsx has exactly one 50% literal', () => {
    expect(sliceSrc().match(/50%/g) ?? []).toHaveLength(1);
  });

  it('AvatarSlice.tsx has no 0rem and no other rem literal', () => {
    expect(sliceSrc()).not.toMatch(/\b0rem\b/);
    expect(sliceSrc()).not.toMatch(REM_LITERAL);
  });

  it('AvatarSlice.tsx has no shape key or old shape words', () => {
    const src = sliceSrc();
    expect(src).not.toMatch(/\bshape\b/i);
    expect(src).not.toMatch(/rounded-square/);
    expect(src).not.toMatch(/\bcircle\b/);
  });

  const OLD_TYPE = 'Avatar' + 'Shape';
  function walk(dir: string, out: string[] = []): string[] {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, out);
      else if (/\.(tsx?|jsx?|md|json|txt|hbs|css|html)$/i.test(e.name)) out.push(p);
    }
    return out;
  }

  it('the old shape type name appears nowhere under src/, demo/ or ai-docs/', () => {
    const hits: string[] = [];
    for (const top of ['src', 'demo', 'ai-docs']) {
      const dir = path.join(REPO, top);
      if (!fs.existsSync(dir)) continue;
      for (const f of walk(dir)) {
        if (fs.readFileSync(f, 'utf8').includes(OLD_TYPE)) hits.push(path.relative(REPO, f).replace(/\\/g, '/'));
      }
    }
    expect(hits).toEqual([]);
  });

  it('the Avatar component source and the editor control no longer use a shape state key', () => {
    // raw text on purpose: the prop doc comment flows into the manifest, so it must be reworded too (ruling "Missed edits")
    const avatar = fs.readFileSync(path.join(ROOT, 'components/Avatar/Avatar.tsx'), 'utf8');
    expect(avatar).not.toMatch(/\bshape\b/i);
    const editor = fs.readFileSync(path.join(ROOT, 'components/ThemeEditor/sliceEditorControls.tsx'), 'utf8');
    expect(editor).not.toMatch(/state\.shape\b/);
    expect(editor).not.toMatch(/Avatar Shape/);
  });
});
