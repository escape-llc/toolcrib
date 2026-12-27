/**
 * LAWS.md T111 (inline reads: an inline style reads what the rules set).
 * #1308 step 2c, law L-read (contract v2, comment 7700418395; amendment A1, comment 7700587908).
 *
 * For every element the toolkit renders, in every variant and state (`testUtils/everyComponent.tsx`), portalled
 * content included:
 *  - if a UIGroup or pane radius rule can match it, every inline corner radius declaration reads that corner's
 *    variable first, with a single corner radius as the fallback (A1, misreading V4);
 *  - if a hover rule that sets a paint variable can match it, its inline `background`/`color` is present (A1,
 *    audit V4) and reads that variable first;
 *  - if it has a ring class, its inline style declares no `outline`, `outline-color`, `outline-style`,
 *    `outline-width`, `transition*` or `all` (Base UI's `transition: none` while `starting` is exempt, A1 V6).
 * A rule or ring class that matches no element fails (A1, misreading V5). Shorthands are expanded as CSS defines
 * them (CSS Backgrounds 3 for `border-radius`).
 *
 * "Can match": each case is rendered alone, as a member of a horizontal and of a vertical UIGroup, and in both
 * panes of a horizontal and of a vertical Splitter; the selectors of the rendered sheets are then asked of every
 * element in the document, state pseudo-classes removed.
 */
import type { ReactElement, ReactNode } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { ToolcribProvider } from '../components/ToolcribProvider/ToolcribProvider';
import { UIGroup } from '../components/UIGroup/UIGroup';
import { Splitter } from '../components/Splitter/Splitter';
import { Popup } from '../components/Overlay/Popup';
import { DropdownMenu } from '../components/DropdownMenu/DropdownMenu';
import { CASES, CASE_COMPONENTS, openCase, type Case } from './testUtils/everyComponent';
import {
  CORNERS,
  RING_CLASSES,
  expandRadius,
  inlineDeclarations,
  isPaintRule,
  isRadiusRule,
  isRinged,
  matchesInAnyState,
  parseVar,
  rulesOf,
  splitOutside,
  toolkitSheetTexts,
} from './testUtils/toolkitSheets';
import { parseStyleRules, type CssRule } from './testUtils/documentStyles';
import { specificity } from './testUtils/motionScan';
import { settleOverlay } from './testUtils/overlay';
import { fireEvent, screen } from '@testing-library/react';

afterEach(() => cleanup());

type Placement = [string, (ui: ReactElement) => ReactNode];
const PLACEMENTS: Placement[] = [
  ['alone', (ui) => ui],
  ['in a horizontal UIGroup', (ui) => <UIGroup>{ui}</UIGroup>],
  ['in a vertical UIGroup', (ui) => <UIGroup orientation="vertical">{ui}</UIGroup>],
  ['in both panes of a horizontal Splitter', (ui) => <Splitter orientation="horizontal"><Splitter.Panel>{ui}</Splitter.Panel><Splitter.Panel>{ui}</Splitter.Panel></Splitter>],
  ['as plain children of a vertical Splitter', (ui) => <Splitter orientation="vertical">{ui}{ui}</Splitter>],
];

const sheetCache = new Map<string, CssRule[]>();
function currentRules(): CssRule[] {
  return toolkitSheetTexts().flatMap((t) => {
    let parsed = sheetCache.get(t);
    if (!parsed) sheetCache.set(t, (parsed = parseStyleRules(t)));
    return parsed;
  });
}

/** Which rules and classes have matched an element, over the whole run. */
const seenRadius = new Map<string, boolean>();
const seenPaint = new Map<string, boolean>();
const seenRing = new Set<string>();
const paintedAnchors = new Set<string>();

const CORNER_NAMES = /^border-(top|bottom|start|end)-(left|right|start|end)-radius$/;

const describeEl = (el: Element) =>
  `<${el.tagName.toLowerCase()}${el.getAttribute('class') ? ` class="${el.getAttribute('class')}"` : ''}${el.getAttribute('role') ? ` role="${el.getAttribute('role')}"` : ''}>`;

function radiusFaults(el: Element): string[] {
  const faults: string[] = [];
  for (const [name, value] of inlineDeclarations(el)) {
    let corners: Array<[string, string, string]>;
    if (name === 'border-radius') corners = expandRadius(value).map((v, i) => [CORNERS[i][0], CORNERS[i][1], v]);
    else if (CORNER_NAMES.test(name)) {
      const corner = CORNERS.find(([p]) => p === name);
      if (!corner) {
        faults.push(`${name}: logical corner declaration`);
        continue;
      }
      corners = [[name, corner[1], value]];
    } else continue;
    for (const [property, short, v] of corners) {
      const read = parseVar(v);
      if (read?.name !== `--ai-corner-${short}` || read.fallback === undefined) faults.push(`${name}: ${value} (${property} does not read --ai-corner-${short})`);
      else if (splitOutside(read.fallback, ' ').length !== 1 || splitOutside(read.fallback, '/').length !== 1)
        faults.push(`${property}: fallback "${read.fallback}" is not a single corner radius`);
    }
  }
  return [...new Set(faults)];
}

