/**
 * #1308 step 5, law B1 (and B5): the six container slices (accordion, collapsible, tab, stepper, appshell, sidebar)
 * are grouped slices.
 *
 * Sources outside the code:
 *  - the group table, chains, types and emission rule of the step 5 contract comment on #1308 (B1, B5; owner ruling P1);
 *  - `testUtils/containerSlices.baseline.json`: the output of the six `get*Variables` captured by running them before
 *    step 5 changed them, one row per state of each group's flat fields (a frozen oracle, never regenerated).
 *
 * Misreadings caught (frozen in the step 5 test brief): V1 (a Size3 group on the Size5 spacing builder), V2 (a
 * `{ step }` group on the `step` axis, so density shift skips it), V3 (`appshell.density` none gives a zero sidebar
 * width).
 *
 * Read through the public `*ThemeSlice` objects only. The compile-time laws at the end are checked by `tsc`, not by
 * vitest.
 */
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { AccordionThemeSlice, type AccordionBorderWidth, type AccordionSlicePatch } from '../components/Accordion/AccordionSlice';
import { CollapsibleThemeSlice, type CollapsibleSlicePatch } from '../components/Collapsible/CollapsibleSlice';
import { TabThemeSlice, type TabActiveBorderWidth, type TabSlicePatch } from '../components/TabStrip/TabSlice';
import { StepperThemeSlice, type StepperSlicePatch } from '../components/Stepper/StepperSlice';
import { AppShellThemeSlice, type AppShellSlicePatch } from '../components/AppShell/AppShellSlice';
import { SidebarThemeSlice, type SidebarSlicePatch } from '../components/Sidebar/SidebarSlice';
import { densityShift } from '../theme/densityShift';
import type { EdgeWidth } from '../theme/groups/edgeGroup';
import type { ToolcribSlicePatchMap } from '../theme/sliceStateMap';
import type { ThemeSlice } from '../theme/slice';
import { CONTAINER_DOMAINS, withoutUnits } from './testUtils/groupedSliceArbs';
import baseline from './testUtils/containerSlices.baseline.json';

type Rec = Record<string, unknown>;
type AnySlice = ThemeSlice<Rec, Record<string, string>, Rec>;
const slice = (s: unknown) => s as AnySlice;

const SLICES: Record<string, AnySlice> = {
  accordion: slice(AccordionThemeSlice),
  collapsible: slice(CollapsibleThemeSlice),
  tab: slice(TabThemeSlice),
  stepper: slice(StepperThemeSlice),
  appshell: slice(AppShellThemeSlice),
  sidebar: slice(SidebarThemeSlice),
};
const IDS = Object.keys(SLICES);

const v = (id: string, ...names: string[]) => names.map((n) => `--ai-${id}-${n}`);
/** The contract's table: group -> the variables it owns. */
const TABLE: Record<string, Record<string, string[]>> = {
  accordion: {
    headerPadding: v('accordion', 'header-padding'),
    itemGap: v('accordion', 'item-gap'),
    frame: v('accordion', 'border-radius', 'border'),
    panel: v('accordion', 'animation', 'close-animation'),
  },
  collapsible: { padding: v('collapsible', 'header-padding', 'content-padding') },
  tab: {
    size: v('tab', 'padding', 'font-size'),
    active: v('tab', 'border-radius', 'active-bg', 'active-color', 'active-border'),
    inactive: v('tab', 'inactive-color'),
    panel: v('tab', 'panel-animation'),
  },
  stepper: {
    size: v('stepper', 'indicator-size', 'font-size'),
    transition: v('stepper', 'enter-forward', 'enter-backward'),
  },
  appshell: { density: v('appshell', 'header-padding', 'main-padding', 'sidebar-padding', 'sidebar-width', 'sidebar-padding-block', 'sidebar-inset') },
  sidebar: { itemGap: v('sidebar', 'item-gap') },
};

const HAIRLINE = { line: 'solid', width: 'hairline' };
const DEFAULTS: Record<string, Rec> = {
  accordion: { headerPadding: { step: 'md' }, itemGap: { step: 'sm' }, frame: { variant: 'cards', edge: HAIRLINE }, panel: { animation: 'slide-fade' } },
  collapsible: { padding: { step: 'md' } },
  tab: { size: { step: 'md' }, active: { variant: 'pills', subtheme: 'primary' }, inactive: {}, panel: { transition: 'fade' } },
  stepper: { size: { step: 'md' }, transition: { enter: 'slide' } },
  appshell: { density: { step: 'md' } },
  sidebar: { itemGap: { step: 'sm' } },
};

