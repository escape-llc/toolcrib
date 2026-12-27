/**
 * LAWS.md T96 (component code carries no literal colour or default fallback), for the group emissions.
 * Step 1b of #1308 (issue body, "Laws ... closed terms"; step 1 ruling on hard-coded color fallbacks: "Each `var()`
 * reference loses its literal fallback, because the root sheet always defines the token").
 *
 * The law: a group's emission is a closed term in color. No value any `edgeGroup` or `roleFillGroup` writes contains a color
 * literal (hex, `rgb(`, `hsl(` and the other color functions, or a named color). The only color form allowed is a
 * `var(--ai-...)` reference with no fallback. `transparent` is allowed (the `none` role's fill is no color: it is the absence
 * of one; flagged for a ruling in the step report). The theme's root sheet owns every token these groups read, so a fallback
 * is dead weight that hides a missing token (`closedTerm.law.property.test.ts` checks the owners).
 * Laws: LAWS.md has no ID for the closed-term law yet; the source is the issue body and the ruling above.
 *
 * Exhaustive where finite: every `Edge` (`none` and each of the six widths) and every `SurfaceRole`, under every
 * separation, so no value is skipped. The helper throws when nothing was emitted, so no test passes on an empty scan.
 */
import { describe, it, expect } from 'vitest';
import { edgeGroup, type Edge } from '../theme/groups/edgeGroup';
import { roleFillGroup, SURFACE_ROLES, type SurfaceRole } from '../theme/groups/surfaceRoleGroup';
import { SIZE5_STEPS } from '../theme/scale';
import type { ThemeSliceContext } from '../theme/slice';
import { cardGrouped } from '../components/Card/CardSlice';
import { tableGrouped } from '../components/DataTable/DataTableSlice';
import { accordionGrouped } from '../components/Accordion/AccordionSlice';
import { tabGrouped } from '../components/TabStrip/TabSlice';

const NAMED_COLORS = (
  'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan ' +
  'darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey ' +
  'darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink ' +
  'indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen ' +
  'lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue ' +
  'mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise ' +
  'palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray ' +
  'slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen currentcolor canvas canvastext'
).split(' ');

