/**
 * LAWS.md Z01 (Law A: every enum field is on a ladder or declared off it) and Z02 (Law B: no new literal `rem`; an exact
 * count allowlist). Z05 also scans the font ladder here.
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
 * #1228 amendments: Law A's ladder is Size5 or Size3, each alone, plus 'none', plus
 * 'hairline', or plus both (exact set equality). Law B loses its five hairline entries.
 * Law C (new): every `0.0625rem` literal in a non-test .ts/.tsx under src/components, comments
 * stripped, template literals and `${}` holes survived, is on an exact-count allowlist (arbiter
 * ruling): a literal is converted to the CSS keyword `thin` iff it is a border or outline width;
 * the 15 others (padding, shadows, rings, gradient stops, calc offsets, an element's width) are
 * `non-border-length` entries, plus KbdSlice `flat` as kind-depth. They leave the list under #1229.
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
  loadTs, lawAFiles, lawBFiles, lawCFiles, createProgram, censusSliceStates, censusOfSources, checkLadderLaw, ladderOf, scanRemLiterals, scanFiles,
  checkRemLaw, rel, REPO_ROOT, SIZE3, SIZE5, CATEGORIES_A, CATEGORIES_B, type RegisterEntry, type AllowEntry, type Census,
} from './testUtils/ladderScan';

const ts = loadTs();

// ---------------------------------------------------------------- the registers

const r = (key: string, category: (typeof CATEGORIES_A)[number], reason: string): RegisterEntry => ({ key, category, reason });

const NOT_ON_A_LADDER: RegisterEntry[] = [
  // #1308 step 7, batch 3: Button and Label are grouped, so each weight is keyed by its group (`weight`, leaf `weight`).
  r('ButtonSliceState.weight.weight', 'css-passthrough', 'CSS font-weight keyword passed through, not a size'),
  r('LabelSliceState.weight.weight', 'css-passthrough', 'CSS font-weight keyword passed through, not a size'),
  // #1308 step 7, batch 4 (D4): CommandPalette's list height is a four-step ladder (Size5 without xs), proven below; it is not Size5 or Size3.
  r('CommandPaletteSliceState.list.step', 'list-ladder', 'four-step list ladder sm, md, lg, xl (D4), see the proof test'),
  // #1308 step 7, batch 1: the slice is grouped, so the field is keyed by its group (`thumbnail`, leaf `aspectRatio`).
  r('GallerySliceState.thumbnail.aspectRatio', 'css-passthrough', 'aspect-ratio keyword, not a size'),
  // #1240: DrawerSliceState.width is deleted; `extent` is a Size5 ladder field and passes Law A with no entry.
  r('DrawerSliceState.placement.position', 'css-passthrough', 'screen edge, a placement not a size'),
  // The issue says `DataTableSlice.borderStyle`; the state in DataTableSlice.tsx is named TableSliceState and (#1307) is grouped: the line is each shared `Edge` group's tag.
  r('TableSliceState.rowLines.line', 'kind', 'line present or absent, not a size'),
  r('TableSliceState.columnLines.line', 'kind', 'line present or absent, not a size'),
  r('CardSliceState.headerEdge.line', 'kind', 'line present or absent, not a size'),
  r('CardSliceState.headerPaint.paint', 'kind', 'header fill kind'),

  r('AccordionSliceState.frame.variant', 'kind', 'visual variant'),
  r('TabSliceState.active.variant', 'kind', 'visual variant'),
  r('AccordionSliceState.frame.edge.line', 'kind', 'line present or absent, not a size'),
  r('TabSliceState.active.edge.line', 'kind', 'line present or absent, not a size'),
  r('KbdSliceState.bottomEdge.appearance', 'kind', 'raised or flat kind'),
  // #1308 step 7, batch 8: Viewer is grouped; the caption style is a choice group, field `style`
  r('ViewerSliceState.captionStyle.style', 'kind', 'caption treatment kind'),
  // #1308 step 7, batch 6: Avatar and Progress are a `round | rounded` sum; the tag is a kind, the radius (`corner.radius`) is a Size5 + none ladder
  r('AvatarSliceState.corner.kind', 'kind', 'round or rounded corner kind'),
  r('ProgressSliceState.corner.kind', 'kind', 'round or rounded corner kind'),
  // #1308 step 7, batch 2: the slice is grouped, so the field is keyed by its group (`accent`, leaf `style`).
  r('ToastSliceState.accent.style', 'kind', 'stripe or border-only kind'),
  // #1308 step 7, batch 7: Slider is grouped; the thumb is a `round | cap` sum (the tag is a kind, `thumb.size` a Size3 ladder), detents a choice
  r('SliderSliceState.thumb.shape', 'kind', 'cap or round shape kind'),
  r('SliderSliceState.detents.mode', 'kind', 'detent ticks off or on'),
  r('ChartSliceState.grid.style', 'kind', 'grid visible or hidden'),
  // #1308 step 7, batch 9a: livingColor is grouped; the switch is the tag `enabled` of the `loop` sum (the duration is a number, not an enum)
  r('LivingColorSliceState.loop.enabled', 'kind', 'on or off switch'),

  r('AccordionSliceState.panel.animation', 'animation-kind', 'animation kind'),
  r('StepperSliceState.transition.enter', 'animation-kind', 'transition kind'),
  r('TabSliceState.panel.transition', 'animation-kind', 'transition kind'),
  r('AnimationSliceState.motion.preset', 'animation-kind', 'motion preset'),
  r('AnimationSliceState.motion.reducedMotion', 'animation-kind', 'reduced-motion policy'),

  r('CarouselSliceState.dotActive.subtheme', 'color-role', 'subtheme color role'),
  r('TabSliceState.active.subtheme', 'color-role', 'subtheme color role'),
  // #1308 step 7, batch 8: Tooltip is grouped; the theme is a choice group, field `theme`
  r('TooltipSliceState.theme.theme', 'color-role', 'tooltip color role'),

  // #1308 step 7, batch 9a: typography and viewport are grouped; each family is a choice group (field `family`), the mode is the tag of the `inset` sum
  r('TypographySliceState.fontFamily.family', 'font-choice', 'a font family choice'),
  r('TypographySliceState.monoFamily.family', 'font-choice', 'a mono font family choice'),

  r('ViewportSliceState.inset.mode', 'mode', 'viewport inset mode'),
];

const a = (file: string, literal: string, count: number, category: (typeof CATEGORIES_B)[number], reason: string): AllowEntry => ({
  file, literal, count, category, reason,
});
const GLOBAL = 'global token in src/theme';

const REM_ALLOWLIST: AllowEntry[] = [
  // #1228: the five hairline entries (Accordion, Card, DataTable x2, TabSlice) are deleted; those
  // sites emit the CSS keyword `thin` through a ladder field that opts in to 'hairline'.
  // #1244: Avatar's `0rem` square-shape literal is deleted; `radius` is a ladder and `round` a boolean.

  // #1308 step 7 batch 4 (D4): CommandPalette's free `21.875rem` max-height is the size ladder `list`; its entry is deleted.
  // #1240: the three Drawer width-preset entries (20rem, 26rem, 36rem) are deleted; the width is the extent domain.

  // #1232: the Kbd, Toast, Slider and Tab kind-depth entries are deleted; those sites resolve
  // through the thickness ladder (Kbd `flat` is the keyword `thin`).

  // #1238: the eight `typography` entries (Stepper, Tab, Tooltip font sizes) are deleted; those
  // slices emit var(--ai-font-size-<step>) from the ladder.

  // src/theme global tokens. The issue's table names the files and what each holds but gives no
  // counts; the counts here come from running the scan (see the report), not from the issue.
  a('theme/animation.tsx', '-0.125rem', 1, 'global-token', `${GLOBAL}: hover transform`),
  a('theme/animation.tsx', '-0.25rem', 1, 'global-token', `${GLOBAL}: hover transform`),
  a('theme/animation.tsx', '0.5rem', 1, 'global-token', `${GLOBAL}: hover shadow`),
  a('theme/animation.tsx', '1rem', 1, 'global-token', `${GLOBAL}: hover shadow`),
  a('theme/animationKeyframes.ts', '1.5rem', 1, 'global-token', `${GLOBAL}: glow`),
  a('theme/animationKeyframes.ts', '0.25rem', 1, 'global-token', `${GLOBAL}: glow`),
  // #1246: the connectedPopoverStyles and interactionStyles radius-fallback entries are deleted; those reads are bare tokens.
  // #1232: harmonies.ts no longer holds the focus ring width and offset; the ring is a thickness calc.
  a('theme/interactionStyles.ts', '0.0625rem', 2, 'global-token', `${GLOBAL}: padding and offset`),
  a('theme/radius.ts', '999rem', 1, 'global-token', 'full-round radius constant'),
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
    expect(census.interfaces.get('AccordionSliceState')!.fields.get('frame.variant')!.members).toEqual(['bordered', 'cards', 'ghost']);
    expect(census.interfaces.get('TabSliceState')!.fields.get('active.variant')!.members).toEqual(['cards', 'pills', 'segment', 'underline']);
  });

  it('the register is exactly the issue\'s corrected list (25 entries after #1244 drops AvatarSliceState.shape, 27 once #1307 groups add the edge lines and the header fill, 29 with the Accordion and Tab edges of #1308 step 5, 30 with the CommandPalette list ladder of step 7) with valid categories and reasons', () => {
    expect(NOT_ON_A_LADDER).toHaveLength(33);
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

  // #1228: four new fields opt in to 'hairline'. Proposed names are U (see the report).
  // The shared `Edge` group (#1307) writes a zero width as `line: 'none'`, so its width is Size5 | hairline.
  const HAIRLINE_FIELDS = [
    ['AccordionSliceState', 'frame.edge.width', 'Size5|hairline'],
    ['CardSliceState', 'headerEdge.width', 'Size5|hairline'],
    ['TableSliceState', 'rowLines.width', 'Size5|hairline'],
    ['TableSliceState', 'columnLines.width', 'Size5|hairline'],
    ['TabSliceState', 'active.edge.width', 'Size5|hairline'],
  ] as const;
  it.each(HAIRLINE_FIELDS)('%s.%s is exactly %s, passing by the ladder rule, not by a register entry', (iface, field, ladder) => {
    const m = census.interfaces.get(iface)?.fields.get(field)?.members;
    expect(m, `${iface}.${field} is an enum field`).toBeTruthy();
    expect(ladderOf(m!)).toBe(ladder);
    expect(NOT_ON_A_LADDER.some((e) => e.key === `${iface}.${field}`)).toBe(false);
  });
  // #1308 step 7, batch 6: the radius of the `rounded` case is the whole Size5 + none ladder, with no register entry.
  it.each(['AvatarSliceState', 'ProgressSliceState'])('%s.corner.radius is exactly Size5 + none, on the ladder by the rule', (iface) => {
    const m = census.interfaces.get(iface)?.fields.get('corner.radius')?.members;
    expect(m, `${iface}.corner.radius is an enum field`).toBeTruthy();
    expect(ladderOf(m!)).toBe('Size5|none');
    expect(NOT_ON_A_LADDER.some((e) => e.key === `${iface}.corner.radius`)).toBe(false);
  });
  // #1308 step 7, batch 7: the single-step groups of RadioGroup and Slider, and the thumb's size, are on a ladder by the rule.
  it.each([
    ['RadioGroupSliceState', 'gap.step', 'Size5'],
    ['RadioGroupSliceState', 'dotSize.step', 'Size3'],
    ['SliderSliceState', 'trackHeight.step', 'Size3'],
    ['SliderSliceState', 'thumb.size', 'Size3'],
    // #1308 step 7, batch 8: the single-step groups of Tooltip and Viewer are on a ladder by the rule.
    ['TooltipSliceState', 'size.step', 'Size3'],
    ['ViewerSliceState', 'navButtonSize.step', 'Size3'],
  ] as const)('%s.%s is exactly %s, on the ladder by the rule, with no register entry', (iface, field, ladder) => {
    const m = census.interfaces.get(iface)?.fields.get(field)?.members;
    expect(m, `${iface}.${field} is an enum field`).toBeTruthy();
    expect(ladderOf(m!)).toBe(ladder);
    expect(NOT_ON_A_LADDER.some((e) => e.key === `${iface}.${field}`)).toBe(false);
  });
  it('opt-in is no wider than the four sites: no other enum field carries the hairline member', () => {
    const carriers: string[] = [];
    for (const [iface, info] of census.interfaces) {
      for (const [field, f] of info.fields) if (f.members?.includes('hairline')) carriers.push(`${iface}.${field}`);
    }
    expect(carriers.sort()).toEqual(HAIRLINE_FIELDS.map(([i, f]) => `${i}.${f}`).sort());
    // (each shared Edge group is one carrier; a slice that reuses it adds one entry above)
  });

  // #1240: the mixed `width` union is gone; the Drawer's size is a Size5 `extent`, on the ladder by the rule.
  it('DrawerSliceState has no width field, and extent is exactly Size5, on the ladder without a register entry', () => {
    const fields = census.interfaces.get('DrawerSliceState')!.fields;
    expect(fields.has('width')).toBe(false);
    expect(ladderOf(fields.get('size.extent')!.members!)).toBe('Size5');
    expect(NOT_ON_A_LADDER.some((e) => e.key === 'DrawerSliceState.extent' || e.key === 'DrawerSliceState.width')).toBe(false);
  });
  it('the Drawer slice holds no rem literal at all (its widths are the extent domain)', () => {
    expect(scanFiles(ts, [path.join(REPO_ROOT, 'src', 'components', 'Overlay', 'DrawerSlice.tsx')])).toEqual({});
  });

  // Seeded drift against the real census: each mutation of the register must be caught.
  it('fails when a register entry is removed (an unregistered enum field)', () => {
    const without = NOT_ON_A_LADDER.filter((e) => e.key !== 'SliderSliceState.thumb.shape');
    expect(checkLadderLaw(census, without).join('\n')).toMatch(/SliderSliceState\.thumb\.shape.*neither on a ladder nor in NOT_ON_A_LADDER/);
  });
  it('fails for an entry whose interface no longer exists (misreading 3, whole-interface case)', () => {
    const bad = [...NOT_ON_A_LADDER, r('GoneSliceState.x', 'kind', 'was removed')];
    expect(checkLadderLaw(census, bad).join('\n')).toMatch(/GoneSliceState\.x.*stale/);
  });
  it('fails for an entry whose field no longer exists on a surviving interface (misreading 3)', () => {
    const bad = [...NOT_ON_A_LADDER, r('SliderSliceState.renamedField', 'kind', 'was renamed')];
    expect(checkLadderLaw(census, bad).join('\n')).toMatch(/SliderSliceState\.renamedField.*stale/);
  });
  it('fails for an entry whose field is now on a ladder (misreading 3, moved case)', () => {
    const bad = [...NOT_ON_A_LADDER, r('CardSliceState.spacing.step', 'kind', 'padding is a Size5 | none ladder')];
    expect(checkLadderLaw(census, bad).join('\n')).toMatch(/CardSliceState\.spacing\.step.*now on a ladder/);
  });
  it('fails for an entry whose field is not an enum at all (synthetic: boolean, number, plain string)', () => {
    const c = censusOfSources(ts, { 'a.ts': `export interface FooSliceState { on: boolean; n: number; s: string; e: 'a' | 'b' }` });
    for (const f of ['on', 'n', 's']) {
      expect(checkLadderLaw(c, [r('FooSliceState.e', 'kind', 'ok'), r(`FooSliceState.${f}`, 'kind', 'x')]).join('\n')).toMatch(new RegExp(`FooSliceState\\.${f}.*stale`));
    }
  });
  it('fails for a missing, empty or unknown category and for an empty or blank reason (misreading 7)', () => {
    const k = 'SliderSliceState.thumb.shape';
    const base = NOT_ON_A_LADDER.filter((e) => e.key !== k);
    expect(checkLadderLaw(census, [...base, { key: k, category: 'whatever', reason: 'x' }]).join('\n')).toMatch(/unknown category/);
    expect(checkLadderLaw(census, [...base, { key: k, category: '', reason: 'x' }]).join('\n')).toMatch(/unknown category/);
    expect(checkLadderLaw(census, [...base, { key: k, category: 'kind', reason: '' }]).join('\n')).toMatch(/empty reason/);
    expect(checkLadderLaw(census, [...base, { key: k, category: 'kind', reason: '   ' }]).join('\n')).toMatch(/empty reason/);
  });
  it('fails for a duplicate register key', () => {
    expect(checkLadderLaw(census, [...NOT_ON_A_LADDER, NOT_ON_A_LADDER[0]]).join('\n')).toMatch(/duplicate/);
  });
});

describe('Law A: the four-step list ladder is a real, tested ladder (#1308 step 7, D4)', () => {
  it('the register entry is exactly Size5 without xs, in order, and is what the batch 4 spec tests', async () => {
    const { LIST_STEPS } = await import('./testUtils/slicesBatch4');
    expect(LIST_STEPS).toEqual(SIZE5_STEPS.filter((s) => s !== 'xs'));
    expect(ladderOf(LIST_STEPS)).toBeNull(); // not Size5 or Size3: only the register carries it
    expect(NOT_ON_A_LADDER.some((e) => e.key === 'CommandPaletteSliceState.list.step' && e.category === 'list-ladder')).toBe(true);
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
  it('classifies the hairline ladders by exact set equality (#1228): each ladder plus none, plus hairline, plus both', () => {
    const S5 = ['xs', 'sm', 'md', 'lg', 'xl'];
    const S3 = ['sm', 'md', 'lg'];
    expect(ladderOf([...S5, 'hairline'])).toBe('Size5|hairline');
    expect(ladderOf([...S3, 'hairline'])).toBe('Size3|hairline');
    expect(ladderOf(['hairline', 'none', ...S5])).toBe('Size5|none|hairline');
    expect(ladderOf([...S3, 'none', 'hairline'])).toBe('Size3|none|hairline');
    // the four older sets still hold
    expect(ladderOf(S5)).toBe('Size5');
    expect(ladderOf([...S3, 'none'])).toBe('Size3|none');
  });
  it('counter-examples that must NOT qualify as a ladder with a hairline (loose Law A set)', () => {
    expect(ladderOf(['sm', 'md', 'lg', 'xl', 'hairline'])).toBeNull(); // missing xs
    expect(ladderOf(['xs', 'sm', 'md', 'lg', 'xl', 'hairline', 'banana'])).toBeNull(); // extra unknown member
    expect(ladderOf(['xs', 'sm', 'md', 'lg', 'xl', 'none', 'hairline', 'banana'])).toBeNull();
    expect(ladderOf(['sm', 'md', 'lg', 'hairline', 'banana'])).toBeNull();
    expect(ladderOf(['md', 'hairline'])).toBeNull(); // contains md and hairline only
    expect(ladderOf(['hairline', 'none'])).toBeNull(); // sentinels alone are not a ladder
    expect(ladderOf(['hairline'])).toBeNull();
    expect(ladderOf(['xs', 'sm', 'md', 'lg'])).toBeNull();
    expect(ladderOf(['xs', 'sm', 'md', 'lg', 'hairline'])).toBeNull(); // missing xl
    expect(ladderOf(['xs', 'sm', 'md', 'lg', 'xl', 'Hairline'])).toBeNull(); // wrong case
  });
  it('a synthetic interface with a hairline-opted-in field is on a ladder; an extra member makes it an unregistered enum', () => {
    const ok = censusOfSources(ts, { 'a.ts': `type S5 = 'xs'|'sm'|'md'|'lg'|'xl'; export interface FooSliceState { a: S5 | 'none' | 'hairline'; b: 'sm'|'md'|'lg'|'hairline' }` });
    expect(unregistered(ok)).toEqual([]);
    const bad = censusOfSources(ts, { 'a.ts': `export interface FooSliceState { a: 'sm'|'md'|'lg'|'xl'|'hairline'; b: 'xs'|'sm'|'md'|'lg'|'xl'|'hairline'|'banana' }` });
    expect(unregistered(bad)).toHaveLength(2);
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

  it('the seeded sites from the issue are really there (misreading 7)', () => {
    expect(actual['theme/viewport.ts']['0rem']).toBe(4); // misreading 4: 0rem is listed
    expect(actual['components/CommandPalette/CommandPaletteSlice.tsx']?.['21.875rem']).toBeUndefined(); // #1308 step 7 batch 4 (D4)
    expect(REM_ALLOWLIST.some((e) => e.file === 'components/CommandPalette/CommandPaletteSlice.tsx')).toBe(false);
    // #1244: Avatar's round shape is one `50%` constant, not a rem literal.
    expect(actual['components/Avatar/AvatarSlice.tsx']).toBeUndefined();
    expect(REM_ALLOWLIST.some((e) => e.file === 'components/Avatar/AvatarSlice.tsx')).toBe(false);
  });
  // #1238: the typography literals are converted to ladder references, so the three slices hold
  // no rem literal at all and no `typography` entry is left in the allowlist.
  it('the Stepper, Tab and Tooltip slices hold no font-size rem literal and the eight typography entries are gone', () => {
    expect(actual['components/Stepper/StepperSlice.tsx']).toBeUndefined();
    expect(actual['components/TabStrip/TabSlice.tsx']).toBeUndefined();
    expect(actual['components/Tooltip/TooltipSlice.tsx']).toBeUndefined();
    expect(REM_ALLOWLIST.filter((e) => e.category === 'typography')).toEqual([]);
    for (const f of ['components/Stepper/StepperSlice.tsx', 'components/TabStrip/TabSlice.tsx', 'components/Tooltip/TooltipSlice.tsx']) {
      expect(REM_ALLOWLIST.some((e) => e.file === f), `${f} allowlist`).toBe(false);
    }
  });

  // #1228: the five converted sites no longer hold the literal; Kbd's `flat` is not a hairline site and stays.
  it('the five hairline sites (Accordion, Card, DataTable x2, Tab) hold no 0.0625rem; their allowlist entries are gone', () => {
    for (const f of ['components/Accordion/AccordionSlice.tsx', 'components/Card/CardSlice.tsx', 'components/DataTable/DataTableSlice.tsx', 'components/TabStrip/TabSlice.tsx']) {
      expect(actual[f]?.['0.0625rem'], f).toBeUndefined();
      expect(REM_ALLOWLIST.some((e) => e.file === f && e.literal === '0.0625rem'), `${f} allowlist`).toBe(false);
    }
  });
  // #1232: Kbd `flat` is now the keyword `thin`; the Kbd, Toast, Slider and Tab slices hold no rem literal
  // beyond Tab's typography sizes, and the interactionStyles entry is reduced to 1, not deleted.
  it('Kbd `flat` no longer holds 0.0625rem; the Kbd, Toast and Slider slices and the converted theme files are off the allowlist', () => {
    expect(actual['components/Kbd/KbdSlice.tsx']?.['0.0625rem']).toBeUndefined();
    for (const f of ['components/Kbd/KbdSlice.tsx', 'components/Toast/ToastSlice.tsx', 'components/Form/SliderSlice.tsx', 'theme/harmonies.ts']) {
      expect(Object.keys(actual[f] ?? {}), f).toEqual([]);
      expect(REM_ALLOWLIST.some((e) => e.file === f), `${f} allowlist`).toBe(false);
    }
    expect(actual['components/TabStrip/TabSlice.tsx']?.['0.125rem']).toBeUndefined();
    expect(REM_ALLOWLIST.some((e) => e.file === 'components/TabStrip/TabSlice.tsx' && e.literal === '0.125rem')).toBe(false);
  });
  // #1246: the radius reads are bare tokens, so the two radius-fallback entries are deleted; the
  // only radius literal left is the one named full-round constant.
  it('the interactionStyles and connectedPopoverStyles radius fallbacks are gone (no 0.125rem / 0.5rem, no entry)', () => {
    expect(actual['theme/interactionStyles.ts']?.['0.125rem']).toBeUndefined();
    expect(actual['theme/connectedPopoverStyles.ts']).toBeUndefined();
    expect(REM_ALLOWLIST.some((e) => e.file === 'theme/connectedPopoverStyles.ts')).toBe(false);
    expect(REM_ALLOWLIST.some((e) => e.file === 'theme/interactionStyles.ts' && e.literal === '0.125rem')).toBe(false);
  });
  it('radius.ts holds exactly one rem literal, the full-round constant 999rem, allowlisted at count 1', () => {
    expect(actual['theme/radius.ts']).toEqual({ '999rem': 1 });
    expect(REM_ALLOWLIST.find((e) => e.file === 'theme/radius.ts')).toMatchObject({ literal: '999rem', count: 1, category: 'global-token', reason: 'full-round radius constant' });
  });
  it('no kind-depth entry remains in the Law B allowlist', () => {
    expect(REM_ALLOWLIST.filter((e) => e.category === 'kind-depth')).toEqual([]);
  });
  it('the scan category identifier `hairline` is kept in the category list', () => {
    expect(CATEGORIES_B as readonly string[]).toContain('hairline');
  });

  // Seeded drift against the real scan.
  it('fails when a real literal loses its allowlist entry (misreading 5: no whole-file pass)', () => {
    const without = REM_ALLOWLIST.filter((e) => !(e.file === 'theme/viewport.ts' && e.literal === '0rem'));
    expect(checkRemLaw(actual, without).join('\n')).toMatch(/viewport\.ts: unlisted literal 0rem/);
  });
  it('fails when the allowlisted count is off by one in either direction', () => {
    const up = REM_ALLOWLIST.map((e) => (e.file === 'theme/viewport.ts' ? { ...e, count: e.count + 1 } : e));
    const down = REM_ALLOWLIST.map((e) => (e.file === 'theme/viewport.ts' ? { ...e, count: e.count - 1 } : e));
    expect(checkRemLaw(actual, up).join('\n')).toMatch(/viewport\.ts: 0rem appears 4 times, allowlist says 5/);
    expect(checkRemLaw(actual, down).join('\n')).toMatch(/viewport\.ts: 0rem appears 4 times, allowlist says 3/);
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

// ------------------------------------------------------------------- Law C (#1228)

/** Both signs count: `-0.0625rem` is still a 0.0625rem literal. */
const HAIRLINE_REM = ['0.0625rem', '-0.0625rem'] as const;

