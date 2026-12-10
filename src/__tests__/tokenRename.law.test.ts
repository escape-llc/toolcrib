// Issue #1255, law R1 (rename isomorphism) and the rename's post-conditions.
//
// R1: for every theme input, emit_new(input) = rename(emit_main(input)), where
// `rename` maps names per the issue's tables (tokenRenameTables.ts, encoded
// from the issue text only), in declaration names and in `var()` references,
// and leaves every other character unchanged.
// Oracle: `fixtures/tokenRenameOracle.json`, a frozen dump generated from main
// 3357709 before any implementation change (see the generator's header).
// Source: owner ruling on #1252; no value changes, no compatibility aliases.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, beforeAll } from 'vitest';
import {
  emitAll,
  expandOracle,
  SURFACE_CONTRASTS,
  HARMONY_MODES,
  BASE_COLORS,
  parseRootDeclarations,
  type EmissionDump,
  type EmissionOracle,
  type ServerEmission,
} from './testUtils/themeEmission';
import {
  RENAME_ROWS,
  RENAME_MAP,
  OLD_NAMES,
  NEW_NAMES,
  REFERENCE_ONLY_OLD,
  ROLES,
  SUBTHEMES,
  renameMap,
  renameName,
  renameText,
  scanNames,
} from './testUtils/tokenRenameTables';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { scaleInitialValuesCSS } from '../theme/scale';

const EXPECTED_INPUTS =
  Object.keys(BASE_COLORS).length * 2 * HARMONY_MODES.length * SURFACE_CONTRASTS.length;

let oracle: EmissionDump;
let current: EmissionDump;

beforeAll(() => {
  const raw = readFileSync(join(import.meta.dirname, 'fixtures', 'tokenRenameOracle.json'), 'utf8');
  oracle = expandOracle(JSON.parse(raw) as EmissionOracle);
  current = emitAll('current');
});

/** First few differences between two maps, as readable lines. Empty when equal. */
function mapDiff(label: string, actual: Record<string, string>, expected: Record<string, string>): string[] {
  const out: string[] = [];
  for (const k of Object.keys(expected)) {
    if (!(k in actual)) out.push(`${label}: missing ${k}`);
    else if (actual[k] !== expected[k]) out.push(`${label}: ${k} = ${actual[k]} (expected ${expected[k]})`);
  }
  for (const k of Object.keys(actual)) if (!(k in expected)) out.push(`${label}: unexpected ${k}`);
  return out;
}

function expectNoDiffs(diffs: string[]) {
  expect(diffs.length, `${diffs.length} differences, first:\n${diffs.slice(0, 12).join('\n')}`).toBe(0);
}

function renameServer(s: ServerEmission): ServerEmission {
  return {
    rootVariables: renameMap(s.rootVariables),
    responsiveCSS: s.responsiveCSS === null ? null : renameText(s.responsiveCSS),
    extentCSS: renameText(s.extentCSS),
    typographyCSS: renameText(s.typographyCSS),
    linkCSS: renameText(s.linkCSS),
    keyframesCSS: renameText(s.keyframesCSS),
    transitionsCSS: renameText(s.transitionsCSS),
    livingColorCSS: renameText(s.livingColorCSS),
    scrollbarCSS: renameText(s.scrollbarCSS),
  };
}

function serverDiff(label: string, actual: ServerEmission, expected: ServerEmission): string[] {
  const out = mapDiff(`${label} rootVariables`, actual.rootVariables, expected.rootVariables);
  for (const k of ['responsiveCSS', 'extentCSS', 'typographyCSS', 'linkCSS', 'keyframesCSS', 'transitionsCSS', 'livingColorCSS', 'scrollbarCSS'] as const) {
    if (actual[k] !== expected[k]) out.push(`${label} ${k}:\n  actual:   ${actual[k]}\n  expected: ${expected[k]}`);
  }
  return out;
}

