/**
 * Source scanners for the motion laws (step 2 of #1308): string literals of a TS/TSX file, the timing terms
 * in CSS-like ones, `all` transition properties, and `!important` transition rules with their specificity.
 * Written from CSS Syntax 3 and Selectors 4 section 17 (specificity), independent of the library.
 */
import fs from 'node:fs';
import path from 'node:path';
import { stripComments } from './cssCalc';

export const SRC = path.resolve(__dirname, '..', '..');

/** Non-test .ts/.tsx files under `src/<dirs>`, as absolute paths. Throws when it finds none. */
export function toolkitFiles(dirs: readonly string[] = ['components', 'theme']): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== '__tests__' && e.name !== 'node_modules') walk(p);
      } else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && !/\.d\.ts$/.test(e.name)) out.push(p);
    }
  };
  for (const d of dirs) walk(path.join(SRC, d));
  if (out.length < 100) throw new Error(`toolkitFiles found only ${out.length} files`);
  return out;
}

export const rel = (f: string) => path.relative(SRC, f).replace(/\\/g, '/');
export const readCode = (f: string) => stripComments(fs.readFileSync(f, 'utf8'));

export interface Literal {
  text: string;
  /** The 60 characters of code before the opening quote (a property key shows up here). */
  before: string;
}

/** The string and template literals of `code` (comments already stripped); a `${...}` hole becomes `@@`. */
export function stringLiterals(code: string): Literal[] {
  const out: Literal[] = [];
  let i = 0;
  while (i < code.length) {
    const c = code[i];
    if (c === "'" || c === '"') {
      let j = i + 1;
      let ok = false;
      while (j < code.length && code[j] !== '\n') {
        if (code[j] === '\\') { j += 2; continue; }
        if (code[j] === c) { ok = true; break; }
        j++;
      }
      if (ok) {
        out.push({ text: code.slice(i + 1, j), before: code.slice(Math.max(0, i - 60), i) });
        i = j + 1;
      } else i++;
      continue;
    }
    if (c === '`') {
      let j = i + 1;
      let depth = 0;
      let text = '';
      while (j < code.length) {
        const d = code[j];
        if (depth === 0) {
          if (d === '\\') { text += code.slice(j, j + 2); j += 2; continue; }
          if (d === '`') break;
          if (d === '$' && code[j + 1] === '{') { depth = 1; j += 2; text += '@@'; continue; }
          text += d;
          j++;
        } else {
          if (d === '{') depth++;
          else if (d === '}') depth--;
          j++;
        }
      }
      out.push({ text, before: code.slice(Math.max(0, i - 60), i) });
      i = j + 1;
      continue;
    }
    i++;
  }
  return out;
}

