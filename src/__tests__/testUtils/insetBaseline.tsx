// #1308 step 6, law T83 (same when no container, and border mode): the capture the frozen fixture
// `fixtures/insetPre1308s6.json` and the law test share.
//
// What is captured, per rendered element (document order): the tag, the role, the inline padding, margin, display
// and width read as the browser would resolve them (the four sides, `var()` substituted from the theme's root
// sheet and from the inline custom properties of the element's ancestors, `calc()` evaluated), and every
// `data-ai-*` attribute. Resolution, not the style text, because step 6 deliberately changes the inline text
// (`padding` becomes `padding-block` and `padding-inline` longhands that read a variable): what the contract
// promises is the computed result. A custom property that no source in the capture defines is kept as written
// when it has no fallback, so a read of a variable the sheet would set shows as a difference.
//
// The fixture was captured at 40235f6, before any step 6 change, by `insetPre1308s6.generate.test.tsx`. The
// cases use only components and props that exist there, so the same table runs before and after the change.
import type { ReactElement, ReactNode } from 'react';
import { render, cleanup } from '@testing-library/react';
import { Card } from '../../components/Card/Card';
import { AppShell } from '../../components/AppShell/AppShell';
import { Sidebar } from '../../components/Sidebar/Sidebar';
import { Alert } from '../../components/Alert/Alert';
import { VStack, HStack } from '../../components/Layout/Stack';
import { Grid } from '../../components/Layout/Grid';
import { Block } from '../../components/Layout/Block';
import { computeServerThemeCSS } from '../../theme/serverThemeCSS';
import { scaleVariables } from '../../theme/scale';
import { SurfaceProvider } from '../../theme/SurfaceContext';
import { CONTAINERS, CONTROLS, OVERLAYS, identity } from './surfaceCases';
import { splitTopLevel } from './ruleReads';
import { evalCss } from './cssCalc';

export type VarMap = Record<string, string>;

export interface ElementRecord {
  tag: string;
  role: string;
  padding: string[];
  margin: string[];
  display: string;
  width: string;
  attrs: Record<string, string>;
}

// ---- resolution ---------------------------------------------------------------------------------------------------

/** Every variable of the first `:where(:root)` rule of the root sheet (the default point), plus the scale variables. */
export function rootVariables(): VarMap {
  const css = computeServerThemeCSS().rootVariablesCSS;
  const start = css.indexOf('{');
  const end = css.indexOf('\n}', start);
  if (start < 0 || end < 0) throw new Error('the root sheet has no first rule');
  const out: VarMap = { ...scaleVariables(1) };
  for (const line of css.slice(start + 1, end).split('\n')) {
    const m = /^\s*(--[\w-]+)\s*:\s*(.*?);?\s*$/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  if (Object.keys(out).length < 50) throw new Error(`the root sheet parsed to ${Object.keys(out).length} variables`);
  return out;
}

/** Index of the `)` that closes the `(` at `open`. */
function closing(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && --depth === 0) return i;
  }
  throw new Error(`unbalanced parenthesis in ${text}`);
}

/** `value` with every `var(--n)` and `var(--n, fallback)` replaced: the variable's value if it has one, else the fallback. */
export function substitute(value: string, vars: VarMap): string {
  let out = value;
  for (let pass = 0; pass < 40; pass++) {
    const at = out.indexOf('var(');
    if (at < 0) return out;
    const end = closing(out, at + 3);
    const body = out.slice(at + 4, end);
    let depth = 0;
    let comma = -1;
    for (let i = 0; i < body.length; i++) {
      if (body[i] === '(') depth++;
      else if (body[i] === ')') depth--;
      else if (body[i] === ',' && depth === 0) {
        comma = i;
        break;
      }
    }
    const name = (comma < 0 ? body : body.slice(0, comma)).trim();
    const fallback = comma < 0 ? undefined : body.slice(comma + 1).trim();
    const replacement = vars[name] ?? fallback;
    // No value and no fallback: keep it, spelled so the loop does not meet it again.
    out = out.slice(0, at) + (replacement ?? `VAR_UNSET(${name})`) + out.slice(end + 1);
  }
  throw new Error(`var() nesting too deep in ${value}`);
}

