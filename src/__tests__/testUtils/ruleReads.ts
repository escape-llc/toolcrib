// #1308 step 2c: an inline value that a sheet rule may change is written `var(--ai-corner-*, X)` or
// `var(--ai-paint-*, X)`, because a rule cannot beat an inline declaration. The value the component means is X.
// These helpers read through exactly those two variable families, and only when a fallback is present; anything
// else is returned as written, so it still shows as a difference.

/** `value` with every corner or paint variable that has a fallback replaced by that fallback. */
export function readThroughVariables(value: string): string {
  const at = value.search(/var\(\s*--ai-(paint|corner)-/);
  if (at < 0) return value;
  let depth = 0;
  let comma = -1;
  for (let i = at; i < value.length; i++) {
    if (value[i] === '(') depth++;
    else if (value[i] === ',' && depth === 1 && comma < 0) comma = i;
    else if (value[i] === ')' && --depth === 0) {
      // Without a fallback there is nothing to read through: keep it, so it shows as a difference.
      if (comma < 0) return value.slice(0, i + 1) + readThroughVariables(value.slice(i + 1));
      return value.slice(0, at) + readThroughVariables(value.slice(comma + 1, i).trim() + value.slice(i + 1));
    }
  }
  return value;
}

/** Splits a value on whitespace outside parentheses, at any nesting depth of `var()` or `calc()`. */
export function splitTopLevel(value: string): string[] {
  const parts: string[] = [''];
  let depth = 0;
  for (const c of value) {
    if (c === '(') depth++;
    else if (c === ')') depth--;
    if (depth === 0 && /\s/.test(c)) parts.push('');
    else parts[parts.length - 1] += c;
  }
  return parts.filter(Boolean);
}

/** One declared value: read through, with a number as px and every zero written `0px`. Unset stays ''. */
export function readValue(value: unknown): string {
  if (value === undefined || value === null) return '';
  const own = typeof value === 'number' ? `${value}px` : readThroughVariables(String(value));
  return /^0([a-z]+)?$/.test(own) ? '0px' : own;
}

const LONGHANDS = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'];

/**
 * The radius of all four corners, from the longhands or, where a longhand is unreadable, the shorthand. Four equal
 * corners read as that one value; unequal ones as all four, which no single expected value matches.
 */
function radiusOf(style: Record<string, unknown>): string {
  const corners = LONGHANDS.map((p) => readValue(style[p] || style.borderRadius));
  return corners.every((c) => c === corners[0]) ? corners[0] : corners.join(' ');
}

/** `el.style` (or a `style` prop) with every property read through `readValue`. */
export function readStyle(el: { style?: object }): CSSStyleDeclaration {
  const style = (el.style ?? {}) as Record<string, unknown>;
  return new Proxy({} as CSSStyleDeclaration, {
    get: (_target, property) =>
      property === 'borderRadius' ? radiusOf(style) : readValue(style[property as string]),
  });
}
