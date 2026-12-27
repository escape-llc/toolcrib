/**
 * LAWS.md T115 (one manifest `themeSystem.tokens` entry per slice-owned variable, with its kind, slice and group).
 * #1308 step 8, batch 8d: the generated manifest has one entry per slice-owned CSS variable.
 *
 * Contract: the entries are `{name, kind, slice, group}`, taken from the registered grouped slices (`ownedVars`,
 * `group.kinds`), not from a regex over source. Theme-level variables that no slice owns keep the scan, and
 * `themeSystem.cssVariables` keeps its names. Out of scope: `@property` (8e), labels, default values.
 * Laws applied: X14 and X15 are preserved. New law: "the manifest's token entries are the registry's owned variables".
 * Oracles: the registry's `ownedVars` and each grouped slice's `kinds` at run time; the scan's definition in the
 * generator's header; the generator's own `--check`.
 *
 * SPECIFIED SHAPE (the test author's API choices):
 *  - the entries are the array `themeSystem.tokens` of `ai-docs/component-manifest.json`, beside `cssVariables` (still
 *    plain strings) and `slices`; an entry has exactly the four keys;
 *  - `slice` is the slice id, `group` the key in `grouped.groups`;
 *  - order: slices in registration order (the order of `themeSystem.slices`), then groups in declaration order, then
 *    each group's `vars`;
 *  - `node scripts/generate-manifest.js` (check mode) stays the command: it runs under plain node from the repo root,
 *    needs no prior build step and exits. It has to execute the TypeScript itself (for example Vite's `ssrLoadModule`,
 *    closing the server); the mechanism is free. Built-in slices only: what `ensureThemeSlicesRegistered()` registers.
 *
 * REPO-ONLY: this file reads `scripts/`, so the test release leaves it out; it is added to the list in
 * `scripts/build-tests-release.test.js`.
 *
 * DOUBTS:
 *  A1 the contract asks for a deterministic order; the registration order above is my choice. A different fixed order
 *     needs only the "order" law changed.
 *  A2 `build-graph.json` already lists `src/**` for the manifest, so every slice file is an input today and the law
 *     passes before the change. No new input can be named without fixing the loading mechanism. If the implementer adds
 *     a loader file or config the generator reads, it belongs in the node's inputs; no law here can see that.
 *  A3 all 181 owned names are already found by the scan at e9bb379, so no law can tell "registry" from "regex" by the
 *     names alone; only `kind`, `slice`, `group` and the order can.
 *  A4 `themeSystem.cssVariables` is compared with a reference scan, not a frozen list, so a later new variable does not
 *     break it. If the implementer unions owned names into the list, the two are equal today.
 *
 * MUTATION PROOFS (plausible misreadings, and the law that catches each):
 *  M1  entries built from the scan, one per name, owner guessed from the name -> "exactly the owned variables", "agrees".
 *  M2  `kind` left `other` (static read of the source) -> "agrees with the grouped object".
 *  M3  an entry per unowned theme variable as well -> "exactly the owned variables".
 *  M4  entries sorted by name, or `cssVariables` replaced by the owned names -> "order", "keeps its names".
 *  M5  an extra field (label, default) -> "exactly four keys".
 *  M6  owned names removed from `cssVariables` because they now have entries -> "keeps its names", "is in cssVariables".
 *  M7  the scan loses its interpolation guard (`extract.js`) -> "--check".
 *  M8  the manifest node's `src/**` narrowed to `src/components/**` -> "build graph".
 *  M9  a name dropped from the committed `cssVariables` -> "keeps its names", "--check".
 *
 * MUTATION RUN AT e9bb379 (planted one at a time, reverted after):
 *  caught: M7 ("--check"), M8 ("build graph"), M9 ("keeps its names" and "--check").
 *  NOT RUN: M1 to M6. Their laws need the entries; the arbiter plants them once the entries exist.
 */
import { describe, it, expect } from 'vitest';
import { execSync } from 'node:child_process';
import buildGraph from '../../scripts/lib/build-graph.json';
// @ts-ignore -- a plain-JS module with no declaration file
import { affectedNodes } from '../../scripts/lib/graphEngine.js';
import { builtIns, expectedTokens, manifest, scannedNames, tokens, type TokenEntry } from './testUtils/slicesBatch8d';

const key = (e: TokenEntry) => `${e.slice} ${e.name}`;
const byKey = (a: TokenEntry, b: TokenEntry) => key(a).localeCompare(key(b));

describe('manifest per-token entries (#1308 8d)', () => {
  it('the registry read is not empty and matches the manifest slice list', () => {
    expect(builtIns().map((s) => s.id)).toEqual(manifest.themeSystem.slices.map((s) => s.id));
    expect(expectedTokens().length).toBeGreaterThan(builtIns().length);
  });

  it('the entries are exactly the owned variables of every built-in slice', () => {
    const pairs = (list: TokenEntry[]) => [...list].sort(byKey).map(key);
    expect(pairs(tokens())).toEqual(pairs(expectedTokens()));
  });

  it('no slice lists a name twice', () => {
    const keys = tokens().map(key);
    expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
  });

  it('each entry has exactly four keys', () => {
    expect(tokens().filter((e) => Object.keys(e).sort().join() !== 'group,kind,name,slice')).toEqual([]);
  });

  it('each kind, slice and group agrees with the grouped object', () => {
    const slices = new Map(builtIns().map((s) => [s.id, s]));
    const wrong = tokens().filter((e) => {
      const slice = slices.get(e.slice);
      return !slice?.ownedVars[e.group]?.includes(e.name) || slice.grouped.groups[e.group]?.kinds[e.name] !== e.kind;
    });
    expect(wrong).toEqual([]);
  });

  it('every entry name is in cssVariables', () => {
    const names = new Set(manifest.themeSystem.cssVariables);
    expect(tokens().filter((e) => !names.has(e.name))).toEqual([]);
  });

  it('the order is registration, group declaration, vars', () => {
    expect(tokens()).toEqual(expectedTokens());
  });

  it('cssVariables keeps its names, unowned theme variables included', () => {
    const owned = new Set(expectedTokens().map((e) => e.name));
    expect(scannedNames().filter((n) => !owned.has(n)).length).toBeGreaterThan(0);
    expect(manifest.themeSystem.cssVariables).toEqual(scannedNames());
  });

  // A separate process regenerates and compares the whole JSON, array order included.
  it('X15: the committed manifest matches a regeneration (--check)', () => {
    expect(() => execSync('node scripts/generate-manifest.js --check', { stdio: 'pipe', timeout: 60_000 })).not.toThrow();
  }, 90_000);

  it('build graph: a change to any slice file or to the registration list reruns the manifest check', () => {
    const files = [...new Set(builtIns().map((s) => s.file)), 'src/theme/registerThemeSlices.ts', 'src/theme/groupedSlice.ts'];
    const missed = files.filter((f) => !affectedNodes(buildGraph.nodes, [f]).some((r: { node: { id: string } }) => r.node.id === 'manifest'));
    expect(missed).toEqual([]);
  });
});
