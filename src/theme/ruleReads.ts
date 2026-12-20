// The inline half of "a rule sets a variable, the inline style reads it" (#1308).
// A sheet rule cannot beat an inline declaration, so a value a UIGroup, a
// Splitter pane or a hover rule changes is set there as a custom property, and
// the component's inline style reads that property first, with its own value as
// the fallback.

import type { CSSProperties } from 'react';
import { propertyRulesCSS, type PropertyDeclarations } from './propertyRules';

/**
 * The registrations of those variables: not inherited, so a nested element never
 * takes its ancestor's value, and without an initial value, which would replace
 * the fallback the inline style supplies. In the first-paint sheet.
 *
 * `--ai-surface-inset` is the exception: a `<length>` that inherits. A part publishes it inline and a density of
 * `none` makes it a bare 0 (a number), which `calc(width + 2 * inset)` rejects; registered as a length, the 0 computes
 * to 0px, so everything that reads it gets a length.
 */
export const RULE_VARIABLE_DECLARATIONS: PropertyDeclarations = {
  '--ai-corner-tl': { kind: 'length', inherits: false },
  '--ai-corner-tr': { kind: 'length', inherits: false },
  '--ai-corner-br': { kind: 'length', inherits: false },
  '--ai-corner-bl': { kind: 'length', inherits: false },
  '--ai-paint-bg': { kind: 'other', inherits: false },  '--ai-paint-color': { kind: 'color', inherits: false },
  '--ai-surface-pad-inline': { kind: 'length', inherits: false },
  '--ai-surface-pad-end': { kind: 'length', inherits: false },
  '--ai-surface-gain': { kind: 'length', inherits: false },
  '--ai-surface-inset': { kind: 'length', inherits: true, initial: '0px' },
};

export const RULE_VARIABLES_CSS = /* @__PURE__ */ propertyRulesCSS(RULE_VARIABLE_DECLARATIONS);

const CORNERS = [
  ['borderTopLeftRadius', 'tl'],
  ['borderTopRightRadius', 'tr'],
  ['borderBottomRightRadius', 'br'],
  ['borderBottomLeftRadius', 'bl'],
] as const;

/** Splits a value on whitespace (or `/`) outside parentheses. */
function splitValue(value: string, separator: RegExp): string[] {
  const parts: string[] = [''];
  let depth = 0;
  for (const c of value) {
    if (c === '(') depth++;
    else if (c === ')') depth--;
    if (depth === 0 && separator.test(c)) parts.push('');
    else parts[parts.length - 1] += c;
  }
  return parts.map(p => p.trim()).filter(Boolean);
}

/** The four corner values of a `border-radius` shorthand (CSS Backgrounds 3): top-left, top-right, bottom-right, bottom-left. */
function splitRadius(value: string | number): (string | number)[] {
  if (typeof value === 'number') return [value, value, value, value];
  const [horizontal = [], vertical] = splitValue(value, /\//).map(list => {
    const [a, b = a, c = a, d = b] = splitValue(list, /\s/);
    return [a, b, c, d];
  });
  return vertical ? horizontal.map((h, i) => `${h} ${vertical[i]}`) : horizontal;
}

/** `style` with a `borderRadius` shorthand written as its four longhands, in place. */
export function splitCorners(style: CSSProperties): CSSProperties {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(style)) {
    if (key !== 'borderRadius') out[key] = value;
    else if (value !== undefined) splitRadius(value).forEach((v, i) => (out[CORNERS[i][0]] = v));
  }
  return out as CSSProperties;
}

function readCorner(corner: string, value: unknown): string {
  // Every zero is written the same way, whatever unit it came with.
  const own = typeof value === 'number' ? `${value}px` : String(value).replace(/^0[a-z]+$/, '0px');
  const read = `var(--ai-corner-${corner}, `;
  return own.startsWith(read) ? own : `${read}${own})`;
}

/**
 * `style` with every corner radius it declares reading the corner variable a
 * group or pane rule sets. A `borderRadius` shorthand becomes the four longhands,
 * so a value that is itself several values has to be written out here, not held
 * in one custom property.
 */
export function readCorners(style: CSSProperties): CSSProperties {
  const out = splitCorners(style) as Record<string, unknown>;
  for (const [property, corner] of CORNERS) {
    if (out[property] !== undefined) out[property] = readCorner(corner, out[property]);
  }
  return out as CSSProperties;
}

/** The four corner declarations of one radius. */
export function cornerRadius(radius: string | number): CSSProperties {
  return readCorners({ borderRadius: radius });
}

/**
 * A `background` that a hover rule can repaint. A transparent rest is written
 * `none`, which is how a `background: transparent` shorthand serializes.
 */
export function paintBg(resting: string): string {
  return `var(--ai-paint-bg, ${resting === 'transparent' ? 'none' : resting})`;
}

/** A `color` that a hover rule can repaint. */
export function paintColor(resting: string): string {
  return `var(--ai-paint-color, ${resting})`;
}

/**
 * The browser's own control styling undone by explicit declarations, spread
 * first into an inline style. It stands where `all: 'unset'` would, on an
 * element with a shared ring: `all` would also reset the sheet's outline and
 * transition. Corner radii are left to the element.
 */
export const CONTROL_RESET: CSSProperties = {
  appearance: 'unset',
  display: 'unset',
  boxSizing: 'unset',
  margin: 'unset',
  padding: 'unset',
  border: 'unset',
  background: 'unset',
  color: 'unset',
  cursor: 'unset',
  font: 'unset',
  letterSpacing: 'unset',
  wordSpacing: 'unset',
  lineHeight: 'unset',
  textTransform: 'unset',
  textIndent: 'unset',
  textShadow: 'unset',
  textAlign: 'unset',
  textRendering: 'unset',
  whiteSpace: 'unset',
  alignItems: 'unset',
  userSelect: 'unset',
  touchAction: 'unset',
  outlineOffset: 'unset',
  transform: 'unset',
};