interface LawCEntry { file: string; count: number; category: string; reason: string }
const LAW_C_CATEGORIES = ['non-border-length', 'kind-depth'] as const;
const nb = (file: string, count: number, reason: string): LawCEntry => ({ file, count, category: 'non-border-length', reason });

/**
 * Arbiter ruling on #1228: a literal becomes `thin` iff it is a border or outline width.
 * Every other 0.0625rem (padding, shadow spread, ring, gradient stop, calc offset, an element's
 * own width/height) is allowlisted here at an exact count; they belong to #1229 and leave this
 * list when that ticket converts them. Counts are the arbiter's, from source at main fb8f90d.
 */
const LAW_C_ALLOWLIST: LawCEntry[] = [
  nb('components/Badge/Badge.tsx', 1, 'padding'),
  nb('components/Chart/ChartLegend.tsx', 1, 'borderRadius: a radius, not a border width'),
  nb('components/Chart/ChartTooltip.tsx', 1, 'padding'),
  nb('components/DatePicker/calendarFormBinding.ts', 1, 'ring (box-shadow)'),
  nb('components/DropdownMenu/menuParts.tsx', 1, 'divider height'),
  nb('components/Form/Combobox.tsx', 1, 'ring (box-shadow)'),
  nb('components/Form/sliderStyles.ts', 3, 'gradient stops, calc, shadow'),
  nb('components/Kbd/Kbd.tsx', 1, 'padding (its borderWidth converts to thin)'),
  nb('components/Listbox/Listbox.tsx', 1, 'ring (box-shadow)'),
  nb('components/shared/ChoiceSeparator.tsx', 1, 'element width, not a border width'),
  nb('components/ToggleGroup/ToggleGroup.tsx', 1, 'inner-radius calc offset; thin is invalid inside calc()'),
  nb('components/VuMeter/VuMeter.tsx', 2, 'calc offsets'),
];

