/**
 * #1308 step 5, laws B2, B2a, B3 and B4 on the rendered container components.
 *
 * Sources outside the code (the step 5 contract comment on #1308):
 *  - B2: `overrides` is the slice's patch; old flat keys are ignored like any unknown key.
 *  - B2a, owner ruling P2: `TabStrip.Panel` takes the `panel` group only; without it the panel reads the theme.
 *  - B3, issue ruling 1: an override never changes a nested instance of the same slice; a nested instance that does
 *    not override a group writes the theme's value for it; `Filmstrip`, `TabStrip` and `TabStrip.Panel` are one slice;
 *    `Sidebar` keeps writing on the list element; a `shift` resolves against the theme's state. T75, owner ruling P3.
 *  - B4 (T67 restated): an accordion keeps its own line and takes no level when its `frame` patch is a constant that
 *    differs from the slice's default frame, or a fiber patch that changes the theme's current frame.
 *
 * Misreadings caught (frozen in the step 5 test brief): V4 (the unscoped override hook), V5 (the explicit-border test
 * compares with the theme's frame), V6 (`TabStrip.Panel` neither scopes its override nor writes the theme's value).
 *
 * The variables are read as CSS inheritance would resolve them at an element inside each instance
 * (`testUtils/effectiveVars.ts`), so nothing here depends on which element of a component carries them.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import fc from 'fast-check';
import type { ReactElement, ReactNode } from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { ThemeProvider } from '../theme/themeContext';
import type { ThemeSlice } from '../theme/slice';
import { setTo, shift } from '../theme/patchAlgebra';
import { Accordion, type AccordionProps } from '../components/Accordion/Accordion';
import { Collapsible, type CollapsibleProps } from '../components/Collapsible/Collapsible';
import { Stepper, type StepperProps } from '../components/Stepper/Stepper';
import { AppShell, type AppShellProps } from '../components/AppShell/AppShell';
import { Sidebar, type SidebarProps } from '../components/Sidebar/Sidebar';
import { TabStrip, type TabStripProps, type TabPanelProps } from '../components/TabStrip/TabStrip';
import { Filmstrip, type FilmstripProps } from '../components/Filmstrip/Filmstrip';
import { AccordionThemeSlice } from '../components/Accordion/AccordionSlice';
import { CollapsibleThemeSlice } from '../components/Collapsible/CollapsibleSlice';
import { TabThemeSlice } from '../components/TabStrip/TabSlice';
import { StepperThemeSlice } from '../components/Stepper/StepperSlice';
import { AppShellThemeSlice } from '../components/AppShell/AppShellSlice';
import { SidebarThemeSlice } from '../components/Sidebar/SidebarSlice';
import { effectiveVars, constPatch } from './testUtils/effectiveVars';
import { GROUP_ARBS } from './testUtils/groupedSliceArbs';
import { region, expectCarriers, hasLevel, dropsEdge, levelCarriers, EDGE_ATTR } from './testUtils/surfaceMode';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as never;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SEED = 20261214;

type Rec = Record<string, unknown>;
type AnySlice = ThemeSlice<Rec, Record<string, string>, Rec>;
const SLICES: Record<string, AnySlice> = {
  accordion: AccordionThemeSlice as unknown as AnySlice,
  collapsible: CollapsibleThemeSlice as unknown as AnySlice,
  tab: TabThemeSlice as unknown as AnySlice,
  stepper: StepperThemeSlice as unknown as AnySlice,
  appshell: AppShellThemeSlice as unknown as AnySlice,
  sidebar: SidebarThemeSlice as unknown as AnySlice,
};

const HAIRLINE = { line: 'solid', width: 'hairline' };
const MD = { line: 'solid', width: 'md' };
/** A theme that differs from the default in every group, so a reset is not the default by accident. */
const THEME: Record<string, Rec> = {
  accordion: { headerPadding: { step: 'sm' }, itemGap: { step: 'lg' }, frame: { variant: 'bordered', edge: MD }, panel: { animation: 'expand' } },
  collapsible: { padding: { step: 'lg' } },
  tab: { size: { step: 'sm' }, active: { variant: 'underline', subtheme: 'success' }, panel: { transition: 'scale-fade' } },
  stepper: { size: { step: 'sm' }, transition: { enter: 'fade' } },
  appshell: { density: { step: 'sm' } },
  sidebar: { itemGap: { step: 'md' } },
};

