// #1308 step 6: the names the step 6 tests design (API choices, recorded in the step report) and a small cascade
// that applies the toolkit's first-paint sheet to a jsdom tree.
//
// Names designed here (the contract gives the roles, not the spellings):
//  - the part marker: `data-ai-inset="part"` on Card.Content and AppShell.Sidebar, in surface mode and without
//    `paddingMode`;
//  - the row marker: the attribute `data-ai-row` (set by the `absorb` prop of Grid and HStack);
//  - the variables: `--ai-surface-inset` (inline on a part), `--ai-surface-pad-inline`, `--ai-surface-pad-end`
//    and `--ai-surface-gain` (set by the gate rules; the last three are registered `inherits: false`);
//  - the first-paint module: `src/theme/insetFirstPaint.ts` exporting `INSET_FIRST_PAINT_CSS`;
//  - the Card and AppShell spacing sites: `--ai-card-inset` and `--ai-appshell-sidebar-inset`.
//
// The cascade is the minimum the laws need: a rule applies to an element when `Element.matches` says so (jsdom's
// selector engine understands `:has(> ...)`), declarations of an inline style beat those of a sheet, and a custom
// property set by a sheet rule on an element is seen by that element only (the three gate variables are registered
// `inherits: false`; what a part publishes inline, `--ai-surface-inset`, inherits).
import { TOOLCRIB_FIRST_PAINT_CSS } from '../../theme/firstPaintStyles';
import { parseStyleRules, type CssRule } from './documentStyles';
import { boxSides, declarations, recordOf, resolveTokens, sides, substitute, varsFor, type ElementRecord, type VarMap } from './insetBaseline';
import baseline from '../fixtures/insetPre1308s6.json';

export const PART_ATTR = 'data-ai-inset';
export const PART_VALUE = 'part';
export const ROW_ATTR = 'data-ai-row';
export const INSET_VAR = '--ai-surface-inset';
export const PAD_INLINE_VAR = '--ai-surface-pad-inline';
export const PAD_END_VAR = '--ai-surface-pad-end';
export const GAIN_VAR = '--ai-surface-gain';
/** The three variables a rule sets and the inline style reads (contract item 3). */
export const GATE_VARS = [PAD_INLINE_VAR, PAD_END_VAR, GAIN_VAR] as const;
export const CORNER_VARS = ['--ai-corner-tl', '--ai-corner-tr', '--ai-corner-br', '--ai-corner-bl'] as const;
export const CARD_INSET_VAR = '--ai-card-inset';
export const SIDEBAR_INSET_VAR = '--ai-appshell-sidebar-inset';

/** The gate rules in a sheet: the unconditional style rules whose selector names a part or row marker. Throws when there are none. */
export function insetRules(css: string = TOOLCRIB_FIRST_PAINT_CSS): CssRule[] {
  const rules = parseStyleRules(css).filter((r) => r.context.length === 0 && (r.selector.includes(PART_ATTR) || r.selector.includes(ROW_ATTR)));
  return rules;
}

export function matches(el: Element, selector: string): boolean {
  try {
    return el.matches(selector);
  } catch (e) {
    throw new Error(`the selector engine cannot evaluate "${selector}": ${(e as Error).message}`);
  }
}

/** The declarations of every rule that matches `el`, in sheet order. */
export function matchedDeclarations(el: Element, rules: CssRule[]): Array<[string, string]> {
  return rules.filter((r) => matches(el, r.selector)).flatMap((r) => r.declarations.filter(([n]) => n));
}

const CORNER_LONGHANDS = ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius'];

export interface GatedRecord extends ElementRecord {
  maxWidth: string;
  /** Resolved corner radii: top-left, top-right, bottom-right, bottom-left. */
  corners: string[];
  /** The custom properties the sheet set on this very element, resolved. */
  sheetVars: Record<string, string>;
}

/** What the element computes to with the sheet applied: inline declarations beat sheet declarations, sheet variables reach the element's own reads. */
export function gatedRecord(el: Element, root: VarMap, rules: CssRule[]): GatedRecord {
  const inline = declarations(el.getAttribute('style') ?? '');
  const sheet = matchedDeclarations(el, rules);
  const vars = varsFor(el, root);
  const inlineHas = (name: string) => inline.some(([n]) => n === name);
  const sheetVars: Record<string, string> = {};
  for (const [name, value] of sheet) {
    if (!name.startsWith('--') || inlineHas(name)) continue;
    vars[name] = substitute(value, vars);
    sheetVars[name] = vars[name];
  }
  const family = (n: string) => (n.startsWith('margin') ? 'margin' : n.startsWith('padding') ? 'padding' : n);
  const inlineFamilies = new Set(inline.map(([n]) => family(n)));
  const plain = sheet.filter(([n]) => !n.startsWith('--') && !inlineFamilies.has(family(n)));
  const decls = [...plain, ...inline];
  const base = recordOf(el, root);
  const last = (name: string) => [...decls].reverse().find(([n]) => n === name)?.[1];
  const shorthand = last('border-radius');
  const corners = CORNER_LONGHANDS.map((name, i) => {
    const own = last(name);
    if (own !== undefined) return resolveTokens(own, vars).join(' ');
    return shorthand === undefined ? '' : sides(resolveTokens(shorthand.split('/')[0], vars))[i];
  });
  const widthDecl = last('width');
  return {
    ...base,
    padding: boxSides(decls, 'padding', vars),
    margin: boxSides(decls, 'margin', vars),
    width: widthDecl === undefined ? '' : resolveTokens(widthDecl, vars).join(' '),
    maxWidth: last('max-width') === undefined ? '' : substitute(last('max-width')!, vars).replace(/\s+/g, ''),
    corners,
    sheetVars,
  };
}

// ---- the baseline's own values (the oracle for "what a part has today") -------------------------------------------

type Fixture = { surface: Record<string, ElementRecord[]> };
const fixture = baseline as unknown as Fixture;

/** The Card part's padding today (md, scale 1): top, right, bottom, left, in rem. */
export const CARD_PART_PADDING: string[] = (() => {
  const part = fixture.surface['card text'].find((r) => r.padding[1] !== '0');
  if (!part) throw new Error('the fixture has no Card part');
  return part.padding;
})();

/** The sidebar's padding today. */
export const SIDEBAR_PART_PADDING: string[] = (() => {
  const part = fixture.surface['sidebar text'].find((r) => r.tag === 'aside');
  if (!part) throw new Error('the fixture has no sidebar');
  return part.padding;
})();

/** A lone Card's corner radii today, resolved. */
export const CARD_CORNERS_BASELINE = (root: VarMap, rules: CssRule[], card: Element): string[] => gatedRecord(card, root, rules).corners;