function hairlineCount(counts: Record<string, number>): number {
  return HAIRLINE_REM.reduce((n, k) => n + (counts[k] ?? 0), 0);
}

/** Every problem Law C finds in a scan result; empty means it holds. */
function checkLawC(actual: Record<string, Record<string, number>>, allow: readonly LawCEntry[]): string[] {
  const problems: string[] = [];
  const byFile = new Map<string, LawCEntry>();
  for (const e of allow) {
    if (byFile.has(e.file)) problems.push(`duplicate allowlist entry ${e.file}`);
    byFile.set(e.file, e);
    if (!(LAW_C_CATEGORIES as readonly string[]).includes(e.category)) problems.push(`${e.file}: unknown category '${e.category}'`);
    if (typeof e.reason !== 'string' || e.reason.trim() === '') problems.push(`${e.file}: empty reason`);
    if (!Number.isInteger(e.count) || e.count < 1) problems.push(`${e.file}: count must be a positive integer`);
  }
  for (const [file, counts] of Object.entries(actual)) {
    const n = hairlineCount(counts);
    if (n === 0) continue;
    const e = byFile.get(file);
    if (!e) problems.push(`${file}: unlisted, ${n} literal 0.0625rem`);
    else if (e.count !== n) problems.push(`${file}: ${n} literal 0.0625rem, allowlist says ${e.count}`);
  }
  for (const e of allow) {
    if (hairlineCount(actual[e.file] ?? {}) === 0) problems.push(`${e.file}: stale allowlist entry (expected ${e.count})`);
  }
  return problems;
}