interface Kind {
  slice: string;
  /** The groups its `overrides` prop can name. */
  groups: string[];
  /** A constant for each of those groups that differs from `THEME`. */
  full: Rec;
  /** The chain group a `shift` can move, with the theme's step one up and the slice default's step one up (they differ). */
  chain?: { group: string; up: string; fromDefault: string };
  /** One instance whose content is `children`. `id` keeps event-bus ids apart. */
  mount: (id: string, overrides: unknown, children: ReactNode) => ReactElement;
}

const TAB_STRIP_FULL = { size: { step: 'lg' },active: { variant: 'cards', subtheme: 'info', edge: { line: 'solid', width: 'xl' } } };

const KINDS: Record<string, Kind> = {
  Accordion: {
    slice: 'accordion',
    groups: ['headerPadding', 'itemGap', 'frame', 'panel'],
    full: { headerPadding: { step: 'xl' }, itemGap: { step: 'none' }, frame: { variant: 'ghost' }, panel: { animation: 'none' } },
    chain: { group: 'headerPadding', up: 'md', fromDefault: 'lg' },
    mount: (_id, o, children) => <Accordion overrides={o as never} defaultValue="a" items={[{ value: 'a', title: 't', content: children }]} />,
  },
  Collapsible: {
    slice: 'collapsible',
    groups: ['padding'],
    full: { padding: { step: 'xs' } },
    chain: { group: 'padding', up: 'xl', fromDefault: 'lg' },
    mount: (_id, o, children) => (
      <Collapsible overrides={o as never} trigger="t" defaultOpen>
        {children}
      </Collapsible>
    ),
  },
  Stepper: {
    slice: 'stepper',
    groups: ['size', 'transition'],
    full: { size: { step: 'lg' }, transition: { enter: 'none' } },
    chain: { group: 'size', up: 'md', fromDefault: 'lg' },
    mount: (id, o, children) => <Stepper id={id} overrides={o as never} steps={[{ id: 's', label: 'S', content: children }]} />,
  },
  AppShell: {
    slice: 'appshell',
    groups: ['density'],
    full: { density: { step: 'xl' } },
    chain: { group: 'density', up: 'md', fromDefault: 'lg' },
    mount: (_id, o, children) => (
      <AppShell overrides={o as never}>
        <AppShell.Main>{children}</AppShell.Main>
      </AppShell>
    ),
  },
  Sidebar: {
    slice: 'sidebar',
    groups: ['itemGap'],
    full: { itemGap: { step: 'none' } },
    chain: { group: 'itemGap', up: 'lg', fromDefault: 'md' },
    mount: (id, o, children) => <Sidebar aria-label={id} overrides={o as never} items={[{ id: 'i', label: children }]} />,
  },
  TabStrip: {
    slice: 'tab',
    groups: ['size', 'active'],
    full: TAB_STRIP_FULL,
    chain: { group: 'size', up: 'md', fromDefault: 'lg' },
    mount: (id, o, children) => <TabStrip id={`strip-${id}`} overrides={o as never} items={[{ id: 'a', label: children }]} />,  },
  Filmstrip: {
    slice: 'tab',
    groups: ['size', 'active'],
    full: TAB_STRIP_FULL,
    chain: { group: 'size', up: 'md', fromDefault: 'lg' },
    mount: (id, o, children) => <Filmstrip id={`film-${id}`} overrides={o as never} items={[{ id: 'a', label: id, content: children }]} />,
  },
  'TabStrip.Panel': {
    slice: 'tab',
    groups: ['panel'],
    full: { panel: { transition: 'none' } },
    mount: (id, o, children) => (
      <>
        <TabStrip id={`panel-${id}`} items={[{ id: 'a', label: 'A' }]} />
        <TabStrip.Panel groupId={`panel-${id}`} value="a" {...({ overrides: o } as object)}>
          {children}
        </TabStrip.Panel>
      </>
    ),
  },
};

const TAB_KINDS = ['TabStrip', 'Filmstrip', 'TabStrip.Panel'];
/** [outer, inner] pairs of one slice: each component in itself, and every pair of the three tab components. */
const PAIRS: [string, string][] = [
  ...Object.keys(KINDS).filter((k) => !TAB_KINDS.includes(k)).map((k): [string, string] => [k, k]),
  ...TAB_KINDS.flatMap((o) => TAB_KINDS.map((i): [string, string] => [o, i])),
];

