/**
 * #1246 contract point 2 and 4: the set the four emit functions return (at the default theme,
 * plus `--ai-radius-full`) is the only source for every statically named read.
 *
 * Oracle: the issue's revised contract and arbiter rulings 4/13: the token set is exactly what
 * getRadiusVariables, getPaddingVariables, getMarginVariables, getShadowVariables return, plus
 * `--ai-radius-full`. The set is derived from those functions, not a hand list. Default
 * parameters are the theme's default modes (`md`), the documented default of each function.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { getRadiusVariables } from '../theme/radius';
import { getPaddingVariables } from '../theme/padding';
import { getMarginVariables } from '../theme/margin';
import { getShadowVariables } from '../theme/shadow';
import { stripComments } from './testUtils/cssCalc';

const SRC = path.resolve(__dirname, '..');

const EMITTED = new Set<string>([
  ...Object.keys(getRadiusVariables('md')),
  ...Object.keys(getPaddingVariables()),
  ...Object.keys(getMarginVariables()),
  ...Object.keys(getShadowVariables()),
  '--ai-radius-full',
]);

/** A statically named read: the name is complete (a `${` hole ends the match before any name char). */
const READ = /var\(\s*(--ai-(?:radius|padding|margin|shadow)-[a-z0-9]+(?:-[a-z0-9]+)*)(?![A-Za-z0-9${-])/g;

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== '__tests__' && e.name !== 'node_modules') walk(p, out);
    } else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && !/\.d\.ts$/.test(e.name)) out.push(p);
  }
  return out;
}

describe('the emitted token set', () => {
  it('is derived from the four functions: it has the known family members and --ai-radius-full', () => {
    for (const k of ['--ai-radius-sm', '--ai-radius-md', '--ai-radius-lg', '--ai-radius-xl', '--ai-radius-full',
      '--ai-padding-md', '--ai-margin-gap', '--ai-shadow-md']) expect(EMITTED.has(k), k).toBe(true);
  });
});

describe('every statically named read in non-test src/** has a source', () => {
  it('every read name is in the emitted set', () => {
    const missing: string[] = [];
    let reads = 0;
    for (const f of walk(SRC)) {
      for (const m of stripComments(fs.readFileSync(f, 'utf8')).matchAll(READ)) {
        reads++;
        if (!EMITTED.has(m[1])) missing.push(`${path.relative(SRC, f).replace(/\\/g, '/')}: ${m[1]}`);
      }
    }
    expect(reads).toBeGreaterThan(150); // the scan is not vacuous (radius 114, padding 48, shadow 17, margin 2 per the audit)
    expect(missing).toEqual([]);
  });
});