describe('Law C on the real source: every 0.0625rem under src/components is allowlisted at its exact count (a border or outline width is `thin`)', () => {
  const files = lawCFiles();
  const actual = scanFiles(ts, files);

  it('the file set is every non-test .ts/.tsx under src/components, slices and plain .ts included', () => {
    const rels = files.map(rel);
    for (const f of [
      'components/DataTable/DataTable.tsx', 'components/Overlay/Modal.tsx', 'components/Overlay/Drawer.tsx', 'components/AlertDialog/AlertDialog.tsx',
      'components/Alert/Alert.tsx', 'components/Badge/Badge.tsx', 'components/Carousel/Carousel.tsx', 'components/Form/Select.tsx',
      'components/Form/Combobox.tsx', 'components/Layout/Block.tsx', 'components/ToggleGroup/ToggleGroup.tsx', 'components/shared/ChoiceSeparator.tsx',
      'components/TabStrip/TabStrip.tsx', 'components/Accordion/Accordion.tsx', 'components/Card/Card.tsx', 'components/Form/sliderStyles.ts',
      'components/Accordion/AccordionSlice.tsx', 'components/Kbd/KbdSlice.tsx', 'components/DatePicker/calendarParts.tsx', 'components/AppShell/AppShell.tsx',
    ]) expect(rels, f).toContain(f);
    expect(rels.some((f) => /\.test\.tsx?$|\.d\.ts$|__tests__/.test(f))).toBe(false);
    expect(rels.some((f) => !f.startsWith('components/'))).toBe(false);
  });

  it('the allowlist is well formed: 12 non-border-length entries, no kind-depth entry (Kbd `flat` is `thin`), 15 literals in all', () => {
    expect(LAW_C_ALLOWLIST.filter((e) => e.category === 'non-border-length')).toHaveLength(12);
    expect(LAW_C_ALLOWLIST.filter((e) => e.category === 'kind-depth')).toEqual([]);
    expect(LAW_C_ALLOWLIST.some((e) => e.file === 'components/Kbd/KbdSlice.tsx')).toBe(false);
    expect(LAW_C_ALLOWLIST.reduce((n, e) => n + e.count, 0)).toBe(15);
  });

  it('holds: every 0.0625rem is allowlisted at its exact count, nothing stale', () => {
    expect(checkLawC(actual, LAW_C_ALLOWLIST)).toEqual([]);
  });

  it('the total across components is exactly the allowlisted 15 (no border or outline width is left as a literal)', () => {
    const total = Object.values(actual).reduce((n, c) => n + hairlineCount(c), 0);
    expect(total).toBe(15);
  });

  it('the files that hold only border widths hold none: they were converted to thin, not allowlisted', () => {
    for (const f of [
      'components/Accordion/Accordion.tsx', 'components/Accordion/AccordionSlice.tsx', 'components/Card/CardSlice.tsx', 'components/DataTable/DataTable.tsx',
      'components/DataTable/DataTableSlice.tsx', 'components/TabStrip/TabSlice.tsx', 'components/TabStrip/TabStrip.tsx', 'components/Layout/Block.tsx',
      'components/DatePicker/calendarParts.tsx', 'components/AppShell/AppShell.tsx', 'components/Overlay/Modal.tsx',
      'components/Overlay/Drawer.tsx', 'components/AlertDialog/AlertDialog.tsx', 'components/Alert/Alert.tsx', 'components/Form/Select.tsx',
    ]) expect(hairlineCount(actual[f] ?? {}), f).toBe(0);
  });

  it('the allowlisted literals are the ruled non-border cases: Kbd.tsx keeps only its padding, ChoiceSeparator its width, Kbd flat is `thin`', () => {
    const kbd = fs.readFileSync(path.join(REPO_ROOT, 'src', 'components', 'Kbd', 'Kbd.tsx'), 'utf8');
    expect(kbd).toMatch(/padding:\s*'0\.0625rem 0\.375rem'/);
    expect(hairlineCount(actual['components/Kbd/Kbd.tsx'] ?? {})).toBe(1);
    const sep = fs.readFileSync(path.join(REPO_ROOT, 'src', 'components', 'shared', 'ChoiceSeparator.tsx'), 'utf8');
    expect(sep).toMatch(/width:\s*'var\(--ai-choice-separator-width,\s*0\.0625rem\)'/);
    const flat = fs.readFileSync(path.join(REPO_ROOT, 'src', 'components', 'Kbd', 'KbdSlice.tsx'), 'utf8');
    expect(flat).not.toMatch(/0\.0625rem/);
    expect(hairlineCount(actual['components/Kbd/KbdSlice.tsx'] ?? {})).toBe(0);
  });
});