describe('R1 rename helper and oracle are not vacuous', () => {
  it('the oracle holds every input of the fixed set', () => {
    expect(EXPECTED_INPUTS).toBe(192);
    expect(oracle.meta.source).toBe('main 3357709');
    expect(oracle.meta.inputCount).toBe(EXPECTED_INPUTS);
    expect(Object.keys(oracle.palette)).toHaveLength(EXPECTED_INPUTS);
    expect(Object.keys(oracle.server)).toHaveLength(EXPECTED_INPUTS);
    expect(Object.keys(current.palette)).toHaveLength(EXPECTED_INPUTS);
    expect(Object.keys(current.server)).toHaveLength(EXPECTED_INPUTS);
    expect(HARMONY_MODES).toHaveLength(8);
    expect(SURFACE_CONTRASTS).toEqual(['sm', 'md', 'lg']);
    expect(Object.keys(BASE_COLORS).length).toBeGreaterThanOrEqual(4);
  });

  it('the oracle still carries every old name the tables rename (it really is main output)', () => {
    const seen = new Set<string>();
    const first = oracle.palette[Object.keys(oracle.palette)[0]];
    for (const k of Object.keys(first)) seen.add(k);
    for (const k of Object.keys(oracle.server[Object.keys(oracle.server)[0]].rootVariables)) seen.add(k);
    for (const group of [oracle.animation, oracle.typography]) {
      for (const m of Object.values(group)) for (const k of Object.keys(m)) seen.add(k);
    }
    const declaredOld = RENAME_ROWS.map((r) => r[0]).filter((o) => !(REFERENCE_ONLY_OLD as readonly string[]).includes(o));
    const absent = declaredOld.filter((o) => !seen.has(o));
    expect(absent, `old names the oracle never declares: ${absent.join(', ')}`).toEqual([]);
  });

  it('rename touches declaration names, @property names and var() references only, whole names only', () => {
    expect(renameText('  --ai-border: 1px;')).toBe('  --ai-color-border: 1px;');
    expect(renameText('x: var(--ai-border, var(--ai-text-primary, #000));')).toBe(
      'x: var(--ai-color-border, var(--ai-color-text, #000));'
    );
    expect(renameText("@property --ai-border { syntax: '<color>'; }")).toBe("@property --ai-color-border { syntax: '<color>'; }");
    // Not renamed: a longer name that merely starts with an old one, unchanged names, prose.
    expect(renameText('var(--ai-border-width, 1px)')).toBe('var(--ai-border-width, 1px)');
    expect(renameText('var(--ai-scale)')).toBe('var(--ai-scale)');
    expect(renameText('/* --ai-border */ border-color: red;')).toBe('/* --ai-border */ border-color: red;');
    // One pass: a new name that equals another old-looking name is not renamed again.
    expect(renameText('var(--ai-subtheme-error-text) var(--ai-color-primary-text)')).toBe(
      'var(--ai-color-error-text) var(--ai-color-on-primary)'
    );
  });

  it('the tables expand to the issue\'s row counts', () => {
    // 12 color rows + 7 other + 4 roles + 12 surface + 24 subtheme + 3 durations + 3 control steps
    expect(RENAME_ROWS).toHaveLength(12 + 7 + 4 + 12 + 24 + 3 + 3);
    expect(RENAME_MAP.get('--ai-color-secondary-text')).toBe('--ai-color-on-secondary');
    expect(RENAME_MAP.get('--ai-subtheme-warning-on-main')).toBe('--ai-color-on-warning');
    expect(RENAME_MAP.get('--ai-control-font-size-lg')).toBe('--ai-font-size-control-lg');
    expect(RENAME_MAP.get('--ai-surface-3-text-muted')).toBe('--ai-color-on-surface-3-muted');
    expect(renameName('--ai-unit-space')).toBe('--ai-unit-space');
  });
});