/** The theme state, the slice's variables at the theme, and at the theme plus one instance's patch. */
function oracle(id: string) {
  const s = SLICES[id];
  const { applyPatch } = s;
  if (!applyPatch) throw new Error(`${id} is not a grouped slice (B1)`);
  const ctx = { separation: 'border' } as never;
  const themeState = applyPatch(s.defaultState, constPatch(THEME[id]));
  const names = Object.keys(s.getCSSVariables(s.defaultState));
  const at = (patch: object): Record<string, string> => s.getCSSVariables(applyPatch(themeState, patch as Rec), ctx);
  const themeVars = at({});
  const want = (patch: object) => Object.fromEntries(names.map((n) => [n, at(patch)[n]]));
  return { names, themeVars, want };
}

const themed = (ui: ReactNode) => (
  <ThemeProvider initialSliceStates={Object.fromEntries(Object.entries(THEME).map(([k, v]) => [k, constPatch(v)])) as never}>{ui}</ThemeProvider>
);

/** Some components put their content inside a link or button, where a nested component is invalid HTML; React says so. */
function allowNestedMarkup() {
  const original = console.error;
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    if (!/cannot be a descendant|cannot contain|cannot appear as/i.test(args.map(String).join(' '))) original(...args);
  });
}

/** Mounts `n1` around `n2` around `n3`... and returns each instance's probe element. */
async function nest(levels: { kind: string; overrides: object }[], wrap: (ui: ReactNode) => ReactElement = themed) {
  allowNestedMarkup();
  const build = (i: number): ReactNode =>
    i >= levels.length ? null : KINDS[levels[i].kind].mount(`n${i}`, levels[i].overrides, (
      <>
        <span data-testid={`n${i}`}>x</span>
        {build(i + 1)}
      </>
    ));
  render(wrap(build(0)));
  const probes: HTMLElement[] = [];
  for (let i = 0; i < levels.length; i++) probes.push(await screen.findByTestId(`n${i}`));
  return probes;
}

const patchArb = (kind: Kind): fc.Arbitrary<Rec> =>
  fc.record(
    Object.fromEntries(
      kind.groups.map((g) => {
        const constant = GROUP_ARBS[kind.slice][g].map((v) => setTo(v) as unknown);
        const relative = fc.integer({ min: -3, max: 3 }).filter((n) => n !== 0).map((n) => shift(n) as unknown);
        return [g, kind.chain?.group === g ? fc.oneof(constant, relative) : constant];
      }),
    ),
    { requiredKeys: [] },
  );

describe.each(PAIRS)('B3 instance scope: %s around %s', (outer, inner) => {
  const id = KINDS[outer].slice;

  it('an inner instance with no overrides resolves the theme`s values under a fully overridden outer one (V4, V6)', async () => {
    const { names, themeVars, want } = oracle(id);
    const [a, b] = await nest([
      { kind: outer, overrides: constPatch(KINDS[outer].full) },
      { kind: inner, overrides: {} },
    ]);
    expect(effectiveVars(a, names, themeVars), 'the outer instance keeps its own override').toEqual(want(constPatch(KINDS[outer].full)));
    expect(want(constPatch(KINDS[outer].full)), 'the override differs from the theme').not.toEqual(want({}));
    expect(effectiveVars(b, names, themeVars), 'the inner instance').toEqual(want({}));
  });

  it('LAW: at every depth the variables are the theme with that instance`s own patch', async () => {
    const { names, themeVars, want } = oracle(id);
    await fc.assert(
      fc.asyncProperty(patchArb(KINDS[outer]), patchArb(KINDS[inner]), patchArb(KINDS[outer]), async (p1, p2, p3) => {
        const patches = [p1, p2, p3];
        const probes = await nest([
          { kind: outer, overrides: p1 },
          { kind: inner, overrides: p2 },
          { kind: outer, overrides: p3 },
        ]);
        probes.forEach((el, i) => expect(effectiveVars(el, names, themeVars), `depth ${i}`).toEqual(want(patches[i])));
        cleanup();
      }),
      { seed: SEED, numRuns: 8 },
    );
  }, 30_000);
});

describe.each(Object.keys(KINDS).filter((k) => KINDS[k].chain))('B2, B3 relative patches: %s', (name) => {
  const kind = KINDS[name];
  const { group, up, fromDefault } = kind.chain!;

  it('shift(+1) is one step up from the theme, also inside an instance that overrides the same group', async () => {
    const { names, themeVars, want } = oracle(kind.slice);
    const one = { [group]: setTo({ step: up }) };
    const [, inner] = await nest([
      { kind: name, overrides: constPatch({ [group]: kind.full[group] }) },
      { kind: name, overrides: { [group]: shift(1) } },
    ]);
    // The expected value differs from a no-op, from the outer constant and from a shift off the slice default.
    expect(want(one)).not.toEqual(want({}));
    expect(want(one)).not.toEqual(want({ [group]: setTo(kind.full[group]) }));
    expect(want(one)).not.toEqual(want({ [group]: setTo({ step: fromDefault }) }));
    expect(effectiveVars(inner, names, themeVars)).toEqual(want(one));
  });
});

