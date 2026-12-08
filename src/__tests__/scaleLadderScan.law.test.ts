/**
 * Issue #1221 (campaign #1202, phase 3): the two scan laws.
 *
 * Law A, "every enum field is on a ladder or declared off it". A compiler walk with the
 * type checker over every exported `*SliceState` interface under src/components and
 * src/theme. A field that resolves to a union of string literals (aliases and inline
 * unions flattened) is either exactly Size5 / Size3 (alone or plus 'none'), or listed in
 * NOT_ON_A_LADDER with a category and a non-empty reason. Stale entries, entries whose
 * field is now on a ladder, unknown categories and empty reasons fail.
 *
 * Law B, "no new literal rem in a slice". A ratchet over components/**\/*Slice.tsx and
 * every non-test source file in theme/ except scale.ts. Every `<number>rem` token in code
 * (not comments; including 0rem, negatives, template-literal and var() fallbacks) is on
 * the allowlist with an exact per-file count. A new literal, a changed count or a stale
 * entry fails.
 *
 * Oracles: the issue's registers and rulings (#1221 body plus "Amendments after step 0b");
 * what an enum field is comes from TypeScript's own type information. The register and the
 * allowlist below are transcribed from the issue; the scanners are test helpers
 * (testUtils/ladderScan.ts) and are themselves proven below with seeded counter-examples.
 * Where the real interface name differs from the issue's shorthand, the real name is used
 * and noted at the entry.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SIZE3_STEPS, SIZE5_STEPS } from '../theme/scale';
import {
  loadTs, lawAFiles, lawBFiles, createProgram, censusSliceStates, censusOfSources, checkLadderLaw, ladderOf, scanRemLiterals, scanFiles,
  checkRemLaw, rel, REPO_ROOT, SIZE3, SIZE5, CATEGORIES_A, CATEGORIES_B, type RegisterEntry, type AllowEntry, type Census,
} from './testUtils/ladderScan';

const ts = loadTs();

// ---------------------------------------------------------------- the registers

const r = (key: string, category: (typeof CATEGORIES_A)[number], reason: string): RegisterEntry => ({ key, category, reason });

const NOT_ON_A_LADDER: RegisterEntry[] = [
  r('ButtonSliceState.fontWeight', 'css-passthrough', 'CSS font-weight keyword passed through, not a size'),
  r('LabelSliceState.weight', 'css-passthrough', 'CSS font-weight keyword passed through, not a size'),
  r('GallerySliceState.thumbnailAspectRatio', 'css-passthrough', 'aspect-ratio keyword, not a size'),
  r('DrawerSliceState.width', 'css-passthrough', 'mixed presets plus viewport-width lengths, not one ladder'),
  r('DrawerSliceState.position', 'css-passthrough', 'screen edge, a placement not a size'),
  // The issue says `DataTableSlice.borderStyle`; the interface in DataTableSlice.tsx is named TableSliceState.
  r('TableSliceState.borderStyle', 'css-passthrough', 'grid / horizontal / none line layout, not a size'),

  r('AccordionSliceState.variant', 'kind', 'visual variant'),
  r('TabSliceState.variant', 'kind', 'visual variant'),
  r('CardSliceState.headerStyle', 'kind', 'header treatment kind'),
  r('KbdSliceState.appearance', 'kind', 'raised or flat kind'),
  r('ViewerSliceState.captionStyle', 'kind', 'caption treatment kind'),
  r('ToastSliceState.accentStyle', 'kind', 'stripe or border-only kind'),
  r('SliderSliceState.thumbShape', 'kind', 'cap or round shape kind'),
  r('AvatarSliceState.shape', 'kind', 'circle, rounded-square or square shape kind'),
  r('ChartSliceState.gridStyle', 'kind', 'grid visible or hidden'),
  r('LivingColorSliceState.enabled', 'kind', 'on or off switch'),

  r('AccordionSliceState.panelAnimation', 'animation-kind', 'animation kind'),
  r('StepperSliceState.stepTransition', 'animation-kind', 'transition kind'),
  r('TabSliceState.panelTransition', 'animation-kind', 'transition kind'),
  r('AnimationSliceState.preset', 'animation-kind', 'motion preset'),
  r('AnimationSliceState.reducedMotion', 'animation-kind', 'reduced-motion policy'),

  r('CarouselSliceState.dotActiveSubtheme', 'color-role', 'subtheme color role'),
  r('TabSliceState.activeSubtheme', 'color-role', 'subtheme color role'),
  r('TooltipSliceState.theme', 'color-role', 'tooltip color role'),

  r('TypographySliceState.fontFamily', 'font-choice', 'a font family choice'),
  r('TypographySliceState.monoFamily', 'font-choice', 'a mono font family choice'),

  r('ViewportSliceState.mode', 'mode', 'viewport inset mode'),
];

const a = (file: string, literal: string, count: number, category: (typeof CATEGORIES_B)[number], reason: string): AllowEntry => ({
  file, literal, count, category, reason,
});
const HAIR = 'fixed 1px-class rule line; not a sizer (U ruling: stays unscaled)';
const TYPO = 'literal rem font-size map; typography-owned, conversion is a separate ticket (U ruling)';
const GLOBAL = 'global token in src/theme';

const REM_ALLOWLIST: AllowEntry[] = [
  a('components/Accordion/AccordionSlice.tsx', '0.0625rem', 1, 'hairline', HAIR),
  a('components/Card/CardSlice.tsx', '0.0625rem', 1, 'hairline', HAIR),
  a('components/DataTable/DataTableSlice.tsx', '0.0625rem', 2, 'hairline', HAIR),
  a('components/TabStrip/TabSlice.tsx', '0.0625rem', 1, 'hairline', HAIR),

  a('components/Avatar/AvatarSlice.tsx', '0rem', 1, 'shape', 'square shape: zero radius literal'),

  a('components/CommandPalette/CommandPaletteSlice.tsx', '21.875rem', 1, 'passthrough', 'free CSS max-height'),
  a('components/Overlay/DrawerSlice.tsx', '20rem', 1, 'passthrough', 'width preset'),
  a('components/Overlay/DrawerSlice.tsx', '26rem', 1, 'passthrough', 'width preset'),
  a('components/Overlay/DrawerSlice.tsx', '36rem', 1, 'passthrough', 'width preset'),

  a('components/Kbd/KbdSlice.tsx', '0.125rem', 1, 'kind-depth', 'raised key depth'),
  a('components/Kbd/KbdSlice.tsx', '0.0625rem', 1, 'kind-depth', 'flat key edge'),
  a('components/Toast/ToastSlice.tsx', '0.3125rem', 1, 'kind-depth', 'stripe width'),
  a('components/Toast/ToastSlice.tsx', '0rem', 1, 'kind-depth', 'border-only kind has no stripe'),
  a('components/Form/SliderSlice.tsx', '0.125rem', 2, 'kind-depth', 'cap-face gradient, two stops in one template'),
  a('components/TabStrip/TabSlice.tsx', '0.125rem', 1, 'kind-depth', 'active underline thickness'),

  a('components/Stepper/StepperSlice.tsx', '0.75rem', 1, 'typography', TYPO),
  a('components/Stepper/StepperSlice.tsx', '0.875rem', 1, 'typography', TYPO),
  a('components/Stepper/StepperSlice.tsx', '1rem', 1, 'typography', TYPO),
  a('components/TabStrip/TabSlice.tsx', '0.75rem', 1, 'typography', TYPO),
  a('components/TabStrip/TabSlice.tsx', '0.875rem', 1, 'typography', TYPO),
  a('components/TabStrip/TabSlice.tsx', '1rem', 1, 'typography', TYPO),
  a('components/Tooltip/TooltipSlice.tsx', '0.75rem', 1, 'typography', TYPO),
  a('components/Tooltip/TooltipSlice.tsx', '0.8125rem', 1, 'typography', TYPO),

  // src/theme global tokens. The issue's table names the files and what each holds but gives no
  // counts; the counts here come from running the scan (see the report), not from the issue.
  a('theme/animation.tsx', '-0.125rem', 1, 'global-token', `${GLOBAL}: hover transform`),
  a('theme/animation.tsx', '-0.25rem', 1, 'global-token', `${GLOBAL}: hover transform`),
  a('theme/animation.tsx', '0.5rem', 1, 'global-token', `${GLOBAL}: hover shadow`),
  a('theme/animation.tsx', '1rem', 1, 'global-token', `${GLOBAL}: hover shadow`),
  a('theme/animationKeyframes.ts', '1.5rem', 1, 'global-token', `${GLOBAL}: glow`),
  a('theme/animationKeyframes.ts', '0.25rem', 1, 'global-token', `${GLOBAL}: glow`),
  a('theme/connectedPopoverStyles.ts', '0.5rem', 1, 'global-token', `${GLOBAL}: radius fallback`),
  a('theme/harmonies.ts', '0.125rem', 2, 'global-token', `${GLOBAL}: focus ring width and offset`),
  a('theme/interactionStyles.ts', '0.125rem', 4, 'global-token', `${GLOBAL}: focus ring fallbacks and radius fallback`),
  a('theme/interactionStyles.ts', '0.0625rem', 2, 'global-token', `${GLOBAL}: padding and offset`),
  a('theme/viewport.ts', '0rem', 4, 'global-token', `${GLOBAL}: four viewport insets`),
];

// ------------------------------------------------------------------- Law A

describe('Law A on the real source: every enum field is on a ladder or declared off it', () => {
  const census = censusSliceStates(ts, createProgram(ts, lawAFiles()), (f) => /[\\/]src[\\/](components|theme)[\\/]/.test(f));

  it('the compiler walk finds the interfaces, including the five declared outside a *Slice.tsx file', () => {
    expect(census.interfaces.size).toBeGreaterThanOrEqual(45);
    for (const name of ['AnimationSliceState', 'LivingColorSliceState', 'TypographySliceState', 'ViewportSliceState']) {
      expect(census.interfaces.has(name), name).toBe(true);
    }
    // alias-typed enum fields (misreading 1) are resolved, not skipped
    expect(census.interfaces.get('AccordionSliceState')!.fields.get('variant')!.members).toEqual(['bordered', 'cards', 'ghost']);
    expect(census.interfaces.get('TabSliceState')!.fields.get('variant')!.members).toEqual(['cards', 'pills', 'segment', 'underline']);
  });

  it('the register is exactly the issue\'s corrected list (27 entries) with valid categories and reasons', () => {
    expect(NOT_ON_A_LADDER).toHaveLength(27);
    for (const e of NOT_ON_A_LADDER) {
      expect(CATEGORIES_A as readonly string[]).toContain(e.category);
      expect(e.reason.trim().length).toBeGreaterThan(0);
    }
  });

  it('holds: no enum field outside both places, no stale entry, no entry now on a ladder', () => {
    expect(checkLadderLaw(census, NOT_ON_A_LADDER)).toEqual([]);
  });

  it('the ladder sets here agree with scale.ts', () => {
    expect([...SIZE5].sort()).toEqual([...SIZE5_STEPS].sort());
    expect([...SIZE3].sort()).toEqual([...SIZE3_STEPS].sort());
  });

  it('DrawerSliceState.width (a mixed union) resolves as an enum that is NOT on a ladder', () => {
    const m = census.interfaces.get('DrawerSliceState')!.fields.get('width')!.members!;
    expect(m).toContain('full');
    expect(ladderOf(m)).toBeNull();
  });

  // Seeded drift against the real census: each mutation of the register must be caught.
  it('fails when a register entry is removed (an unregistered enum field)', () => {
    const without = NOT_ON_A_LADDER.filter((e) => e.key !== 'AvatarSliceState.shape');
    expect(checkLadderLaw(census, without).join('\n')).toMatch(/AvatarSliceState\.shape.*neither on a ladder nor in NOT_ON_A_LADDER/);
  });
  it('fails for an entry whose interface no longer exists (misreading 3, whole-interface case)', () => {
    const bad = [...NOT_ON_A_LADDER, r('GoneSliceState.x', 'kind', 'was removed')];
    expect(checkLadderLaw(census, bad).join('\n')).toMatch(/GoneSliceState\.x.*stale/);
  });
  it('fails for an entry whose field no longer exists on a surviving interface (misreading 3)', () => {
    const bad = [...NOT_ON_A_LADDER, r('AvatarSliceState.renamedField', 'kind', 'was renamed')];
    expect(checkLadderLaw(census, bad).join('\n')).toMatch(/AvatarSliceState\.renamedField.*stale/);
  });
  it('fails for an entry whose field is now on a ladder (misreading 3, moved case)', () => {
    const bad = [...NOT_ON_A_LADDER, r('CardSliceState.padding', 'kind', 'padding is a Size5 | none ladder')];
    expect(checkLadderLaw(census, bad).join('\n')).toMatch(/CardSliceState\.padding.*now on a ladder/);
  });
  it('fails for an entry whose field is not an enum at all (synthetic: boolean, number, plain string)', () => {
    const c = censusOfSources(ts, { 'a.ts': `export interface FooSliceState { on: boolean; n: number; s: string; e: 'a' | 'b' }` });
    for (const f of ['on', 'n', 's']) {
      expect(checkLadderLaw(c, [r('FooSliceState.e', 'kind', 'ok'), r(`FooSliceState.${f}`, 'kind', 'x')]).join('\n')).toMatch(new RegExp(`FooSliceState\\.${f}.*stale`));
    }
  });
  it('fails for a missing, empty or unknown category and for an empty or blank reason (misreading 7)', () => {
    const base = NOT_ON_A_LADDER.filter((e) => e.key !== 'AvatarSliceState.shape');
    expect(checkLadderLaw(census, [...base, { key: 'AvatarSliceState.shape', category: 'whatever', reason: 'x' }]).join('\n')).toMatch(/unknown category/);
    expect(checkLadderLaw(census, [...base, { key: 'AvatarSliceState.shape', category: '', reason: 'x' }]).join('\n')).toMatch(/unknown category/);
    expect(checkLadderLaw(census, [...base, { key: 'AvatarSliceState.shape', category: 'kind', reason: '' }]).join('\n')).toMatch(/empty reason/);
    expect(checkLadderLaw(census, [...base, { key: 'AvatarSliceState.shape', category: 'kind', reason: '   ' }]).join('\n')).toMatch(/empty reason/);
  });
  it('fails for a duplicate register key', () => {
    expect(checkLadderLaw(census, [...NOT_ON_A_LADDER, NOT_ON_A_LADDER[0]]).join('\n')).toMatch(/duplicate/);
  });
});

describe('Law A scanner self-tests (seeded counter-examples built in memory)', () => {
  const unregistered = (c: Census) => checkLadderLaw(c, []);

  it('an exported interface with an unregistered inline enum field is reported', () => {
    const c = censusOfSources(ts, { 'a.ts': `export interface FooSliceState { mode: 'a' | 'b'; n: number; on: boolean; label: string }` });
    expect(unregistered(c)).toEqual([expect.stringContaining('FooSliceState.mode')]);
  });
  it('an alias-typed enum field is resolved (misreading 1)', () => {
    const c = censusOfSources(ts, { 'a.ts': `type Variant = 'x' | 'y' | 'z';\nexport interface FooSliceState { variant: Variant }` });
    expect(c.interfaces.get('FooSliceState')!.fields.get('variant')!.members).toEqual(['x', 'y', 'z']);
    expect(unregistered(c)).toHaveLength(1);
  });
  it('an alias of an alias, an optional field and an imported alias are resolved', () => {
    const c = censusOfSources(ts, {
      't.ts': `export type Inner = 'p' | 'q'; export type Outer = Inner | 'r';`,
      'a.ts': `import type { Outer } from './t';\nexport interface FooSliceState { a?: Outer; b: Outer | undefined }`,
    });
    expect(c.interfaces.get('FooSliceState')!.fields.get('a')!.members).toEqual(['p', 'q', 'r']);
    expect(c.interfaces.get('FooSliceState')!.fields.get('b')!.members).toEqual(['p', 'q', 'r']);
  });
  it('interfaces in any file are seen, not only *Slice files; non-exported and non-SliceState names are ignored', () => {
    const c = censusOfSources(ts, {
      'viewport.ts': `export interface OddSliceState { k: 'a' | 'b' }`,
      'private.ts': `interface HiddenSliceState { k: 'a' | 'b' }\nexport interface Other { k: 'a' | 'b' }\nexport const x = 1;`,
    });
    expect([...c.interfaces.keys()]).toEqual(['OddSliceState']);
  });
  it('an inherited enum field is seen', () => {
    const c = censusOfSources(ts, { 'a.ts': `interface Base { k: 'a' | 'b' }\nexport interface FooSliceState extends Base { n: number }` });
    expect(c.interfaces.get('FooSliceState')!.fields.get('k')!.members).toEqual(['a', 'b']);
  });
  it('classifies ladders by set equality (misreading 2)', () => {
    expect(ladderOf(['xs', 'sm', 'md', 'lg', 'xl'])).toBe('Size5');
    expect(ladderOf(['xl', 'lg', 'md', 'sm', 'xs', 'none'])).toBe('Size5|none');
    expect(ladderOf(['sm', 'md', 'lg'])).toBe('Size3');
    expect(ladderOf(['none', 'sm', 'md', 'lg'])).toBe('Size3|none');
    expect(ladderOf(['sm', 'md', 'lg', 'xl', 'banana'])).toBeNull();
    expect(ladderOf(['xs', 'sm', 'md', 'lg', 'xl', 'banana'])).toBeNull();
    expect(ladderOf(['sm', 'md', 'lg', 'xl'])).toBeNull();
    expect(ladderOf(['xs', 'sm', 'md', 'lg'])).toBeNull();
    expect(ladderOf(['md', 'none'])).toBeNull();
    expect(ladderOf(['sm', 'md', 'lg', 'xl', 'none', 'banana'])).toBeNull();
  });
  it('a field typed \'sm\'|\'md\'|\'lg\'|\'xl\'|\'banana\' (contains md) is an unregistered enum (misreading 2)', () => {
    const c = censusOfSources(ts, { 'a.ts': `export interface FooSliceState { s: 'sm' | 'md' | 'lg' | 'xl' | 'banana' }` });
    expect(unregistered(c)).toHaveLength(1);
  });
  it('a hand-rolled union with exactly the Size5 members, or Size3 plus none, is on a ladder', () => {
    const c = censusOfSources(ts, { 'a.ts': `export interface FooSliceState { a: 'xs'|'sm'|'md'|'lg'|'xl'; b: 'sm'|'md'|'lg'|'none'; c: 'sm'|'md'|'lg'|'xl'|'none'|'xs' }` });
    expect(unregistered(c)).toEqual([]);
  });
  it('a hand-rolled 4-step union is not a ladder', () => {
    const c = censusOfSources(ts, { 'a.ts': `export interface FooSliceState { a: 'sm'|'md'|'lg'|'xl' }` });
    expect(unregistered(c)).toHaveLength(1);
  });
  it('a stale entry on a synthetic interface is reported; a correct entry is clean', () => {
    const c = censusOfSources(ts, { 'a.ts': `export interface FooSliceState { mode: 'a' | 'b' }` });
    expect(checkLadderLaw(c, [r('FooSliceState.mode', 'kind', 'ok')])).toEqual([]);
    expect(checkLadderLaw(c, [r('FooSliceState.mode', 'kind', 'ok'), r('FooSliceState.gone', 'kind', 'ok')])).toHaveLength(1);
  });
  it('refuses a vacuous scan: zero interfaces throws, zero files throws', () => {
    expect(() => censusOfSources(ts, { 'a.ts': `export interface Nope { k: 'a' | 'b' }` })).toThrow(/zero/);
    const p = createProgram(ts, []);
    expect(() => censusSliceStates(ts, p, () => true)).toThrow(/zero/);
    expect(() => scanFiles(ts, [])).toThrow(/zero/);
  });
});

// ------------------------------------------------------------------- Law B

describe('Law B on the real source: no new literal rem in a slice or a theme file', () => {
  const files = lawBFiles();
  const actual = scanFiles(ts, files);

  it('the file set covers the slice files AND src/theme, and excludes scale.ts (misreading 6)', () => {
    const rels = files.map(rel);
    expect(rels.filter((f) => /^components\/.*Slice\.tsx$/.test(f)).length).toBeGreaterThanOrEqual(45);
    for (const t of ['theme/animation.tsx', 'theme/animationKeyframes.ts', 'theme/connectedPopoverStyles.ts', 'theme/harmonies.ts', 'theme/interactionStyles.ts', 'theme/viewport.ts']) {
      expect(rels, t).toContain(t);
    }
    expect(rels).not.toContain('theme/scale.ts');
    expect(rels.some((f) => /\.test\.tsx?$|\.d\.ts$|__tests__/.test(f))).toBe(false);
  });

  it('scale.ts itself is exempt, so its own rem units are not a violation', () => {
    const src = fs.readFileSync(path.join(REPO_ROOT, 'src', 'theme', 'scale.ts'), 'utf8');
    expect(Object.keys(scanRemLiterals(ts, src, 'scale.ts')).length).toBeGreaterThan(0);
    expect(Object.keys(actual)).not.toContain('theme/scale.ts');
  });

  it('every allowlist entry has a listed category, a non-empty reason, and a positive integer count', () => {
    for (const e of REM_ALLOWLIST) {
      expect(CATEGORIES_B as readonly string[], `${e.file} ${e.literal}`).toContain(e.category);
      expect(e.reason.trim().length).toBeGreaterThan(0);
      expect(Number.isInteger(e.count) && e.count > 0).toBe(true);
    }
  });

  it('holds: every literal is allowlisted at its exact count, nothing stale', () => {
    expect(checkRemLaw(actual, REM_ALLOWLIST)).toEqual([]);
  });

  it('the seeded sites from the issue are really there, hairline and typography literals included (misreading 7)', () => {
    expect(actual['components/Avatar/AvatarSlice.tsx']['0rem']).toBe(1); // misreading 4: 0rem is listed
    expect(actual['components/DataTable/DataTableSlice.tsx']['0.0625rem']).toBe(2);
    expect(actual['components/Stepper/StepperSlice.tsx']).toEqual({ '0.75rem': 1, '0.875rem': 1, '1rem': 1 });
    expect(actual['theme/viewport.ts']['0rem']).toBe(4);
  });

  // Seeded drift against the real scan.
  it('fails when a real literal loses its allowlist entry (misreading 5: no whole-file pass)', () => {
    const without = REM_ALLOWLIST.filter((e) => !(e.file === 'components/Toast/ToastSlice.tsx' && e.literal === '0rem'));
    expect(checkRemLaw(actual, without).join('\n')).toMatch(/ToastSlice\.tsx: unlisted literal 0rem/);
  });
  it('fails when the allowlisted count is off by one in either direction', () => {
    const up = REM_ALLOWLIST.map((e) => (e.file === 'components/Form/SliderSlice.tsx' ? { ...e, count: e.count + 1 } : e));
    const down = REM_ALLOWLIST.map((e) => (e.file === 'components/Form/SliderSlice.tsx' ? { ...e, count: e.count - 1 } : e));
    expect(checkRemLaw(actual, up).join('\n')).toMatch(/SliderSlice\.tsx: 0\.125rem appears 2 times, allowlist says 3/);
    expect(checkRemLaw(actual, down).join('\n')).toMatch(/SliderSlice\.tsx: 0\.125rem appears 2 times, allowlist says 1/);
  });
  it('fails for a stale entry (a literal or a file that is gone)', () => {
    const extra = [...REM_ALLOWLIST, a('components/Card/CardSlice.tsx', '9rem', 1, 'hairline', 'x'), a('theme/nope.ts', '1rem', 1, 'global-token', 'x')];
    const out = checkRemLaw(actual, extra).join('\n');
    expect(out).toMatch(/CardSlice\.tsx: stale allowlist entry 9rem/);
    expect(out).toMatch(/theme\/nope\.ts: stale/);
  });
  it('fails for a missing or unknown category, an empty reason, a bad count, a duplicate', () => {
    const e0 = REM_ALLOWLIST[0];
    expect(checkRemLaw(actual, [...REM_ALLOWLIST.slice(1), { ...e0, category: 'other' }]).join('\n')).toMatch(/unknown category/);
    expect(checkRemLaw(actual, [...REM_ALLOWLIST.slice(1), { ...e0, category: '' }]).join('\n')).toMatch(/unknown category/);
    expect(checkRemLaw(actual, [...REM_ALLOWLIST.slice(1), { ...e0, reason: ' ' }]).join('\n')).toMatch(/empty reason/);
    expect(checkRemLaw(actual, [...REM_ALLOWLIST.slice(1), { ...e0, count: 0 }]).join('\n')).toMatch(/count must be/);
    expect(checkRemLaw(actual, [...REM_ALLOWLIST, e0]).join('\n')).toMatch(/duplicate/);
  });
  it('fails for a new file with an unlisted literal and for a new literal in an already-allowlisted file', () => {
    const grown = { ...actual, 'components/Brand/NewSlice.tsx': { '1.25rem': 1 } };
    expect(checkRemLaw(grown, REM_ALLOWLIST).join('\n')).toMatch(/NewSlice\.tsx: unlisted literal 1\.25rem/);
    const sameFile = { ...actual, 'components/Card/CardSlice.tsx': { ...actual['components/Card/CardSlice.tsx'], '2rem': 1 } };
    expect(checkRemLaw(sameFile, REM_ALLOWLIST).join('\n')).toMatch(/CardSlice\.tsx: unlisted literal 2rem/);
  });
  it('is keyed on literal and count, never on line: a blank line inserted at the top changes nothing', () => {
    const f = path.join(REPO_ROOT, 'src', 'components', 'Card', 'CardSlice.tsx');
    const src = fs.readFileSync(f, 'utf8');
    expect(scanRemLiterals(ts, `\n\n\n${src}`, f)).toEqual(scanRemLiterals(ts, src, f));
  });
});

describe('Law B scanner self-tests (seeded counter-examples built in memory)', () => {
  const scan = (code: string) => scanRemLiterals(ts, code, 'x.tsx');

  it('counts 0rem (misreading 4)', () => {
    expect(scan(`const a = '0rem';`)).toEqual({ '0rem': 1 });
  });
  it('counts a negative literal as its own token, distinct from the positive one', () => {
    expect(scan(`const a = 'translateY(-0.125rem)'; const b = '0.125rem';`)).toEqual({ '-0.125rem': 1, '0.125rem': 1 });
  });
  it('counts a literal after a template hole, and survives ${} holes', () => {
    const code = 'const a = `${w}0.5rem`; const b = `calc(${x}px + 1.5rem) ${y} 2rem`;';
    expect(scan(code)).toEqual({ '0.5rem': 1, '1.5rem': 1, '2rem': 1 });
  });
  it('counts a var() fallback and a no-substitution template', () => {
    expect(scan('const a = "var(--x, 0.5rem)"; const b = `0.75rem`;')).toEqual({ '0.5rem': 1, '0.75rem': 1 });
  });
  it('does not count a comment-only rem (line, block, JSDoc), but counts the same text in code', () => {
    const code = `// 0.5rem in a line comment\n/* 0.25rem in a block */\n/** 3rem in jsdoc */\nconst a = 1;\nconst b = '0.5rem'; // 7rem trailing`;
    expect(scan(code)).toEqual({ '0.5rem': 1 });
  });
  it('does not count a comment that contains a quote or a // inside a string', () => {
    const code = `const url = 'https://x.test/a'; /* 4rem */ const b = '1rem';`;
    expect(scan(code)).toEqual({ '1rem': 1 });
  });
  it('is exact about the number: 10rem is not 0rem, 1.5rem is not .5rem, 1rem is not 1', () => {
    expect(scan(`const a = '10rem 1.5rem 1rem';`)).toEqual({ '10rem': 1, '1.5rem': 1, '1rem': 1 });
  });
  it('counts occurrences, so one more of an allowed literal is a different count', () => {
    expect(scan(`const a = '0.0625rem solid'; const b = '0.0625rem';`)).toEqual({ '0.0625rem': 2 });
    const one = { 'x.tsx': { '0.0625rem': 1 } };
    const two = { 'x.tsx': scan(`const a = '0.0625rem'; const b = '0.0625rem';`) };
    const allow = [a('x.tsx', '0.0625rem', 1, 'hairline', 'r')];
    expect(checkRemLaw(one, allow)).toEqual([]);
    expect(checkRemLaw(two, allow)).toHaveLength(1);
  });
  it('a count off by one in the allowlist is reported both ways', () => {
    const actual = { 'x.tsx': scan(`const a = '1rem'; const b = '1rem';`) };
    expect(checkRemLaw(actual, [a('x.tsx', '1rem', 2, 'typography', 'r')])).toEqual([]);
    expect(checkRemLaw(actual, [a('x.tsx', '1rem', 3, 'typography', 'r')])).toHaveLength(1);
    expect(checkRemLaw(actual, [a('x.tsx', '1rem', 1, 'typography', 'r')])).toHaveLength(1);
  });
  it('an entry for one literal never whitelists another literal in the same file (misreading 5)', () => {
    const actual = { 'x.tsx': scan(`const a = '1rem'; const b = '2rem';`) };
    expect(checkRemLaw(actual, [a('x.tsx', '1rem', 1, 'typography', 'r')]).join('\n')).toMatch(/unlisted literal 2rem/);
  });
  it('JSX text and attribute strings are scanned, TS and TSX both parse', () => {
    expect(scan(`const el = <div title="2rem">3rem</div>;`)).toEqual({ '2rem': 1, '3rem': 1 });
    expect(scanRemLiterals(ts, `const a = '1rem' as const;`, 'x.ts')).toEqual({ '1rem': 1 });
  });
  it('refuses a vacuous scan', () => {
    expect(() => scanFiles(ts, [])).toThrow(/zero/);
  });
});