describe('Law C scanner and allowlist self-tests (seeded counter-examples built in memory)', () => {
  const scanC = (code: string, file = 'x.tsx') => ({ 'components/X/X.tsx': scanRemLiterals(ts, code, file) });
  const FIXTURE: LawCEntry[] = [nb('components/X/X.tsx', 1, 'a fixture')];

  it('a plain string literal 0.0625rem is caught when nothing is allowlisted', () => {
    expect(checkLawC(scanC(`const a = { border: '0.0625rem solid red' };`), [])).toHaveLength(1);
  });
  it('one inside a template literal, with a ${} hole before and after, is caught', () => {
    expect(checkLawC(scanC('const a = `${w} 0.0625rem solid ${c}`; const b = `calc(${x} - 0.0625rem)`;'), [])).toEqual([
      expect.stringContaining('2 literal 0.0625rem'),
    ]);
  });
  it('a negative -0.0625rem (a box-shadow spread) and a var() fallback are caught', () => {
    expect(checkLawC(scanC(`const a = '0 0 -0.0625rem red'; const b = 'var(--x, 0.0625rem)';`), [])).toEqual([expect.stringContaining('2 literal')]);
  });
  it('a negative control: a comment-only occurrence does not count (line, block, JSDoc)', () => {
    const code = `// 0.0625rem in a line comment\n/* 0.0625rem in a block */\n/** 0.0625rem in jsdoc */\nconst a = 'thin solid red'; // 0.0625rem trailing`;
    expect(checkLawC(scanC(code), [])).toEqual([]);
  });
  it('JSX attribute and text occurrences are caught', () => {
    expect(checkLawC(scanC(`const el = <div title="0.0625rem">x</div>;`), [])).toHaveLength(1);
  });
  it('the keyword `thin` and other rem values are not violations', () => {
    expect(checkLawC(scanC(`const a = 'thin solid red'; const b = '0.125rem'; const c = '0.06250rem';`), [])).toEqual([]);
  });
  it('the exact count passes; one more or one fewer is reported (wrong count)', () => {
    expect(checkLawC(scanC(`const a = '0.0625rem';`), FIXTURE)).toEqual([]);
    expect(checkLawC(scanC(`const a = '0.0625rem'; const b = '0.0625rem';`), FIXTURE).join('\n')).toMatch(/X\.tsx: 2 literal 0\.0625rem, allowlist says 1/);
    expect(checkLawC(scanC(`const a = '0.0625rem'; const b = '0.0625rem';`), [nb('components/X/X.tsx', 3, 'r')]).join('\n')).toMatch(/allowlist says 3/);
  });
  it('a file that is not allowlisted is reported (unlisted file), and an entry never covers another file', () => {
    const two = { ...scanC(`const a = '0.0625rem';`), 'components/Y/Y.tsx': { '0.0625rem': 1 } };
    expect(checkLawC(two, FIXTURE).join('\n')).toMatch(/Y\.tsx: unlisted/);
  });
  it('a stale entry (the file has none left, or is gone) is reported', () => {
    expect(checkLawC(scanC(`const a = 'thin solid red';`), FIXTURE).join('\n')).toMatch(/X\.tsx: stale allowlist entry/);
    expect(checkLawC({}, FIXTURE).join('\n')).toMatch(/stale/);
  });
  it('a malformed entry is reported: unknown category, empty reason, bad count, duplicate', () => {
    const actual = scanC(`const a = '0.0625rem';`);
    expect(checkLawC(actual, [{ ...FIXTURE[0], category: 'hairline' }]).join('\n')).toMatch(/unknown category/);
    expect(checkLawC(actual, [{ ...FIXTURE[0], reason: ' ' }]).join('\n')).toMatch(/empty reason/);
    expect(checkLawC(actual, [{ ...FIXTURE[0], count: 0 }]).join('\n')).toMatch(/count must be/);
    expect(checkLawC(actual, [...FIXTURE, ...FIXTURE]).join('\n')).toMatch(/duplicate/);
  });
  it('against the real allowlist: Kbd.tsx at 2 (the old borderWidth lengths not converted) is reported, as is a new literal in a slice', () => {
    expect(checkLawC({ 'components/Kbd/Kbd.tsx': { '0.0625rem': 3 }, 'components/Kbd/KbdSlice.tsx': { '0.0625rem': 1 } }, LAW_C_ALLOWLIST).join('\n')).toMatch(/KbdSlice\.tsx: unlisted/);
    expect(checkLawC({ 'components/Kbd/Kbd.tsx': { '0.0625rem': 3 } }, LAW_C_ALLOWLIST).join('\n')).toMatch(/Kbd\.tsx: 3 literal 0\.0625rem, allowlist says 1/);
    expect(checkLawC({ 'components/Card/CardSlice.tsx': { '0.0625rem': 1 } }, LAW_C_ALLOWLIST).join('\n')).toMatch(/CardSlice\.tsx: unlisted/);
  });
  it('refuses a vacuous scan', () => {
    expect(() => scanFiles(ts, [])).toThrow(/zero/);
  });
});