const S3 = ['sm', 'md', 'lg'];
const S5 = ['xs', 'sm', 'md', 'lg', 'xl'];
/** The chain groups and their ladders: all on the spacing axis; a leading `none` is a fixed point. */
const CHAINS: Record<string, Record<string, string[]>> = {
  accordion: { headerPadding: S5, itemGap: ['none', ...S3] },
  collapsible: { padding: S5 },
  tab: { size: S3 },
  stepper: { size: S3 },
  appshell: { density: ['none', ...S5] },
  sidebar: { itemGap: ['none', ...S3] },
};

/** A missing adapter member is the missing port, said by name rather than as "undefined is not a function". */
function grouped(id: string) {
  const s = SLICES[id];
  const { applyPatch, compileMoves, normalizePatch, patchSchema, statePatch } = s;
  if (!applyPatch || !compileMoves || !normalizePatch || !patchSchema || !statePatch) throw new Error(`${id} is not a grouped slice (B1)`);
  return { s, applyPatch, compileMoves, normalizePatch, patchSchema, statePatch };
}
const stateWith = (id: string, group: string, value: unknown): Rec => ({ ...SLICES[id].defaultState, [group]: value });
const pick = (vars: Record<string, string>, names: string[]) => Object.fromEntries(names.map((n) => [n, vars[n]]));

describe.each(IDS)('B1, %s: the shape of the grouped slice', (id) => {
  it('owns exactly the groups and variables of the contract table', () => {
    const got = Object.fromEntries(Object.entries(SLICES[id].ownedVars ?? {}).map(([g, names]) => [g, [...(names as string[])].sort()]));
    expect(got).toEqual(Object.fromEntries(Object.entries(TABLE[id]).map(([g, names]) => [g, [...names].sort()])));
  });

  it('has the contract`s default state', () => {
    expect(SLICES[id].defaultState).toEqual(DEFAULTS[id]);
  });

  it('agreement: every valid value of every group (every sum variant) emits every variable the slice owns, and is kept as it is', () => {
    const { s, applyPatch } = grouped(id);
    const all = Object.values(TABLE[id]).flat().sort();
    expect(Object.keys(CONTAINER_DOMAINS[id]).sort()).toEqual(Object.keys(TABLE[id]).sort());
    for (const [group, values] of Object.entries(CONTAINER_DOMAINS[id])) {
      for (const value of values) {
        const state = stateWith(id, group, value);
        expect(applyPatch(state, {}), `${group} ${JSON.stringify(value)} is not a valid value`).toEqual(state);
        const vars = s.getCSSVariables(state);
        expect(Object.keys(vars).sort(), `${group} ${JSON.stringify(value)}`).toEqual(all);
        for (const name of all) expect(typeof vars[name], `${name} at ${JSON.stringify(value)}`).toBe('string');
      }
    }
  });
});

// ---- schema iff normal --------------------------------------------------------------------------------------------

const PROBES = ['xs', 'sm', 'md', 'lg', 'xl', 'none', 'hairline', 'ghost', 'bordered', 'cards', 'pills', 'solid', 'primary', 'fade', 'zzz', 3, null, true, {}];
const isRec = (x: unknown): x is Rec => typeof x === 'object' && x !== null && !Array.isArray(x);
/** Near misses of a valid value: a key added, a key dropped, every leaf swapped for every probe, at any depth. */
function mutations(value: unknown): unknown[] {
  if (!isRec(value)) return PROBES;
  const out: unknown[] = [{ ...value, extra: 1 }];
  for (const key of Object.keys(value)) {
    const without = { ...value };
    delete without[key];
    out.push(without);
    for (const m of mutations(value[key])) out.push({ ...value, [key]: m });
  }
  return out;
}

describe.each(IDS)('B1, T30, %s: the patch schema accepts a constant exactly when it is in normal form', (id) => {
  it('over every valid value and every near miss of it', () => {
    const { s, applyPatch, patchSchema } = grouped(id);
    const schema = patchSchema(z);
    let refused = 0;
    for (const group of withoutUnits(id, Object.keys(CONTAINER_DOMAINS[id]))) {
      const candidates = CONTAINER_DOMAINS[id][group].flatMap((value) => [value, ...mutations(value)]);
      for (const value of candidates) {
        const applied = applyPatch(s.defaultState, { [group]: { kind: 'const', value } })[group];
        const normal = JSON.stringify(sortKeys(applied)) === JSON.stringify(sortKeys(value));
        if (!normal) refused++;
        expect(schema.safeParse({ [group]: { kind: 'const', value } }).success, `${group} ${JSON.stringify(value)}`).toBe(normal);
      }
    }
    expect(refused, 'the near misses include values that are not normal').toBeGreaterThan(0);
  });
});