describe('R1 rename isomorphism: emit_new(input) = rename(emit_main(input))', () => {
  it('paletteToCSSVariables, every base color x mode x harmony x surfaceContrast', () => {
    const diffs: string[] = [];
    for (const id of Object.keys(oracle.palette)) {
      expect(current.palette[id], `input ${id} missing from the current emission`).toBeDefined();
      diffs.push(...mapDiff(id, current.palette[id], renameMap(oracle.palette[id])));
    }
    expectNoDiffs(diffs);
  });

  it('computeServerThemeCSS, every input: rootVariablesCSS and every static CSS string', () => {
    const diffs: string[] = [];
    for (const id of Object.keys(oracle.server)) {
      diffs.push(...serverDiff(id, current.server[id], renameServer(oracle.server[id])));
    }
    expectNoDiffs(diffs);
  });

  it('computeServerThemeCSS with non-default animation and typography slice states', () => {
    expectNoDiffs(serverDiff('sliceOverride', current.serverSliceOverride, renameServer(oracle.serverSliceOverride)));
  });

  it('scaleInitialValuesCSS (the client @property rules)', () => {
    expect(current.scaleInitialValuesCSS).toBe(renameText(oracle.scaleInitialValuesCSS));
  });

  it('animation slice getCSSVariables, default and non-default states', () => {
    expect(Object.keys(oracle.animation)).toHaveLength(3);
    const diffs: string[] = [];
    for (const k of Object.keys(oracle.animation)) diffs.push(...mapDiff(`animation:${k}`, current.animation[k], renameMap(oracle.animation[k])));
    expectNoDiffs(diffs);
  });

  it('typography slice getCSSVariables, default and non-default states', () => {
    expect(Object.keys(oracle.typography)).toHaveLength(3);
    const diffs: string[] = [];
    for (const k of Object.keys(oracle.typography)) diffs.push(...mapDiff(`typography:${k}`, current.typography[k], renameMap(oracle.typography[k])));
    expectNoDiffs(diffs);
  });
});

/** Every emitted text: variable maps (as declarations) and CSS strings. */
function allEmitted(d: EmissionDump): { maps: Record<string, string>[]; texts: string[] } {
  const maps: Record<string, string>[] = [
    ...Object.values(d.palette),
    ...Object.values(d.server).map((s) => s.rootVariables),
    d.serverSliceOverride.rootVariables,
    ...Object.values(d.animation),
    ...Object.values(d.typography),
  ];
  const statics = (s: ServerEmission) =>
    [s.responsiveCSS ?? '', s.extentCSS, s.typographyCSS, s.linkCSS, s.keyframesCSS, s.transitionsCSS, s.livingColorCSS, s.scrollbarCSS];
  const texts = [d.scaleInitialValuesCSS, ...statics(d.serverSliceOverride), ...Object.values(d.server).flatMap(statics)];
  return { maps, texts };
}