const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?(rem|px)?$/i;

/** One token as a number when it is a length or a `calc()` of lengths (units dropped, as `evalCss` does), else as written. */
function tokenValue(token: string): string {
  if (token === '0') return '0';
  if (NUMBER.test(token) || /^(calc|min|max)\(/.test(token)) {
    try {
      return String(Math.round(evalCss(token, {}) * 1e6) / 1e6);
    } catch {
      return token;
    }
  }
  return token;
}

export function resolveTokens(value: string, vars: VarMap): string[] {
  return splitTopLevel(substitute(value, vars)).map(tokenValue);
}

/** The four sides (top, right, bottom, left) of a one-to-four value list (CSS Box 4). */
export function sides(tokens: string[]): string[] {
  const [a, b = a, c = a, d = b] = tokens;
  return [a, b, c, d];
}

/** Declarations of a style attribute, split outside parentheses. */
export function declarations(style: string): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  let depth = 0;
  let cur = '';
  const flush = () => {
    const i = cur.indexOf(':');
    if (i > 0) out.push([cur.slice(0, i).trim().toLowerCase(), cur.slice(i + 1).trim()]);
    cur = '';
  };
  for (const ch of style) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (ch === ';' && depth === 0) flush();
    else cur += ch;
  }
  flush();
  return out;
}

const EDGES = ['top', 'right', 'bottom', 'left'] as const;

/** The custom properties set inline on the element and its ancestors, nearest last, on top of the root's. */
export function varsFor(el: Element, root: VarMap): VarMap {
  const chain: Element[] = [];
  for (let n: Element | null = el; n; n = n.parentElement) chain.unshift(n);
  const out: VarMap = { ...root };
  for (const node of chain) {
    for (const [name, value] of declarations(node.getAttribute('style') ?? '')) {
      if (name.startsWith('--')) out[name] = substitute(value, out);
    }
  }
  return out;
}

/** The final value of a box property from the inline declarations: the later declaration wins, longhands over a shorthand by order. */
export function boxSides(decls: Array<[string, string]>, prop: 'padding' | 'margin', vars: VarMap): string[] {
  let result = ['0', '0', '0', '0'];
  for (const [name, value] of decls) {
    if (name === prop) result = sides(resolveTokens(value, vars));
    else if (name === `${prop}-block`) {
      const [start, end = start] = resolveTokens(value, vars);
      result = [start, result[1], end, result[3]];
    } else if (name === `${prop}-inline`) {
      const [start, end = start] = resolveTokens(value, vars);
      result = [result[0], end, result[2], start];
    } else {
      const i = EDGES.findIndex((e) => name === `${prop}-${e}`);
      if (i >= 0) result = result.map((v, j) => (j === i ? (resolveTokens(value, vars)[0] ?? v) : v));
    }
  }
  return result;
}

export function recordOf(el: Element, root: VarMap): ElementRecord {
  const decls = declarations(el.getAttribute('style') ?? '');
  const vars = varsFor(el, root);
  const last = (name: string) => [...decls].reverse().find(([n]) => n === name)?.[1];
  const width = last('width');
  const attrs: Record<string, string> = {};
  for (const a of Array.from(el.attributes)) if (a.name.startsWith('data-ai-')) attrs[a.name] = a.value;
  return {
    tag: el.tagName.toLowerCase(),
    role: el.getAttribute('role') ?? '',
    padding: boxSides(decls, 'padding', vars),
    margin: boxSides(decls, 'margin', vars),
    display: last('display') ?? '',
    width: width === undefined ? '' : resolveTokens(width, vars).join(' '),
    attrs,
  };
}

/** Every element under `root`, in document order. Throws on an empty parse (no vacuous pass). */
export function recordsOf(root: ParentNode, vars: VarMap = rootVariables()): ElementRecord[] {
  const els = Array.from(root.querySelectorAll('*'));
  if (els.length === 0) throw new Error('no element to record');
  return els.map((el) => recordOf(el, vars));
}

// ---- the cases ----------------------------------------------------------------------------------------------------