/** The old flat override of each component. None of its values is a group patch, so all of it is ignored. */
const OLD_FLAT: Record<string, Rec> = {
  Accordion: { headerPadding: 'xl', itemGap: 'lg', borderWidth: 'lg', variant: 'ghost', panelAnimation: 'none' },
  Collapsible: { padding: 'xl' },
  Stepper: { size: 'sm', stepTransition: 'none' },
  AppShell: { density: 'xl' },
  Sidebar: { itemGap: 'sm' },
  TabStrip: { variant: 'cards', size: 'sm', activeSubtheme: 'info', activeBorderWidth: 'lg', panelTransition: 'none' },
  Filmstrip: { variant: 'cards', size: 'sm', activeSubtheme: 'info', activeBorderWidth: 'lg', panelTransition: 'none' },
};

/** Inline declarations of the slice's variables anywhere in the document. */
const inlineDeclarations = (names: string[]) =>
  Array.from(document.body.querySelectorAll<HTMLElement>('[style]')).flatMap((el) =>
    names.filter((n) => el.style.getPropertyValue(n) !== '').map((n) => `${el.tagName.toLowerCase()} ${n}`),
  );

describe.each(Object.keys(OLD_FLAT))('B2: %s ignores the old flat keys', (name) => {
  it('writes no variable for them', async () => {
    const names = Object.keys(SLICES[KINDS[name].slice].getCSSVariables(SLICES[KINDS[name].slice].defaultState));
    await nest([{ kind: name, overrides: OLD_FLAT[name] }]);
    expect(inlineDeclarations(names)).toEqual([]);
  });
});

describe('B2a: TabStrip.Panel`s overrides are the panel group', () => {
  it.each(['fade', 'scale-fade', 'none'])('a panel override of %s reaches the panel', async (transition) => {
    const { names, themeVars, want } = oracle('tab');
    const patch = { panel: setTo({ transition }) };
    const [el] = await nest([{ kind: 'TabStrip.Panel', overrides: patch }]);
    expect(effectiveVars(el, names, themeVars)['--ai-tab-panel-animation']).toBe(want(patch)['--ai-tab-panel-animation']);
  });

  it('without it the panel reads the theme`s transition', async () => {
    const { names, themeVars, want } = oracle('tab');
    const [el] = await nest([{ kind: 'TabStrip.Panel', overrides: {} }]);
    expect(effectiveVars(el, names, themeVars)).toEqual(want({}));
  });
});

describe('B3: what is left as it was', () => {
  it.each(Object.keys(KINDS))('pin, T75: a lone %s with no overrides writes none of its slice`s variables inline', async (name) => {
    const s = SLICES[KINDS[name].slice];
    await nest([{ kind: name, overrides: {} }]);
    expect(inlineDeclarations(Object.keys(s.getCSSVariables(s.defaultState)))).toEqual([]);
  });

  it('Sidebar writes its variables on the list element', async () => {
    await nest([{ kind: 'Sidebar', overrides: { itemGap: setTo({ step: 'sm' }) } }]);
    const list = document.querySelector('ul') as HTMLElement;
    expect(list.style.getPropertyValue('--ai-sidebar-item-gap')).not.toBe('');
  });

  it('an instance of another slice in between does not undo the reset', async () => {
    const { names, themeVars, want } = oracle('accordion');
    const [, , inner] = await nest([
      { kind: 'Accordion', overrides: constPatch(KINDS.Accordion.full) },
      { kind: 'Collapsible', overrides: {} },
      { kind: 'Accordion', overrides: {} },
    ]);
    expect(effectiveVars(inner, names, themeVars)).toEqual(want({}));
  });
});

// ---- B4: the Accordion's explicit border in surface mode ----------------------------------------------------------