const COLOR_FUNCTION = /\b(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(/i;
const HEX = /#[0-9a-f]{3,8}\b/i;
const NAMED = new RegExp(`\\b(${NAMED_COLORS.join('|')})\\b`, 'i');
/** A `var()` reference to an `--ai-` token with no fallback. */
const BARE_AI_VAR = /var\(\s*--ai-[\w-]+\s*\)/g;

/** What is wrong with a value, empty when it is a closed term in color: references with a fallback, or any literal. */
export function colorViolations(value: string): string[] {
  const out: string[] = [];
  for (const m of value.matchAll(/var\(([^)]*)\)/g)) if (m[1].includes(',')) out.push(`fallback in ${m[0]}`);
  for (const m of value.matchAll(/var\(\s*(--[\w-]+)/g)) if (!m[1].startsWith('--ai-')) out.push(`reference to a token outside --ai-: ${m[1]}`);
  const rest = value.replace(BARE_AI_VAR, '').replace(/var\([^)]*\)/g, '');
  if (HEX.test(rest) || HEX.test(value)) out.push(`hex literal in ${value}`);
  if (COLOR_FUNCTION.test(value)) out.push(`color function in ${value}`);
  if (NAMED.test(rest)) out.push(`named color in ${value}`);
  return out;
}

describe('colorViolations finds each form of literal (the scan is not vacuous)', () => {
  it('flags hex, functions, named colors and fallbacks; passes a bare token, transparent and a width', () => {
    for (const bad of ['#e5e7eb', '#fff', 'rgb(0 0 0)', 'rgba(0,0,0,.5)', 'hsl(0 0% 0%)', 'oklch(0.5 0.1 20)', 'color-mix(in srgb, red, blue)', 'solid red', '1px solid #000', 'var(--ai-color-border, #e5e7eb)', 'var(--ai-color-surface, white)', 'var(--ai-color-surface, var(--ai-x))']) {
      expect(colorViolations(bad), bad).not.toEqual([]);
    }
    for (const good of ['var(--ai-color-border)', 'transparent', 'none', 'thin solid var(--ai-color-border)', 'calc(var(--ai-scale-md) * 2) solid var(--ai-color-border)', 'var(--ai-color-surface-container)']) {
      expect(colorViolations(good), good).toEqual([]);
    }
  });
});

const separations = [undefined, 'border', 'surface'] as const;
const ctxOf = (separation: (typeof separations)[number]) => ({ separation }) as unknown as ThemeSliceContext;

/** Every value `emit` writes for each given state under each separation. Throws when it wrote nothing, so a scan cannot pass empty. */
function emittedValues<G>(group: { emit: (v: G, ctx?: ThemeSliceContext) => Record<string, string | null> }, states: readonly G[]): { at: string; value: string }[] {
  const out: { at: string; value: string }[] = [];
  for (const state of states) {
    for (const separation of separations) {
      for (const [name, value] of Object.entries(group.emit(state, ctxOf(separation)))) {
        if (value !== null) out.push({ at: `${name} @ ${JSON.stringify(state)} / ${String(separation)}`, value });
      }
    }
  }
  if (out.length === 0) throw new Error('emittedValues: nothing was emitted, the scan would pass vacuously');
  return out;
}

const EDGES: Edge[] = [{ line: 'none' }, ...[...SIZE5_STEPS, 'hairline' as const].map((width) => ({ line: 'solid' as const, width }))];

describe('closed terms in color: edgeGroup', () => {
  const group = edgeGroup({ var: '--c-edge', defaultValue: { line: 'none' } });

  it('every edge value is enumerated (none plus each width)', () => {
    expect(EDGES).toHaveLength(1 + SIZE5_STEPS.length + 1);
    expect(new Set(EDGES.map((e) => JSON.stringify(e))).size).toBe(EDGES.length);
  });

  it('no emitted value contains a color literal or a fallback, for every edge under every separation', () => {
    for (const { at, value } of emittedValues(group, EDGES)) expect(colorViolations(value), at).toEqual([]);
  });

  it('a solid edge reads the border token, bare', () => {
    const solid = group.emit({ line: 'solid', width: 'md' })['--c-edge'] as string;
    expect(solid).toMatch(/var\(--ai-color-border\)/);
  });

  it('the Card and DataTable edges (the real users of edgeGroup) are closed too', () => {
    const states = EDGES.map((headerEdge) => ({ ...cardGrouped.defaultState, headerEdge }));
    for (const { at, value } of emittedValues(cardGrouped, states)) expect(colorViolations(value), at).toEqual([]);
    for (const { at, value } of emittedValues(tableGrouped, [tableGrouped.defaultState])) expect(colorViolations(value), at).toEqual([]);
  });

  // #1308 step 5: the Accordion frame and the Tab active sum hold an `Edge`. Only the edge's own variable is scanned;
  // the other colours of these groups are not edge emissions.
  it('the Accordion item border and the Tab card border are closed too', () => {
    for (const edge of EDGES) {
      const accordion = accordionGrouped.emit({ ...accordionGrouped.defaultState, frame: { variant: 'cards', edge } } as never) as Record<string, string>;
      expect(colorViolations(accordion['--ai-accordion-border']), JSON.stringify(edge)).toEqual([]);
      const tab = tabGrouped.emit({ ...tabGrouped.defaultState, active: { variant: 'cards', subtheme: 'primary', edge } } as never) as Record<string, string>;
      expect(colorViolations(tab['--ai-tab-active-border']), JSON.stringify(edge)).toEqual([]);
    }
  });
});

describe('closed terms in color: roleFillGroup', () => {
  // One option per surface role, so the enumeration is the whole closed set.
  const options = Object.fromEntries(SURFACE_ROLES.map((r) => [r, r])) as Record<SurfaceRole, SurfaceRole>;
  const group = roleFillGroup({ var: '--c-fill', field: 'paint', options, defaultOption: 'none' });
  const states = SURFACE_ROLES.map((paint) => ({ paint }));

  it('every surface role is enumerated', () => {
    expect(states).toHaveLength(SURFACE_ROLES.length);
    expect(SURFACE_ROLES).toContain('level-3');
  });

  it('no emitted value contains a color literal or a fallback, for every role under every separation', () => {
    for (const { at, value } of emittedValues(group, states)) expect(colorViolations(value), at).toEqual([]);
  });

  it('every role other than none reads a bare surface token', () => {
    for (const paint of SURFACE_ROLES.filter((r) => r !== 'none')) {
      expect(group.emit({ paint })['--c-fill'], paint).toMatch(/^var\(--ai-color-surface(-container|-[0-3])?\)$/);
    }
  });
});