function paintFaults(el: Element, variable: '--ai-paint-bg' | '--ai-paint-color'): string[] {
  const names = variable === '--ai-paint-bg' ? ['background', 'background-color'] : ['color'];
  const declared = inlineDeclarations(el).filter(([n]) => names.includes(n));
  if (declared.length === 0) return [`no inline ${names[0]} to read ${variable}`];
  return declared
    .filter(([, v]) => {
      const read = parseVar(v);
      return read?.name !== variable || !read.fallback;
    })
    .map(([n, v]) => `${n}: ${v} does not read ${variable} first`);
}

function ringFaults(el: Element): string[] {
  return inlineDeclarations(el)
    .filter(([n, v]) => {
      if (/^(-webkit-)?transition/.test(n)) return !(el.hasAttribute('data-starting-style') && /^none\b/.test(v));
      return ['outline', 'outline-color', 'outline-style', 'outline-width', 'all'].includes(n);
    })
    .map(([n, v]) => `inline ${n}: ${v}`);
}

interface Faults {
  radius: Set<string>;
  paint: Set<string>;
  ring: Set<string>;
}

function scan(where: string, faults: Faults): void {
  const rules = currentRules();
  const radiusRules = rules.filter(isRadiusRule);
  const paintRules = rules.filter(isPaintRule);
  for (const r of radiusRules) if (!seenRadius.has(r.selector)) seenRadius.set(r.selector, false);
  for (const r of paintRules) if (!seenPaint.has(r.selector)) seenPaint.set(r.selector, false);

  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    if (el.tagName === 'STYLE') continue;
    const report = (kind: keyof Faults, list: string[]) => {
      for (const f of list) faults[kind].add(`${where}: ${describeEl(el)} ${f}`);
    };

    const radius = radiusRules.filter((r) => matchesInAnyState(el, r.selector));
    for (const r of radius) seenRadius.set(r.selector, true);
    if (radius.length > 0) report('radius', radiusFaults(el));

    const paint = paintRules.filter((r) => matchesInAnyState(el, r.selector));
    for (const r of paint) seenPaint.set(r.selector, true);
    const set = new Set(paint.flatMap((r) => r.declarations.map(([n]) => n)).filter((n) => n.startsWith('--ai-paint-')));
    // The contract names the painted elements: .ai-btn and .ai-tab-trigger (background), the Accordion trigger (both).
    const anchor = ['ai-btn', 'ai-tab-trigger', 'ai-accordion-trigger'].find((c) => el.classList.contains(c));
    if (anchor) {
      const disabled = el.matches(':disabled, [aria-disabled="true"]');
      const needed = anchor === 'ai-accordion-trigger' ? ['--ai-paint-bg', '--ai-paint-color'] : ['--ai-paint-bg'];
      for (const v of needed) {
        if (!disabled && !set.has(v)) report('paint', [`no hover rule sets ${v} on it`]);
        else if (!disabled) paintedAnchors.add(`${anchor} ${v}`);
        set.add(v);
      }
    }
    for (const v of set) report('paint', paintFaults(el, v as '--ai-paint-bg' | '--ai-paint-color'));

    if (isRinged(el)) {
      for (const c of RING_CLASSES) if (el.classList.contains(c)) seenRing.add(c);
      report('ring', ringFaults(el));
    }
  }
}

const sample = (set: Set<string>) => [...set].slice(0, 25);

describe('L-read: inline styles read what the rules set, over every component', () => {
  it.each(CASE_COMPONENTS)(
    'L-read: %s (corners, hover paint, ring), every variant, state and placement',
    async (component) => {
      const faults: Faults = { radius: new Set(), paint: new Set(), ring: new Set() };
      for (const c of CASES.filter((x) => x.component === component)) {
        for (const [placement, wrap] of PLACEMENTS) {
          render(<ToolcribProvider>{wrap(c.ui()) as ReactElement}</ToolcribProvider>);
          await openCase(c as Case);
          scan(`${c.variant}, ${placement}`, faults);
          cleanup();
        }
      }
      expect.soft(sample(faults.radius), `${faults.radius.size} corner radius faults`).toEqual([]);
      expect.soft(sample(faults.paint), `${faults.paint.size} hover paint faults`).toEqual([]);
      expect.soft(sample(faults.ring), `${faults.ring.size} ring faults`).toEqual([]);
    },
    180_000
  );

  it('L-read: no radius rule, paint rule or ring class is matched by nothing', () => {
    expect(seenRadius.size, 'UIGroup and pane radius rules found').toBeGreaterThanOrEqual(8);
    expect([...seenRadius].filter(([, hit]) => !hit).map(([s]) => s)).toEqual([]);
    expect(seenPaint.size, 'hover rules that set a paint variable').toBeGreaterThanOrEqual(3);
    expect([...seenPaint].filter(([, hit]) => !hit).map(([s]) => s)).toEqual([]);
    expect([...seenRing].sort()).toEqual([...RING_CLASSES].sort());
    expect([...paintedAnchors].sort()).toEqual([
      'ai-accordion-trigger --ai-paint-bg',
      'ai-accordion-trigger --ai-paint-color',
      'ai-btn --ai-paint-bg',
      'ai-tab-trigger --ai-paint-bg',
    ]);
  });
});