describe('B4, T67: an Accordion`s explicit border choice', () => {
  const CARDS = { variant: 'cards', edge: HAIRLINE };
  const items = [{ value: 'a', title: 'Title A', content: 'body' }];
  const constant = (value: object) => ({ frame: setTo(value) });
  const fiber = (variant: string, edge: object) => ({ frame: { kind: 'fiber', fibers: { [variant]: { edge: setTo(edge) } } } });

  function mount(themeFrame: object | undefined, overrides: object | undefined) {
    const states = themeFrame && ({ accordion: { frame: setTo(themeFrame) } } as never);
    return render(
      <ThemeProvider initialSliceStates={states}>{region(<Accordion items={items} defaultValue="a" overrides={overrides as never} />)}</ThemeProvider>,
    ).container;
  }
  const takesLevel = (container: Element) => {
    const [acc] = expectCarriers(container, 1);
    expect(hasLevel(acc, 1)).toBe(true);
    expect(dropsEdge(acc)).toBe(true);
  };
  const keepsOwnLine = (container: Element) => {
    expect(levelCarriers(container)).toEqual([]);
    expect(container.querySelectorAll(`[${EDGE_ATTR}]`)).toHaveLength(0);
  };

  const THEME_MD = { variant: 'cards', edge: MD };
  it.each([
    ['no override', undefined, undefined],
    ['a restated default', undefined, constant(CARDS)],
    ['overrides of other groups', undefined, { headerPadding: setTo({ step: 'xl' }) }],
    ['a fiber patch that restates the theme`s frame', undefined, fiber('cards', HAIRLINE)],
    ['a fiber patch on a variant the theme is not', undefined, fiber('bordered', MD)],
    ['a theme-level frame', THEME_MD, undefined],
    ['a theme-level frame and a restated default (V5)', THEME_MD, constant(CARDS)],
    ['a fiber patch that restates a theme-level frame', THEME_MD, fiber('cards', MD)],
  ])('is not made by %s: surface mode gives the level', (_what, themeFrame, overrides) => {
    takesLevel(mount(themeFrame, overrides));
  });

  it.each([
    ['a cards edge of another width', undefined, constant({ variant: 'cards', edge: MD })],
    ['a cards edge of no line', undefined, constant({ variant: 'cards', edge: { line: 'none' } })],
    ['the bordered variant', undefined, constant({ variant: 'bordered', edge: HAIRLINE })],
    ['the ghost variant', undefined, constant({ variant: 'ghost' })],
    ['a fiber patch that changes the theme`s frame', undefined, fiber('cards', MD)],
    ['a constant equal to a theme-level frame but not to the default', THEME_MD, constant(THEME_MD)],
    ['a fiber patch back to the default width over a theme-level frame', THEME_MD, fiber('cards', HAIRLINE)],
  ])('is made by %s: it takes no level', (_what, themeFrame, overrides) => {
    keepsOwnLine(mount(themeFrame, overrides));
  });
});

// ---- compile-time laws (checked by tsc) ---------------------------------------------------------------------------

export const typeLaws = () => {
  const accepted: [
    AccordionProps['overrides'],
    CollapsibleProps['overrides'],
    StepperProps['overrides'],
    AppShellProps['overrides'],
    SidebarProps['overrides'],
    TabStripProps['overrides'],
    FilmstripProps['overrides'],
    TabPanelProps['overrides'],
  ] = [
    { headerPadding: shift(1), frame: setTo({ variant: 'ghost' }) },
    { padding: setTo({ step: 'xl' }) },
    { size: shift(1), transition: setTo({ enter: 'none' }) },
    { density: setTo({ step: 'none' }) },
    { itemGap: shift(-1) },
    { size: shift(1), active: setTo({ variant: 'pills', subtheme: 'info' }) },
    { active: setTo({ variant: 'cards', subtheme: 'info', edge: { line: 'none' } }) },
    { panel: setTo({ transition: 'none' }) },
  ];
  // B2: old flat keys do not type-check
  // @ts-expect-error old flat key
  const a: AccordionProps['overrides'] = { borderWidth: 'md' };
  // @ts-expect-error old flat value
  const b: CollapsibleProps['overrides'] = { padding: 'md' };
  // @ts-expect-error old flat key
  const c: StepperProps['overrides'] = { stepTransition: 'none' };
  // @ts-expect-error old flat value
  const d: AppShellProps['overrides'] = { density: 'md' };
  // @ts-expect-error old flat value
  const e: SidebarProps['overrides'] = { itemGap: 'md' };
  // @ts-expect-error old flat key
  const f: TabStripProps['overrides'] = { activeSubtheme: 'info' };
  // P2: the panel group left TabStrip and Filmstrip, and is the only one of TabStrip.Panel
  // @ts-expect-error not a TabStrip group
  const g: TabStripProps['overrides'] = { panel: setTo({ transition: 'none' }) };
  // @ts-expect-error not a Filmstrip group
  const h: FilmstripProps['overrides'] = { panel: setTo({ transition: 'none' }) };
  // @ts-expect-error not a TabStrip.Panel group
  const i: TabPanelProps['overrides'] = { size: shift(1) };
  return [accepted, a, b, c, d, e, f, g, h, i];
};