describe('#1255 post-conditions on the current emission', () => {
  it('no emitted declaration name or var() reference is an old name', () => {
    const { maps, texts } = allEmitted(current);
    expect(maps.length).toBeGreaterThan(0);
    const offenders = new Set<string>();
    for (const m of maps) {
      for (const [k, v] of Object.entries(m)) {
        if (OLD_NAMES.has(k)) offenders.add(`declares ${k}`);
        for (const r of scanNames(`x: ${v}`).referenced) if (OLD_NAMES.has(r)) offenders.add(`${k} references ${r}`);
      }
    }
    for (const t of texts) {
      const { declared, referenced } = scanNames(t);
      for (const n of [...declared, ...referenced]) if (OLD_NAMES.has(n)) offenders.add(`css uses ${n}`);
    }
    expect([...offenders].slice(0, 30)).toEqual([]);
  });

  it('every new name in the tables is emitted for default inputs (link names are var() references only)', () => {
    const defaults = computeServerThemeCSS();
    const root = parseRootDeclarations(defaults.rootVariablesCSS);
    const sliceNames = new Set<string>([
      ...Object.keys(current.animation.default),
      ...Object.keys(current.typography.default),
    ]);
    const referencedAnywhere = new Set<string>();
    const cssTexts = [defaults.linkCSS, defaults.typographyCSS, defaults.transitionsCSS, defaults.scrollbarCSS];
    for (const t of cssTexts) for (const n of scanNames(t).referenced) referencedAnywhere.add(n);
    const refOnlyNew = new Set((REFERENCE_ONLY_OLD as readonly string[]).map(renameName));
    const missing: string[] = [];
    for (const n of NEW_NAMES) {
      if (refOnlyNew.has(n)) {
        if (!referencedAnywhere.has(n)) missing.push(`${n} (var() reference in linkCSS)`);
      } else if (!(n in root) && !sliceNames.has(n)) {
        missing.push(n);
      }
    }
    expect(Object.keys(root).length).toBeGreaterThan(50);
    expect(missing).toEqual([]);
  });

  it('ruling 1: --ai-color-{role}-text is gone, --ai-color-{s}-text is emitted, --ai-color-on-* is real', () => {
    const root = parseRootDeclarations(computeServerThemeCSS().rootVariablesCSS);
    for (const role of ROLES) {
      expect(root, `--ai-color-${role}-text must not be emitted`).not.toHaveProperty(`--ai-color-${role}-text`);
      expect(root, `--ai-color-on-${role} must be emitted`).toHaveProperty(`--ai-color-on-${role}`);
    }
    for (const s of SUBTHEMES) {
      expect(root, `--ai-color-${s}-text must be emitted`).toHaveProperty(`--ai-color-${s}-text`);
      expect(root).toHaveProperty(`--ai-color-on-${s}`);
    }
    expect(root).toHaveProperty('--ai-color-on-primary');
    // The same holds in every palette input, not just the default.
    for (const [id, m] of Object.entries(current.palette)) {
      for (const role of ROLES) {
        if (`--ai-color-${role}-text` in m) throw new Error(`${id}: --ai-color-${role}-text still emitted`);
        if (!(`--ai-color-on-${role}` in m)) throw new Error(`${id}: --ai-color-on-${role} not emitted`);
      }
      for (const s of SUBTHEMES) {
        if (!(`--ai-color-${s}-text` in m)) throw new Error(`${id}: --ai-color-${s}-text not emitted`);
      }
    }
  });

  it('unchanged names still exist', () => {
    const root = parseRootDeclarations(computeServerThemeCSS().rootVariablesCSS);
    const names = Object.keys(root);
    expect(names.some((n) => n.startsWith('--ai-viewport-inset-'))).toBe(true);
    for (const n of ['--ai-viewport-inset-top', '--ai-viewport-inset-right', '--ai-viewport-inset-bottom', '--ai-viewport-inset-left']) {
      expect(root).toHaveProperty(n);
    }
    for (const step of ['xs', 'sm', 'md', 'lg', 'xl']) {
      expect(root, `--ai-text-size-${step}`).toHaveProperty(`--ai-text-size-${step}`);
      expect(root, `--ai-font-size-${step}`).toHaveProperty(`--ai-font-size-${step}`);
    }
    expect(root).toHaveProperty('--ai-scale');
    expect(root).toHaveProperty('--ai-color-primary-readable');
    expect(root).toHaveProperty('--ai-color-secondary-readable');
    for (const n of [0, 1, 2, 3]) expect(root).toHaveProperty(`--ai-lum-surface-${n}`);
    // The four harmony fills keep their names.
    for (const role of ROLES) expect(root).toHaveProperty(`--ai-color-${role}`);
    // Component-agnostic families named as unchanged in the issue.
    expect(root).toHaveProperty('--ai-transition-fast');
    expect(root).toHaveProperty('--ai-transition-normal');
    expect(root).toHaveProperty('--ai-transition-slow');
  });

  it('--ai-font-size-base and --ai-font-size-control-* are emitted but get no @property rule', () => {
    const root = parseRootDeclarations(computeServerThemeCSS().rootVariablesCSS);
    expect(root).toHaveProperty('--ai-font-size-base');
    for (const step of ['sm', 'md', 'lg']) expect(root).toHaveProperty(`--ai-font-size-control-${step}`);

    const css = scaleInitialValuesCSS();
    const props = [...css.matchAll(/@property\s+(--[\w-]+)/g)].map((m) => m[1]);
    expect(props.length).toBeGreaterThan(10);
    // The five-step ladder keeps its rules; nothing else under --ai-font-size- joins it.
    const fontSizeProps = props.filter((p) => p.startsWith('--ai-font-size-'));
    expect(fontSizeProps.sort()).toEqual(['lg', 'md', 'sm', 'xl', 'xs'].map((s) => `--ai-font-size-${s}`).sort());
    expect(props).not.toContain('--ai-font-size-base');
    expect(props.filter((p) => p.startsWith('--ai-font-size-control-'))).toEqual([]);
    for (const p of props) expect(OLD_NAMES.has(p), `old @property ${p}`).toBe(false);
  });
});
