// The only writer of `@property` rules (#1308): a registration follows from its
// declaration, never from the variable's name.

import type { VarKind } from './cssKinds';

export interface PropertyDeclaration {
  kind: VarKind;
  inherits: boolean;
  initial?: string;
}

export type PropertyDeclarations = Record<string, PropertyDeclaration>;

const SYNTAX: Partial<Record<VarKind, string>> = { length: '<length>', ratio: '<number>', alpha: '<number>' };

/**
 * A typed `syntax` needs a computationally independent initial value (CSS
 * Properties and Values API 1, 3.3). Browsers reject `em`, `rem` and `var()`
 * there and drop the whole rule, so those register as `*`.
 */
const DEPENDENT_INITIAL = /[\d.]r?em\b|\bvar\(/;

/** One `@property` rule per declaration. */
export function propertyRulesCSS(declarations: PropertyDeclarations): string {
  return Object.entries(declarations)
    .map(([name, { kind, inherits, initial }]) => {
      const syntax = initial === undefined || DEPENDENT_INITIAL.test(initial) ? '*' : (SYNTAX[kind] ?? '*');
      const value = initial === undefined ? '' : ` initial-value: ${initial};`;
      return `@property ${name} { syntax: '${syntax}'; inherits: ${inherits};${value} }`;
    })
    .join('\n');
}