// ------------------------------------------------------------------- Law D (#1238)
//
// "One ratio table": the font ladder's ratio numerals 0.75, 0.8125 and 0.875 are authored once, in
// `FONT_RATIOS` in scale.ts. `1.125` is not scanned (it is also the Text `scale` factor).
//
// Scope (reported to the arbiter): ruling 5 says "no non-test file under src/theme/** or
// src/components/**", but the ~125 component-body `fontSize` literals (#1229, out of scope by ruling 7)
// and unrelated numeric factors (a 0.875 space factor in several Slice files, padding.ts) hold those
// numerals today, so a literal repo-wide zero cannot hold. This reading applies the zero to every
// file the contract says carries or carried the ratio data (the seeded three, the three converted
// slices, Text.tsx and Kbd.tsx) and pins the exact count for the one NUMERIC numeral that is unique
// to the font ladder (0.8125) across all of theme/ and components/.
const LAW_D_NUMERALS = ['0.75', '0.8125', '0.875'] as const;

/** Numeral tokens in code: NumericLiteral nodes, and (strings: true) bounded occurrences inside string / template / JSX text. Comments never count. */
function scanLawD(tsApi: ReturnType<typeof loadTs>, text: string, fileName: string, strings: boolean): Record<string, number> {
  const kind = fileName.endsWith('x') ? tsApi.ScriptKind.TSX : tsApi.ScriptKind.TS;
  const sf = tsApi.createSourceFile(fileName, text, tsApi.ScriptTarget.Latest, true, kind);
  const K = tsApi.SyntaxKind;
  const textKinds = new Set([K.StringLiteral, K.NoSubstitutionTemplateLiteral, K.TemplateHead, K.TemplateMiddle, K.TemplateTail, K.JsxText]);
  const out: Record<string, number> = {};
  const bump = (k: string) => { out[k] = (out[k] ?? 0) + 1; };
  const isDigit = (c: string | undefined) => c !== undefined && c >= '0' && c <= '9';
  const visit = (n: any) => {
    if (n.kind === K.NumericLiteral && (LAW_D_NUMERALS as readonly string[]).includes(n.text)) bump(n.text);
    if (strings && textKinds.has(n.kind)) {
      const s: string = n.getText(sf);
      for (const num of LAW_D_NUMERALS) {
        let at = s.indexOf(num);
        while (at >= 0) {
          const before = s[at - 1];
          const after = s[at + num.length];
          if (!isDigit(before) && before !== '.' && !isDigit(after)) bump(num);
          at = s.indexOf(num, at + 1);
        }
      }
    }
    tsApi.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

function walkSrc(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === '__tests__' || e.name === 'node_modules') continue;
      walkSrc(p, out);
    } else if (/\.(ts|tsx)$/.test(e.name) && !/\.d\.ts$|\.test\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

const SRC_DIR = path.join(REPO_ROOT, 'src');
const LAW_D_ZERO_FILES = [
  'theme/typography.tsx',
  'components/Text/TextSlice.tsx',
  'theme/controlSize.ts',
  'components/Stepper/StepperSlice.tsx',
  'components/TabStrip/TabSlice.tsx',
  'components/Tooltip/TooltipSlice.tsx',
  'components/Text/Text.tsx',
  'components/Kbd/Kbd.tsx',
];
const readSrc = (relPath: string) => fs.readFileSync(path.join(SRC_DIR, relPath), 'utf8');
const total = (c: Record<string, number>) => Object.values(c).reduce((s, n) => s + n, 0);

describe('Law D on the real source: the ratio numerals are authored once, in scale.ts (#1238)', () => {
  it('the scanned files exist', () => {
    for (const f of [...LAW_D_ZERO_FILES, 'theme/scale.ts']) expect(fs.existsSync(path.join(SRC_DIR, f)), f).toBe(true);
  });

  for (const f of LAW_D_ZERO_FILES) {
    it(`${f} holds none of 0.75, 0.8125, 0.875 (numeric or in a string)`, () => {
      expect(scanLawD(ts, readSrc(f), f, true)).toEqual({});
    });
  }

  it('scale.ts holds the font table once: 0.8125 and 0.875 exactly once each, 0.75 exactly once (FONT_RATIOS.xs; the step multipliers live in stepKits.ts)', () => {
    expect(scanLawD(ts, readSrc('theme/scale.ts'), 'scale.ts', true)).toEqual({ '0.75': 1, '0.8125': 1, '0.875': 1 });
  });

  it('the step-multiplier table (lg: 1.5 / xl: 2) is authored only in theme/stepKits.ts, in no other src/theme or src/components file', () => {
    const tableShape = /\blg:\s*1\.5\b[^}]*\bxl:\s*2\b/s;
    const where: string[] = [];
    for (const f of walkSrc(path.join(SRC_DIR, 'theme')).concat(walkSrc(path.join(SRC_DIR, 'components')))) {
      if (tableShape.test(fs.readFileSync(f, 'utf8'))) where.push(rel(f));
    }
    expect(where).toEqual(['theme/stepKits.ts']);
  });

  it('the numeric token 0.8125 appears exactly once under theme/ and components/, in scale.ts (a second table fails)', () => {
    const where: Record<string, number> = {};
    for (const f of walkSrc(path.join(SRC_DIR, 'theme')).concat(walkSrc(path.join(SRC_DIR, 'components')))) {
      const n = scanLawD(ts, fs.readFileSync(f, 'utf8'), f, false)['0.8125'] ?? 0;
      if (n) where[rel(f)] = n;
    }
    expect(where).toEqual({ 'theme/scale.ts': 1 });
  });

  it('the dead identifiers SIZE_REM, TEXT_SIZE_FALLBACK and CONTROL_FONT_SIZE_RATIO appear nowhere in src or demo', () => {
    const files = [...walkSrc(SRC_DIR), ...walkSrc(path.join(REPO_ROOT, 'demo'))];
    expect(files.length).toBeGreaterThan(100);
    const hits: string[] = [];
    for (const f of files) {
      const text = fs.readFileSync(f, 'utf8');
      for (const id of ['SIZE_REM', 'TEXT_SIZE_FALLBACK', 'CONTROL_FONT_SIZE_RATIO']) if (new RegExp(`\\b${id}\\b`).test(text)) hits.push(`${path.relative(REPO_ROOT, f)}: ${id}`);
    }
    expect(hits).toEqual([]);
  });

  // Seeded drift: a literal appended to the REAL source text of each file must be caught.
  for (const f of ['theme/typography.tsx', 'components/Text/TextSlice.tsx', 'theme/controlSize.ts']) {
    for (const [label, seed] of [['numeric', 'export const __seed = 0.875;'], ['string rem', "export const __seed = '0.8125rem';"]] as const) {
      it(`a seeded ${label} literal in ${f} fails the zero rule`, () => {
        const seeded = `${readSrc(f)}\n${seed}\n`;
        expect(total(scanLawD(ts, seeded, f, true))).toBeGreaterThan(0);
      });
    }
  }
  it('a seeded second 0.8125 table in a different file fails the exactly-once rule', () => {
    const second = scanLawD(ts, 'const r = { sm: 0.8125 };', 'x.ts', false)['0.8125'];
    expect(second).toBe(1);
    expect({ 'theme/scale.ts': 1, 'theme/typography.tsx': second }).not.toEqual({ 'theme/scale.ts': 1 });
  });
});

describe('Law D scanner self-tests (seeded counter-examples built in memory)', () => {
  it('counts a numeric literal and a bounded numeral in a string, template (across a hole) and JSX text', () => {
    expect(scanLawD(ts, 'const a = 0.75; const b = "0.875rem"; const c = `x ${y} 0.8125rem`;', 'x.ts', true)).toEqual({ '0.75': 1, '0.875': 1, '0.8125': 1 });
    expect(scanLawD(ts, 'const a = <p title="0.75rem">0.875rem</p>;', 'x.tsx', true)).toEqual({ '0.75': 1, '0.875': 1 });
  });
  it('does not count a comment, a longer number or an adjacent digit', () => {
    expect(scanLawD(ts, '// 0.75\n/* 0.875 */\nconst a = 10.75; const b = "10.875rem 0.7551 0.87"; const c = 0.755;', 'x.ts', true)).toEqual({});
  });
  it('a numeric-only scan ignores strings', () => {
    expect(scanLawD(ts, 'const b = "0.75rem"; const a = 0.75;', 'x.ts', false)).toEqual({ '0.75': 1 });
  });
});