function sortKeys(x: unknown): unknown {
  return isRec(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sortKeys(x[k])])) : x;
}

// ---- chains ------------------------------------------------------------------------------------------------------

describe.each(IDS)('B1, B5, %s: the chain groups, their ladders and their axis', (id) => {
  it('the spacing-axis chains are exactly the `{ step }` groups of the table, and no sum field is one', () => {
    expect([...(SLICES[id].spacingGroups ?? [])].sort()).toEqual(Object.keys(CHAINS[id]).sort());
    expect(SLICES[id].spacingFields ?? []).toEqual([]);
  });

  it('a shift walks the ladder, clamped to its ends; `none` is a fixed point (V1: a Size3 group never reaches xs or xl)', () => {
    const { applyPatch, compileMoves } = grouped(id);
    for (const [group, ladder] of Object.entries(CHAINS[id])) {
      const floor = ladder[0] === 'none' ? 1 : 0;
      ladder.forEach((step, i) => {
        for (let by = -7; by <= 7; by++) {
          const want = step === 'none' ? 'none' : ladder[Math.min(ladder.length - 1, Math.max(floor, i + by))];
          const got = applyPatch(stateWith(id, group, { step }), compileMoves([{ kind: 'shift', group, by }]));
          expect(got[group], `${group} ${step} shifted by ${by}`).toEqual({ step: want });
        }
      });
    }
  });
});

describe('B5, P1: densityShift moves every chain group of the six slices', () => {
  it('names them, and only them', () => {
    const d = densityShift(1) as Record<string, Rec>;
    for (const id of IDS) expect(Object.keys(d[id] ?? {}).sort(), id).toEqual(Object.keys(CHAINS[id]).sort());
  });

  it('tab size and stepper size move with it, one step from the default', () => {
    for (const id of ['tab', 'stepper']) {
      const { s, applyPatch } = grouped(id);
      expect(applyPatch(s.defaultState, (densityShift(1) as Record<string, Rec>)[id]).size, id).toEqual({ step: 'lg' });
      expect(applyPatch(s.defaultState, (densityShift(-1) as Record<string, Rec>)[id]).size, id).toEqual({ step: 'sm' });
    }
  });
});

// ---- emission equals the flat slices' ----------------------------------------------------------------------------

/** The two allowed differences: `var()` fallbacks are ignored, and a zero-width border is `none`. */
function canonical(value: string): string {
  let out = '';
  let depth = 0;
  let skipFrom = -1; // the parenthesis depth of the `var(` whose fallback is being skipped
  const opens: boolean[] = []; // per open parenthesis: is it a `var(`
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (c === '(') {
      opens.push(value.slice(0, i).endsWith('var'));
      depth++;
    } else if (c === ')') {
      if (skipFrom === depth) skipFrom = -1;
      opens.pop();
      depth--;
    } else if (c === ',' && skipFrom < 0 && opens[opens.length - 1]) {
      skipFrom = depth;
    }
    if (skipFrom < 0) out += c;
  }
  return /^0 solid /.test(out) ? 'none' : out;
}

const edgeOf = (width: string) => (width === 'none' ? { line: 'none' } : { line: 'solid', width });
/** Each flat state of the old slice as the grouped value that stands for it. */
const TO_GROUP: Record<string, Record<string, (f: Record<string, string>) => unknown>> = {
  accordion: {
    headerPadding: (f) => ({ step: f.headerPadding }),
    itemGap: (f) => ({ step: f.itemGap }),
    frame: (f) => (f.variant === 'ghost' ? { variant: 'ghost' } : { variant: f.variant, edge: edgeOf(f.borderWidth) }),
    panel: (f) => ({ animation: f.panelAnimation }),
  },
  collapsible: { padding: (f) => ({ step: f.padding }) },
  tab: {
    size: (f) => ({ step: f.size }),
    active: (f) => ({ variant: f.variant, subtheme: f.activeSubtheme, ...(f.variant === 'cards' ? { edge: edgeOf(f.activeBorderWidth) } : {}) }),
    inactive: () => ({}),
    panel: (f) => ({ transition: f.panelTransition }),
  },
  stepper: { size: (f) => ({ step: f.size }), transition: (f) => ({ enter: f.stepTransition }) },
  appshell: { density: (f) => ({ step: f.density }) },
  sidebar: { itemGap: (f) => ({ step: f.itemGap }) },
};
const ROWS: Record<string, Record<string, number>> = {
  accordion: { headerPadding: 5, itemGap: 4, frame: 21, panel: 4 },
  collapsible: { padding: 5 },
  tab: { size: 3, active: 112, inactive: 1, panel: 3 },
  stepper: { size: 3, transition: 3 },
  appshell: { density: 6 },
  sidebar: { itemGap: 4 },
};
type Baseline = Record<string, Record<string, { flat: Record<string, string>; vars: Record<string, string> }[]>>;
const BASE = baseline as unknown as Baseline;

