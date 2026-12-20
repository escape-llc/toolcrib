// Helpers for the #1308 step 10 laws (`slicesBatch10.law.test.tsx`): the source scan for components that take slice
// `overrides`, the override patch of a slice, and reading inline custom properties out of the document.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { cwd } from 'node:process';
import fc from 'fast-check';
import type { GroupDefs, GroupedSlice } from '../../theme/groupedSlice';
import { setTo } from '../../theme/patchAlgebra';
import { GROUP_ARBS } from './groupedSliceArbs';

export type AnySlice = GroupedSlice<GroupDefs>;

/** A component file that declares a slice `overrides` prop or resolves one, with its number of resolving calls. */
export interface OverrideSite {
  file: string;
  calls: number;
}

const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

/** Every file under `src/components` that takes slice overrides, by the source. Throws when it finds none. */
export function overrideSites(root = join(cwd(), 'src', 'components')): OverrideSite[] {
  const out: OverrideSite[] = [];
  const walk = (dir: string, rel: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, e.name);
      const name = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path, name);
      else if (/\.tsx?$/.test(e.name) && !/Slice\.tsx?$/.test(e.name)) {
        const src = stripComments(readFileSync(path, 'utf8'));
        const calls = (src.match(/\b(useInstanceScopedOverrides|useSliceOverrides)\s*\(/g) ?? []).length;
        const declares = /\boverrides\?:\s*[^;\n]*(SlicePatch|CardOverrides)/.test(src);
        if (calls > 0 || declares) out.push({ file: name, calls });
      }
    }
  };
  walk(root, '');
  if (out.length === 0) throw new Error(`no component with slice overrides found under ${root}`);
  return out;
}

const CTX = { separation: 'border' } as never;

export const themeValues = (slice: AnySlice): Record<string, string> => slice.theme.getCSSVariables(slice.defaultState, CTX);

/**
 * One override of a slice: for each group (except `omit`), a valid value whose emission differs from the default
 * theme's. `expected` holds the variables it changes, with their new values. Throws when nothing can change.
 */
export function overrideOf(slice: AnySlice, omit: readonly string[] = []): { patch: Record<string, unknown>; expected: Record<string, string> } {
  const arbs = GROUP_ARBS[slice.id];
  if (!arbs) throw new Error(`no arbitraries for slice ${slice.id}`);
  const base = themeValues(slice);
  const patch: Record<string, unknown> = {};
  const expected: Record<string, string> = {};
  for (const [group, def] of Object.entries(slice.groups)) {
    if (omit.includes(group) || !arbs[group]) continue;
    for (const value of fc.sample(arbs[group], { numRuns: 60, seed: 1308 })) {
      const next = slice.theme.getCSSVariables(slice.apply(slice.defaultState, { [group]: setTo(value as never) } as never), CTX);
      const changed = [...def.vars].filter((v) => next[v] != null && next[v] !== base[v]);
      if (changed.length === 0) continue;
      patch[group] = setTo(value as never);
      for (const v of changed) expected[v] = next[v]!;
      break;
    }
  }
  if (Object.keys(expected).length === 0) throw new Error(`no override of slice ${slice.id} changes a variable`);
  return { patch, expected };
}

/** The child indices from `<body>` down to `el`: the same place in another render of the same tree. */
export function pathOf(el: Element): number[] {
  const path: number[] = [];
  for (let node = el; node !== node.ownerDocument.body; node = node.parentElement!) {
    path.unshift(Array.prototype.indexOf.call(node.parentElement!.children, node));
  }
  return path;
}

export const at = (path: readonly number[]): Element | undefined =>
  path.reduce<Element | undefined>((node, i) => node?.children[i], document.body);

/** The custom properties declared inline anywhere in the document. */
export function inlineNames(): string[] {
  const names = new Set<string>();
  for (const el of document.body.querySelectorAll<HTMLElement>('*')) {
    const style = el.style;
    if (style) for (let i = 0; i < style.length; i++) if (style[i].startsWith('--')) names.add(style[i]);
  }
  return [...names];
}

export const declaresAny = (el: Element, names: readonly string[]): boolean =>
  names.some((n) => !!(el as HTMLElement).style?.getPropertyValue(n));