const EASING_WORD = '(?:linear|ease|ease-in|ease-out|ease-in-out|step-start|step-end|infinite|forwards)';
/** A literal is CSS (not a label or a message) when it sits under a transition/animation key or reads like CSS. */
export function isCssLike(l: Literal): boolean {
  return (
    /(?:transition|animation)[A-Za-z-]*\s*:\s*$/.test(l.before) ||
    /var\(|cubic-bezier\(|steps\(|[;{}]/.test(l.text) ||
    new RegExp(`(?<![\\w-])${EASING_WORD}(?![\\w-])`).test(l.text)
  );
}

/** Every non-zero literal duration in a piece of CSS text (`0.2s`, `250ms`; `0s` and `0ms` are the allowed zero). */
export function literalDurations(text: string): string[] {
  const hits: string[] = [];
  for (const m of text.matchAll(/(?<![\w.#-])(\d*\.?\d+)(ms|s)(?![\w-])/g)) if (Number(m[1]) !== 0) hits.push(m[0]);
  return hits;
}

/** Every literal easing other than `linear`. */
export function literalEasings(text: string): string[] {
  const hits: string[] = [];
  for (const m of text.matchAll(/(?<![\w-])(ease-in-out|ease-in|ease-out|ease|step-start|step-end)(?![\w-])/g)) hits.push(m[0]);
  for (const m of text.matchAll(/(?<![\w-])(cubic-bezier|steps)\(/g)) hits.push(`${m[1]}(`);
  return hits;
}

/** The timing violations of one file's code: literal durations and easings inside CSS-like literals. */
export function timingViolations(code: string): string[] {
  const out: string[] = [];
  for (const l of stringLiterals(code)) {
    if (!isCssLike(l)) continue;
    for (const d of literalDurations(l.text)) out.push(`duration ${d} in ${JSON.stringify(l.text.slice(0, 90))}`);
    for (const e of literalEasings(l.text)) out.push(`easing ${e} in ${JSON.stringify(l.text.slice(0, 90))}`);
  }
  return out;
}

/** `all` as a transition property: the value of a `transition`, `transition-property` or `transitionProperty` declaration containing the token. */
export function transitionAllHits(code: string): string[] {
  const hits: string[] = [];
  for (const m of code.matchAll(/(?<![\w-])(?:transition|transition-property|transitionProperty)\s*:\s*([^;}\n]*)/g)) {
    if (m[1].split(/[\s,()'"`]+/).includes('all')) hits.push(m[0].trim());
  }
  return hits;
}

// ---- specificity (Selectors 4, section 17) -------------------------------------------------------------------

export type Spec = [number, number, number];
export const cmpSpec = (x: Spec, y: Spec): number => x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
const addSpec = (x: Spec, y: Spec): Spec => [x[0] + y[0], x[1] + y[1], x[2] + y[2]];
const identEnd = (s: string, i: number): number => {
  let j = i;
  while (j < s.length && /[\w-]/.test(s[j])) j++;
  return j;
};
function closeParen(s: string, open: number): number {
  let depth = 0;
  for (let k = open; k < s.length; k++) {
    if (s[k] === '(') depth++;
    else if (s[k] === ')' && --depth === 0) return k;
  }
  throw new Error(`unbalanced parenthesis in selector ${JSON.stringify(s)}`);
}
export function splitTop(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (const c of s) {
    if (c === '(' || c === '[') depth++;
    if (c === ')' || c === ']') depth--;
    if (c === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += c;
  }
  parts.push(cur);
  return parts.map((p) => p.trim()).filter(Boolean);
}

export function specificity(selector: string): Spec {
  const s = selector.trim();
  let spec: Spec = [0, 0, 0];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '#') { spec[0]++; i = identEnd(s, i + 1); continue; }
    if (c === '.') { spec[1]++; i = identEnd(s, i + 1); continue; }
    if (c === '[') { spec[1]++; i = s.indexOf(']', i) + 1; continue; }
    if (c === ':') {
      if (s[i + 1] === ':') {
        spec[2]++;
        i = identEnd(s, i + 2);
        if (s[i] === '(') i = closeParen(s, i) + 1;
        continue;
      }
      let j = identEnd(s, i + 1);
      const name = s.slice(i + 1, j).toLowerCase();
      let arg: string | null = null;
      if (s[j] === '(') {
        const k = closeParen(s, j);
        arg = s.slice(j + 1, k);
        j = k + 1;
      }
      if (name === 'where') { /* zero */ }
      else if (['is', 'not', 'has', 'matches'].includes(name) && arg !== null) {
        const best = splitTop(arg).map(specificity).sort(cmpSpec).pop() ?? [0, 0, 0];
        spec = addSpec(spec, best);
      } else if (['before', 'after', 'first-line', 'first-letter'].includes(name)) spec[2]++;
      else spec[1]++;
      i = j;
      continue;
    }
    if (c === '*' || /[\s>+~,]/.test(c)) { i++; continue; }
    if (/[A-Za-z_]/.test(c)) { spec[2]++; i = identEnd(s, i); continue; }
    i++;
  }
  return spec;
}

export interface FoundRule {
  selector: string;
  body: string;
}

/** `${...}` holes become `_h` (a class-name stand-in), then every `selector { declarations }` block. */
export function cssRules(code: string): FoundRule[] {
  let flat = '';
  let depth = 0;
  for (let i = 0; i < code.length; i++) {
    if (depth === 0 && code[i] === '$' && code[i + 1] === '{') { depth = 1; i++; flat += '_h'; continue; }
    if (depth > 0) {
      if (code[i] === '{') depth++;
      else if (code[i] === '}') depth--;
      continue;
    }
    flat += code[i];
  }
  const rules: FoundRule[] = [];
  for (const m of flat.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    const selector = m[1].split(/[`'"]/).pop()!.trim();
    if (selector && !selector.startsWith('@')) rules.push({ selector, body: m[2] });
  }
  return rules;
}

const IMPORTANT_TRANSITION = /(?<![\w-])transition(?:-property|-duration|-timing-function|-delay)?\s*:[^;]*!important/;
export const importantTransitionRules = (code: string): FoundRule[] => cssRules(code).filter((r) => IMPORTANT_TRANSITION.test(r.body));