describe('the comparison of the equivalence law (the oracle`s own check)', () => {
  it('drops var() fallbacks, nested too, and reads a zero-width border as none', () => {
    expect(canonical('var(--a, #fff)')).toBe('var(--a)');
    expect(canonical('0 var(--a, var(--b, rgb(0,0,0))) calc(var(--c) * 2)')).toBe('0 var(--a) calc(var(--c) * 2)');
    expect(canonical('0 solid var(--ai-color-border, #e5e7eb)')).toBe('none');
    expect(canonical('thin solid var(--ai-color-border, #e5e7eb)')).toBe('thin solid var(--ai-color-border)');
  });

  it('the baseline holds every row of every group of the table', () => {
    const counts = Object.fromEntries(Object.entries(BASE).map(([id, groups]) => [id, Object.fromEntries(Object.entries(groups).map(([g, rows]) => [g, rows.length]))]));
    expect(counts).toEqual(ROWS);
  });
});

describe.each(IDS)('B1, %s: each flat state`s grouped state emits the same variables', (id) => {
  it.each(Object.keys(TABLE[id]))('group %s', (group) => {
    const { s, applyPatch } = grouped(id);
    for (const row of BASE[id][group]) {
      const state = stateWith(id, group, TO_GROUP[id][group](row.flat));
      expect(applyPatch(state, {}), `${JSON.stringify(row.flat)} maps to a valid state`).toEqual(state);
      const got = pick(s.getCSSVariables(state), Object.keys(row.vars)); // the frozen baseline's variables; the added sites are checked below and in insetSites
      const canon = (vars: Record<string, string>) => Object.fromEntries(Object.entries(vars).map(([k, x]) => [k, canonical(x)]));
      expect(canon(got), JSON.stringify(row.flat)).toEqual(canon(row.vars));
    }
  });
});

describe('#1308 step 6: the sidebar inset is an added site on appshell.density (the frozen baseline above is unchanged)', () => {
  it('density emits --ai-appshell-sidebar-inset: one token, 0.75rem x step, a bare 0 at none, and the four baseline variables are still there', () => {
    const { s } = grouped('appshell');
    for (const row of BASE.appshell.density) {
      const vars = s.getCSSVariables({ density: { step: row.flat.density } });
      for (const name of Object.keys(row.vars)) expect(vars[name], name).toBeTypeOf('string');
      expect(vars['--ai-appshell-sidebar-inset'], row.flat.density).toBeTypeOf('string');
    }
    expect(s.getCSSVariables({ density: { step: 'none' } })['--ai-appshell-sidebar-inset']).toBe('0');
    expect(s.getCSSVariables({ density: { step: 'md' } })['--ai-appshell-sidebar-inset']).toMatch(/--ai-scale-md\) \* 1\.5\)$/);
  });
});

describe('B1: a sidebar step of none keeps the md sidebar width (V3)', () => {
  it('appshell.density none', () => {
    const { s } = grouped('appshell');
    const width = (step: string) => s.getCSSVariables({ density: { step } })['--ai-appshell-sidebar-width'];
    expect(width('none')).toBe(width('md'));
    expect(width('none')).toMatch(/--ai-scale-md/);
  });
});

// ---- compile-time laws (checked by tsc) ---------------------------------------------------------------------------

type Eq<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
export const typeLaws = [
  // the border-width types are the shared edge width: no `none`
  true as Eq<AccordionBorderWidth, EdgeWidth>,
  true as Eq<TabActiveBorderWidth, EdgeWidth>,
  // each slice's patch is registered under its id
  true as Eq<ToolcribSlicePatchMap['accordion'], AccordionSlicePatch>,
  true as Eq<ToolcribSlicePatchMap['collapsible'], CollapsibleSlicePatch>,
  true as Eq<ToolcribSlicePatchMap['tab'], TabSlicePatch>,
  true as Eq<ToolcribSlicePatchMap['stepper'], StepperSlicePatch>,
  true as Eq<ToolcribSlicePatchMap['appshell'], AppShellSlicePatch>,
  true as Eq<ToolcribSlicePatchMap['sidebar'], SidebarSlicePatch>,
];