describe('degraded scanners are caught by the seeded sources (the self-tests discriminate)', () => {
  const seed = `// 0.5rem comment\nconst a = '0rem'; const b = 'translateY(-0.125rem)'; const c = \`\${w}0.25rem\`;`;
  const expected = { '0rem': 1, '-0.125rem': 1, '0.25rem': 1 };

  it('the real Law B scanner gives the expected counts on the seed', () => {
    expect(scanRemLiterals(ts, seed, 'x.tsx')).toEqual(expected);
  });
  it('a whole-text regex scanner (comments count) gets the seed wrong', () => {
    const naive: Record<string, number> = {};
    for (const m of seed.matchAll(/\d*\.?\d+rem/g)) naive[m[0]] = (naive[m[0]] ?? 0) + 1;
    expect(naive).not.toEqual(expected);
  });
  it('a scanner that excludes 0rem gets the seed wrong', () => {
    const real = scanRemLiterals(ts, seed, 'x.tsx');
    delete real['0rem'];
    expect(real).not.toEqual(expected);
  });
  it('a scanner that drops the minus sign gets the seed wrong', () => {
    const naive: Record<string, number> = {};
    for (const k of Object.keys(expected)) { const t = k.replace('-', ''); naive[t] = (naive[t] ?? 0) + 1; }
    expect(naive).not.toEqual(expected);
  });
  it('a checker that ignores counts would pass a seed the real checker fails', () => {
    const actual = { 'x.tsx': { '1rem': 2 } };
    const allow = [a('x.tsx', '1rem', 1, 'typography', 'r')];
    expect(checkRemLaw(actual, allow)).not.toEqual([]);
  });

  it('a Law A census that only reads inline unions would miss the alias seed; the real one sees it', () => {
    const src = `type V = 'x' | 'y';\nexport interface FooSliceState { v: V; w: 'a' | 'b' }`;
    const real = censusOfSources(ts, { 'a.ts': src });
    expect(checkLadderLaw(real, [])).toHaveLength(2);
    const inlineOnly = /v:\s*'/.test(src); // an inline-only reader sees no enum on `v`
    expect(inlineOnly).toBe(false);
  });
  it('a ladder check that only looks for md/none would wrongly pass the banana seed; the real one does not', () => {
    const members = ['sm', 'md', 'lg', 'xl', 'banana'];
    expect(members.includes('md')).toBe(true);
    expect(ladderOf(members)).toBeNull();
  });
  it('a register check that ignores stale entries would pass a seed the real checker fails', () => {
    const c = censusOfSources(ts, { 'a.ts': `export interface FooSliceState { m: 'a' | 'b' }` });
    expect(checkLadderLaw(c, [r('FooSliceState.m', 'kind', 'ok'), r('FooSliceState.gone', 'kind', 'ok')])).not.toEqual([]);
  });
});
