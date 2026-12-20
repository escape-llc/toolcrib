/// <reference types="vite/client" />
/**
 * Helpers of #1308 step 8, batch 8e (`@property` from declared kinds). See `slicesBatch8e.law.test.tsx`.
 *
 * The frozen tables are what the two sheets register at c82da62, written out by hand. The new API is reached through
 * `import.meta.glob` and namespace reads, so that it is missing fails a law and not the whole file. Every helper
 * throws on an empty or missing read.
 */
import * as scaleModule from '../../theme/scale';
import * as ruleReadsModule from '../../theme/ruleReads';
import type { VarKind } from '../../theme/cssKinds';
import { propertyRegistrations, type PropertyRegistration } from './toolkitSheets';

export interface Declaration {
  kind: VarKind;
  inherits: boolean;
  initial?: string;
}
export type Declarations = Record<string, Declaration>;

export const VAR_KINDS: readonly VarKind[] = ['length', 'color', 'border', 'shadow', 'alpha', 'ratio', 'time', 'easing', 'other'];

/** The `syntax` of a registration that has an initial value, for the kinds the two sheets use. */
export const SYNTAX_OF = { length: '<length>', ratio: '<number>', alpha: '<number>' } as const;

/**
 * The registrations whose initial value Chromium 159, Firefox 159 and WebKit 27.2 reject (a `rem` length is not
 * computationally independent there). Their `initial-value` is deliberately not frozen here: a rejected registration
 * is not recorded as correct.
 */
export const REJECTED_INITIAL = ['--ai-unit-space', '--ai-unit-control', '--ai-unit-thickness', '--ai-unit-blur', '--ai-unit-radius'];

const reg = (syntax: string, inherits: boolean, initialValue: string | undefined): PropertyRegistration => ({
  syntax,
  inherits: String(inherits),
  initialValue,
});
const num = (value: string) => reg('<number>', true, value);
const len = (value: string | undefined) => reg('<length>', true, value);
const free = reg('*', false, undefined);

export const SCALE_BASELINE: Readonly<Record<string, PropertyRegistration>> = {
  '--ai-scale': num('1'),
  '--ai-scale-xs': num('0.5'),
  '--ai-scale-sm': num('0.75'),
  '--ai-scale-md': num('1'),
  '--ai-scale-lg': num('1.5'),
  '--ai-scale-xl': num('2'),
  '--ai-unit-space': len(undefined),
  '--ai-unit-control': len(undefined),
  '--ai-unit-thickness': len(undefined),
  '--ai-unit-blur': len(undefined),
  '--ai-unit-alpha': num('0.5'),
  '--ai-unit-radius': len(undefined),
  '--ai-space-x-ratio': num('2'),
  '--ai-font-size-xs': len('12px'),
  '--ai-font-size-sm': len('13px'),
  '--ai-font-size-md': len('14px'),
  '--ai-font-size-lg': len('16px'),
  '--ai-font-size-xl': len('18px'),
  '--ai-unit-extent': len('85vw'),
  '--ai-unit-extent-block': len('50vh'),
};

export const RULE_BASELINE: Readonly<Record<string, PropertyRegistration>> = {
  '--ai-corner-tl': free,
  '--ai-corner-tr': free,
  '--ai-corner-br': free,
  '--ai-corner-bl': free,
  '--ai-paint-bg': free,
  '--ai-paint-color': free,
  '--ai-surface-pad-inline': free,
  '--ai-surface-pad-end': free,
  '--ai-surface-gain': free,
  '--ai-surface-inset': reg('<length>', true, '0px'),
};

/** The registrations of one sheet; throws on an empty parse or a name registered twice. */
export function parsed(css: string): Record<string, PropertyRegistration> {
  const map = propertyRegistrations([css]);
  if (map.size === 0) throw new Error('no @property rule parsed');
  const count = css.replace(/\/\*[\s\S]*?\*\//g, '').match(/@property\s/g)?.length;
  if (count !== map.size) throw new Error(`${count} @property rules but ${map.size} names`);
  return Object.fromEntries(map);
}

/** A sheet's registrations with the unfrozen initial values blanked, to compare with a baseline. */
export function comparable(css: string): Record<string, PropertyRegistration> {
  return Object.fromEntries(
    Object.entries(parsed(css)).map(([name, r]) => [name, REJECTED_INITIAL.includes(name) ? { ...r, initialValue: undefined } : r]),
  );
}

const RENDERERS = import.meta.glob('../../theme/propertyRules.ts', { eager: true }) as Record<string, Record<string, unknown>>;

/** `propertyRulesCSS` of `theme/propertyRules.ts`. */
export function render(declarations: Declarations): string {
  const fn = Object.values(RENDERERS)[0]?.propertyRulesCSS;
  if (typeof fn !== 'function') throw new Error('src/theme/propertyRules.ts does not export propertyRulesCSS');
  return (fn as (d: Declarations) => string)(declarations);
}

function nonEmpty(value: unknown, what: string): Declarations {
  if (!value || typeof value !== 'object' || Object.keys(value).length === 0) throw new Error(`${what} is missing or empty`);
  return value as Declarations;
}

export function scaleDecls(): Declarations {
  const fn = (scaleModule as Record<string, unknown>).scaleDeclarations;
  if (typeof fn !== 'function') throw new Error('theme/scale.ts does not export scaleDeclarations');
  return nonEmpty((fn as () => unknown)(), 'scaleDeclarations()');
}

export function ruleDecls(): Declarations {
  return nonEmpty((ruleReadsModule as Record<string, unknown>).RULE_VARIABLE_DECLARATIONS, 'RULE_VARIABLE_DECLARATIONS');
}

const SOURCES = import.meta.glob('../../theme/**/*.{ts,tsx}', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;

/** The files under src/theme whose code (comments removed) writes an `@property` rule's text. */
export function filesWritingPropertyRules(): string[] {
  if (Object.keys(SOURCES).length === 0) throw new Error('no sources read');
  return Object.entries(SOURCES)
    .filter(([, text]) => /@property\s+(--|\$\{)/.test(text.replace(/\/\*[\s\S]*?\*\/|(?<![:'"`])\/\/.*$/gm, '')))
    .map(([path]) => path.replace('../../', 'src/'))
    .sort();
}
