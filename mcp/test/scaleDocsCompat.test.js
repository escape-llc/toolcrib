/**
 * Issue #1221 (campaign #1202, phase 3), scope item 4: the MCP fingerprint.
 *
 * Oracle: the issue's "Docs and fingerprint" amendment. A new `### Sizing scale` heading in
 * CORE.md changes computeSchemaFingerprint (it hashes the sorted set of ##/### heading
 * texts), so the new fingerprint must be appended to PARSER_MAP after the three loaders
 * are confirmed against the repo's own regenerated ai-docs/; every existing entry stays,
 * in order (X17: the map only grows).
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadManifestIndex } from '../src/lib/manifestIndex.js';
import { loadCoreDoc } from '../src/lib/coreDoc.js';
import { loadExamples } from '../src/lib/examples.js';
import { computeSchemaFingerprint } from '../src/lib/schemaFingerprint.js';
import { checkCompatibility, PARSER_MAP } from '../src/lib/compatibility.js';

// mcp/test/ -> mcp/ -> repo root, which holds ai-docs/ directly.
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// The five fingerprints already in PARSER_MAP before this phase, in order (copied from
// compatibility.js as the append-only oracle; they are never removed or reordered).
const EXISTING = [
  '739139651467f91e117b2564d3b00dd76dee49c17379f55755006852f7a19e52',
  'a35f7c3ab30b4b4a1fc9c6d6a7397a73e6ef6dc93664cf27805abd56da033e6d',
  '433ffa93dd780968172df86a33c9809bdff3f61e4ec99878bee5558d032c70e1',
  '1a785380ca9ea171a3da5fc205215b0daa17a0b4533620a39881556b3c8d137c',
  '49ad8f67c5da1f4cf996c17ac19bd7c9a15eb31098f4df36eeaef1205c59db0d',
];

describe("the three loaders against the repo's own ai-docs", () => {
  it('loadManifestIndex, loadCoreDoc and loadExamples all parse it without throwing and return real content', () => {
    const index = loadManifestIndex(REPO_ROOT);
    expect(index.listComponents().length).toBeGreaterThan(0);
    expect(index.getThemeSystem().themeSystem).toBeTruthy();
    const doc = loadCoreDoc(REPO_ROOT);
    expect(doc.listSections().length).toBeGreaterThan(10);
    const examples = loadExamples(REPO_ROOT);
    expect(examples.listExamples().length).toBeGreaterThan(0);
  });

  it("the CORE.md loader finds the 'Sizing scale' section as a ### under Theme Slices, with its prose", () => {
    const doc = loadCoreDoc(REPO_ROOT);
    const sections = doc.listSections();
    expect(sections).toContainEqual({ heading: 'Sizing scale', level: 3 });
    const themeIdx = sections.findIndex((s) => s.level === 2 && /Theme Slices/.test(s.heading));
    const scaleIdx = sections.findIndex((s) => s.heading === 'Sizing scale');
    const nextH2 = sections.findIndex((s, i) => i > themeIdx && s.level === 2);
    expect(themeIdx).toBeGreaterThanOrEqual(0);
    expect(scaleIdx).toBeGreaterThan(themeIdx);
    expect(scaleIdx).toBeLessThan(nextH2);

    const body = doc.getSection('Sizing scale');
    expect(body).not.toBeNull();
    expect(body).toContain('--ai-scale');
    expect(body).toContain('toolcrib/theme/scale.ts');
    // the section is cut at the next heading, not the rest of the document
    expect(body).not.toContain('Per-Instance Overrides');
  });
});

describe('PARSER_MAP and the fingerprint', () => {
  it('the repo\'s own schema fingerprint is a key of PARSER_MAP (a new heading without a map entry fails here)', () => {
    const fp = computeSchemaFingerprint(REPO_ROOT);
    expect(PARSER_MAP.has(fp)).toBe(true);
  });

  it('checkCompatibility on the repo root recognizes the shape and reports no warning', () => {
    const res = checkCompatibility(REPO_ROOT);
    expect(res.warning).toBeNull();
    expect(res.fingerprint).toBe(computeSchemaFingerprint(REPO_ROOT));
    expect(res.parsers.loadCoreDoc).toBe(loadCoreDoc);
    expect(res.parsers.loadManifestIndex).toBe(loadManifestIndex);
    expect(res.parsers.loadExamples).toBe(loadExamples);
  });

  it('appends: the five existing entries keep their keys and order, and the new one is last (misreading 8)', () => {
    const keys = [...PARSER_MAP.keys()];
    expect(keys.slice(0, 5)).toEqual(EXISTING);
    expect(keys.length).toBeGreaterThanOrEqual(6);
    expect(keys.at(-1)).toBe(computeSchemaFingerprint(REPO_ROOT));
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('the new fingerprint reflects exactly the one added heading', () => {
  let tmp;
  afterEach(() => tmp && fs.rmSync(tmp, { recursive: true, force: true }));

  it('removing only the `### Sizing scale` heading line from a copy gives the fifth (previous) fingerprint', () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-scale-fp-'));
    fs.cpSync(path.join(REPO_ROOT, 'ai-docs'), path.join(tmp, 'ai-docs'), { recursive: true });
    const core = path.join(tmp, 'ai-docs', 'CORE.md');
    const raw = fs.readFileSync(core, 'utf8');
    const lines = raw.split('\n');
    const at = lines.findIndex((l) => l.replace(/\r$/, '') === '### Sizing scale');
    expect(at, 'CORE.md has the Sizing scale heading').toBeGreaterThanOrEqual(0);
    lines.splice(at, 1);
    fs.writeFileSync(core, lines.join('\n'));
    const withoutHeading = computeSchemaFingerprint(tmp);
    expect(withoutHeading).toBe(EXISTING[4]);
    expect(withoutHeading).not.toBe(computeSchemaFingerprint(REPO_ROOT));
  });
});