const region = (ui: ReactNode, separation: 'surface' | 'border'): ReactElement => <SurfaceProvider separation={separation}>{ui}</SurfaceProvider>;
const ITEMS = [{ id: 'a', label: 'Alpha' }];
const SIDEBAR = <Sidebar items={ITEMS} aria-label="Main" />;

/** Cards, with a leaf in the content and in every position an ordinary child can take: no nested container anywhere. */
const CARD_LEAVES: Array<[string, () => ReactElement]> = [
  ['text', () => <Card><Card.Content>body</Card.Content></Card>],
  ['header content footer', () => <Card><Card.Header>H</Card.Header><Card.Content>B</Card.Content><Card.Footer>F</Card.Footer></Card>],
  ['divs', () => <Card><Card.Content><div>one</div><div>two</div></Card.Content></Card>],
  ['VStack', () => <Card><Card.Content><VStack><div>one</div><div>two</div></VStack></Card.Content></Card>],
  ['Grid', () => <Card><Card.Content><Grid columns={2}><div>one</div><div>two</div></Grid></Card.Content></Card>],
  ['HStack', () => <Card><Card.Content><HStack><div>one</div><div>two</div></HStack></Card.Content></Card>],
  ['inline run', () => <Card><Card.Content>before <b>bold</b> after</Card.Content></Card>],
  ['layout auto', () => <Card layout="auto"><Card.Content layout="auto">body</Card.Content></Card>],
  ['Alert (a colour domain, not a surface level)', () => <Card><Card.Content><Alert subtheme="info">note</Alert><div>after</div></Card.Content></Card>],
  // A container that is not a DOM child of the part is not absorbed: the part is as it is today.
  ['wrapped Card', () => <Card><Card.Content><div><Card><Card.Content>inner</Card.Content></Card></div></Card.Content></Card>],
  ['Card in a VStack', () => <Card><Card.Content><VStack><Card><Card.Content>inner</Card.Content></Card></VStack></Card.Content></Card>],
  ['Card in a Grid (no absorb prop)', () => <Card><Card.Content><Grid columns={2}><Card><Card.Content>one</Card.Content></Card><Card><Card.Content>two</Card.Content></Card></Grid></Card.Content></Card>],
  ['Card in an HStack (no absorb prop)', () => <Card><Card.Content><HStack><Card><Card.Content>one</Card.Content></Card></HStack></Card.Content></Card>],
];

const PADDING_MODES = ['xs', 'sm', 'md', 'lg', 'xl'] as const;

const SHELL = (sidebar: ReactNode, main: ReactNode = 'main'): ReactElement => (
  <AppShell layout="sidebar-left">
    <AppShell.Header>header</AppShell.Header>
    <AppShell.Sidebar>{sidebar}</AppShell.Sidebar>
    <AppShell.Main>{main}</AppShell.Main>
  </AppShell>
);

const SIDEBAR_LEAVES: Array<[string, () => ReactElement]> = [
  ['text', () => SHELL('side')],
  ['divs', () => SHELL(<><div>one</div><div>two</div></>)],
  ['VStack', () => SHELL(<VStack><div>one</div><div>two</div></VStack>)],
  ['Sidebar nav', () => SHELL(SIDEBAR)],
  ['Sidebar nav, collapsed', () => SHELL(<Sidebar items={ITEMS} collapsed aria-label="Main" />)],
  ['Alert', () => SHELL(<Alert subtheme="info">note</Alert>)],
  ['wrapped Card', () => SHELL(<div><Card><Card.Content>inner</Card.Content></Card></div>)],
  ['Card in a VStack', () => SHELL(<VStack><Card><Card.Content>inner</Card.Content></Card></VStack>)],
  ['Card in the main area', () => SHELL('side', <Card><Card.Content>in main</Card.Content></Card>)],
  ['sidebar-right', () => (
    <AppShell layout="sidebar-right">
      <AppShell.Header>header</AppShell.Header>
      <AppShell.Sidebar>side</AppShell.Sidebar>
      <AppShell.Main>main</AppShell.Main>
    </AppShell>
  )],
];