// ---- A1, audit V3 and misreading V4: corners the toolkit writes onto the app's own elements ----------------------

const corner = (el: HTMLElement, property: string) => {
  const found = inlineDeclarations(el).filter(([n]) => n === property);
  return found.length ? parseVar(found[found.length - 1][1]) : null;
};
const zero = /^0(px)?$/;

describe('L-read: a one to four value radius on a trigger is split per corner (CSS Backgrounds 3)', () => {
  const VALUES = ['2px', '2px 4px', '2px 4px 6px', '2px 4px 6px 8px'];

  it.each(VALUES)('L-read: closed Popup trigger with border-radius "%s" in a UIGroup', async (radius) => {
    render(
      <ToolcribProvider>
        <UIGroup>
          <Popup trigger={<button style={{ borderRadius: radius }}>Open</button>}>x</Popup>
        </UIGroup>
      </ToolcribProvider>
    );
    const button = screen.getByText('Open');
    const want = expandRadius(radius);
    const got = CORNERS.map(([p]) => corner(button, p));
    expect(got.map((g) => g?.name)).toEqual(CORNERS.map(([, s]) => `--ai-corner-${s}`));
    expect(got.map((g) => g?.fallback)).toEqual(want);
  });

  it('L-read: the open connecting corner is 0, read through its variable', async () => {
    render(
      <ToolcribProvider>
        <UIGroup>
          <Popup trigger={<button style={{ borderRadius: '2px 4px 6px 8px' }}>Open</button>} placement="bottom-start">x</Popup>
        </UIGroup>
      </ToolcribProvider>
    );
    fireEvent.click(screen.getByText('Open'));
    await settleOverlay();
    const got = CORNERS.map(([p]) => corner(screen.getByText('Open'), p));
    expect(got.map((g) => g?.name)).toEqual(CORNERS.map(([, s]) => `--ai-corner-${s}`));
    expect(got.slice(0, 3).map((g) => g?.fallback)).toEqual(['2px', '4px', '6px']);
    expect(got[3]?.fallback).toMatch(zero);
  });

  it.each([
    ['first', 0, ['border-top-right-radius', 'border-bottom-right-radius']],
    ['second', 1, ['border-top-left-radius', 'border-bottom-left-radius']],
  ] as const)('L-read: Splitter.Panel squares a plain child in the %s pane through the variables', (_n, index, squared) => {
    render(
      <ToolcribProvider>
        <Splitter orientation="horizontal">
          <Splitter.Panel><div style={{ borderRadius: '3px 5px 7px 9px' }}>pane 0</div></Splitter.Panel>
          <Splitter.Panel><div style={{ borderRadius: '3px 5px 7px 9px' }}>pane 1</div></Splitter.Panel>
        </Splitter>
      </ToolcribProvider>
    );
    const child = screen.getByText(`pane ${index}`);
    for (const property of squared) {
      const short = CORNERS.find(([p]) => p === property)![1];
      const read = corner(child, property);
      expect(read?.name, property).toBe(`--ai-corner-${short}`);
      expect(read?.fallback, property).toMatch(zero);
    }
  });
});

// ---- A1, audit V2: the trigger and anchor transition comes from a sheet -----------------------------------------

describe('L-read: a cloned trigger or anchor gets its transition from a (0,1,0) sheet rule, not inline', () => {
  it.each([
    ['Popup trigger', <Popup key="p" trigger={<button>Target</button>}>x</Popup>],
    ['Popup anchor', <Popup key="a" anchor={<div>Target</div>}>x</Popup>],
    ['DropdownMenu trigger', <DropdownMenu key="d" trigger={<button>Target</button>} items={[{ value: 'a', label: 'A' }]} />],
  ])('L-read: %s', (_n, ui) => {
    render(<ToolcribProvider>{ui}</ToolcribProvider>);
    const target = screen.getByText('Target');
    expect(inlineDeclarations(target).filter(([n]) => n.startsWith('transition'))).toEqual([]);
    const suppliers = rulesOf(toolkitSheetTexts()).filter(
      (r) =>
        matchesInAnyState(target, r.selector) &&
        r.declarations.some(([n, v]) => (n === 'transition' || n === 'transition-property') && v.includes('border-radius'))
    );
    expect(suppliers.map((r) => specificity(r.selector).join(','))).toContain('0,1,0');
  });
});
