// Issue #1255, the rename's post-conditions (law R1's transition test is retired).
//
// R1 (rename isomorphism against a frozen oracle of main 3357709) held only until
// the first PR that intentionally changes emitted values, which is #1262 (part 2a of
// #1252, contrast domains). That PR retires the isomorphism sections and the oracle
// fixture; the post-conditions below stay: no old name is emitted or referenced, and
// every new name in the issue's tables is emitted.
// The rename tables (tokenRenameTables.ts) are encoded from the #1255 issue text only.
// Source: owner ruling on #1252; no compatibility aliases.

import { describe, it, expect, beforeAll } from 'vitest';
import {
  emitAll,
  parseRootDeclarations,
  type EmissionDump,
  type ServerEmission,
} from './testUtils/themeEmission';
import {
  RENAME_ROWS,
  RENAME_MAP,
  OLD_NAMES,
  NEW_NAMES,
  ROLES,
  SUBTHEMES,
  renameName,
  renameText,
  scanNames,
} from './testUtils/tokenRenameTables';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { scaleInitialValuesCSS } from '../theme/scale';

let current: EmissionDump;

beforeAll(() => {
  current = emitAll('current');
});

describe('rename helper is not vacuous', () => {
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
    [s.rootVariablesCSS, s.typographyCSS,s.linkCSS, s.keyframesCSS, s.transitionsCSS, s.livingColorCSS, s.scrollbarCSS, s.contrastDomainsCSS ?? ''];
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

  // #1262 emits --ai-color-link and --ai-color-link-visited at the root, so every new
  // name in the tables is now a real declaration (they used to be var() references only).
  it('every new name in the tables is emitted for default inputs', () => {
    const defaults = computeServerThemeCSS();
    const root = parseRootDeclarations(defaults.rootVariablesCSS);
    const sliceNames = new Set<string>([
      ...Object.keys(current.animation.default),
      ...Object.keys(current.typography.default),
    ]);
    const missing: string[] = [];
    for (const n of NEW_NAMES) {
      if (!(n in root) && !sliceNames.has(n)) missing.push(n);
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
    // The motion family's tiers and easing (#1308 M2 removed the composite `--ai-transition-*`).
    for (const n of ['fast', 'normal', 'slow']) {
      expect(root).toHaveProperty(`--ai-duration-${n}`);
      expect(root).not.toHaveProperty(`--ai-transition-${n}`);
    }
    expect(root).toHaveProperty('--ai-easing');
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