/** Parts that never take the inset, whatever they hold: `paddingMode`. */
const PADDING_MODE_CASES: Array<[string, () => ReactElement]> = [
  ...PADDING_MODES.map((m): [string, () => ReactElement] => [`Card.Content paddingMode ${m}`, () => <Card><Card.Content paddingMode={m}>body</Card.Content></Card>]),
  ...PADDING_MODES.map((m): [string, () => ReactElement] => [`Card.Content paddingMode ${m} around a Card`, () => <Card><Card.Content paddingMode={m}><Card><Card.Content>inner</Card.Content></Card></Card.Content></Card>]),
  ...PADDING_MODES.map((m): [string, () => ReactElement] => [`AppShell.Sidebar paddingMode ${m}`, () => (
    <AppShell layout="sidebar-left"><AppShell.Header>h</AppShell.Header><AppShell.Sidebar paddingMode={m}>side</AppShell.Sidebar><AppShell.Main>m</AppShell.Main></AppShell>
  )]),
  ...PADDING_MODES.map((m): [string, () => ReactElement] => [`AppShell.Sidebar paddingMode ${m} around a Card`, () => (
    <AppShell layout="sidebar-left"><AppShell.Header>h</AppShell.Header><AppShell.Sidebar paddingMode={m}><Card><Card.Content>inner</Card.Content></Card></AppShell.Sidebar><AppShell.Main>m</AppShell.Main></AppShell>
  )]),
];

/** Surface mode, parts with no nested container as a direct child. */
export const SURFACE_CASES: Array<[string, () => ReactElement]> = [
  ...CARD_LEAVES.map(([n, ui]): [string, () => ReactElement] => [`card ${n}`, ui]),
  ...SIDEBAR_LEAVES.map(([n, ui]): [string, () => ReactElement] => [`sidebar ${n}`, ui]),
  ...PADDING_MODE_CASES,
];

/** Border mode: the border-mode cases of #1289's capture, and the parts above with and without a border region. */
export const BORDER_PLAIN: Array<[string, () => ReactElement]> = [
  ...SURFACE_CASES,
  ['card around a Card (direct)', () => <Card><Card.Content><Card><Card.Content>inner</Card.Content></Card></Card.Content></Card>],
  ['sidebar around a Card (direct)', () => SHELL(<Card><Card.Content>inner</Card.Content></Card>)],
  ['Block surface', () => <Block background="surface">x</Block>],
  ['Block container padding', () => <Block background="container" padding="md">x</Block>],
];

function snapshotWithPortals(container: HTMLElement, vars: VarMap): ElementRecord[] {
  const portals = Array.from(document.body.children).filter((c) => c !== container && !container.contains(c));
  const fragment = document.createElement('div');
  for (const p of portals) fragment.appendChild(p.cloneNode(true));
  return [...recordsOf(container, vars), ...(fragment.querySelector('*') ? recordsOf(fragment, vars) : [])];
}

export type Capture = Record<string, ElementRecord[]>;

/** Surface mode: every case rendered in a surface region. */
export function captureSurface(vars: VarMap = rootVariables()): Capture {
  const out: Capture = {};
  for (const [name, ui] of SURFACE_CASES) {
    const { container } = render(region(ui(), 'surface'));
    out[name] = recordsOf(container, vars);
    cleanup();
  }
  return out;
}

/** Border mode: no provider (what a consumer has today), a border region, and the containers, controls and overlays. */
export async function captureBorder(vars: VarMap = rootVariables()): Promise<Capture> {
  const out: Capture = {};
  for (const [name, ui] of BORDER_PLAIN) {
    const bare = render(ui());
    out[`plain:${name}`] = recordsOf(bare.container, vars);
    cleanup();
    const bordered = render(region(ui(), 'border'));
    out[`region:${name}`] = recordsOf(bordered.container, vars);
    cleanup();
  }
  for (const c of CONTAINERS) {
    const { container } = render(c.ui());
    out[`container:${c.name}`] = recordsOf(container, vars);
    cleanup();
  }
  for (const c of CONTROLS) {
    const { container } = render(c.ui());
    out[`control:${c.name}`] = recordsOf(container, vars);
    cleanup();
  }
  for (const o of OVERLAYS) {
    const container = await o.open(identity);
    out[`overlay:${o.name}`] = snapshotWithPortals(container, vars);
    cleanup();
  }
  return out;
}
