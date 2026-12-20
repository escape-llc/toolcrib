// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach } from 'vitest';

// The command-line surface of the metadata report (#1324 contract v2, R1-R3). The numbers
// themselves are covered by lib/metadataReport.law.test.js; here the expectations are the
// contract's exit codes, streams and input handling.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, 'metadata-report.js');

const tempDirs = [];
function tempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-metadata-report-'));
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function run(args = [], { input = '', cwd = tempDir(), nodeArgs = [] } = {}) {
  return spawnSync(process.execPath, [...nodeArgs, SCRIPT, ...args], { input, cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

/** exit 0 and stdout is exactly one JSON object */
function output(result) {
  expect(result.status, result.stderr).toBe(0);
  const parsed = JSON.parse(result.stdout);
  expect(Object.keys(parsed).sort()).toEqual(['arbiterShare', 'cost', 'coverage', 'firstTimeThrough', 'groups', 'rework', 'summary', 'violations', 'yield']);
  return parsed;
}

const record = (issue, tokens) => ({
  kind: 'step-report',
  schema: 1,
  data: { issue, step: '1', role: 'test-author', model: 'm', process: '1b3c057', condition: 'baseline', tokens, tool_uses: 1, duration_ms: 2 },
});
const RECORDS = [record(1, 10), record(2, 30)];
const jsonl = (records) => records.map((r) => `${JSON.stringify(r)}\n`).join('');

const NONE = { sum: null, median: null, covered: 0, missing: 0 };
const NO_SHARE = { count: 0, share: null };
const EMPTY = {
  summary: {
    reviewAccuracy: { byModel: {}, unjoined: {}, unresolved: 0 },
    overturn: { refuted: 0, overturned: 0 },
    misreadings: { listed: 0, caught: 0, probed: 0, caughtByContractTest: 0, missing: { listed: 0, caught: 0, probed: 0, caughtByContractTest: 0 } },
    parseErrors: 0,
  },
  cost: { byIssue: {}, byStep: {}, byRole: {}, byModel: {} },
  arbiterShare: { arbiter: NONE, agents: NONE, ratio: null },
  rework: { items: {}, repeatedRuns: NONE, disputesRaised: NONE, disputesUpheld: NONE, testsCorrected: NONE },
  firstTimeThrough: { yes: 0, no: 0, unknown: 0, share: null, items: {} },
  yield: {
    defects: { total: 0, byStage: {}, covered: 0, missing: 0 },
    tokensPerDefect: { value: null, tokens: 0, defects: 0, covered: 0, missing: 0 },
    mutationProofs: { applied: NONE, killed: NONE },
  },
  coverage: { stepReports: 0, unattributed: 0, missing: { tokens: NO_SHARE, tool_uses: NO_SHARE, duration_ms: NO_SHARE, process: NO_SHARE } },
  violations: [],
  groups: [],
};

describe('metadata-report.js input (R1)', () => {
  it('R1 reads stdin without --in and prints report(records)', async () => {
    const { report } = await import('./lib/metadataReport.js');
    expect(output(run([], { input: jsonl(RECORDS) }))).toEqual(JSON.parse(JSON.stringify(report(RECORDS))));
  });

  it('R1 --in reads the file and ignores stdin', () => {
    const cwd = tempDir();
    fs.writeFileSync(path.join(cwd, 'in.jsonl'), jsonl(RECORDS));
    const parsed = output(run(['--in', 'in.jsonl'], { cwd, input: 'not json\n' }));
    expect(parsed.coverage.stepReports).toBe(2);
  });

  it('R1 `--in -` reads an ordinary file named "-", not stdin', () => {
    const cwd = tempDir();
    fs.writeFileSync(path.join(cwd, '-'), jsonl(RECORDS));
    const parsed = output(run(['--in', '-'], { cwd, input: jsonl([record(3, 5)]) }));
    expect(Object.keys(parsed.cost.byIssue).sort()).toEqual(['1', '2']);
  });

  it('R1 writes no file', () => {
    const cwd = tempDir();
    fs.writeFileSync(path.join(cwd, 'in.jsonl'), jsonl(RECORDS));
    output(run(['--in', 'in.jsonl'], { cwd }));
    expect(fs.readdirSync(cwd)).toEqual(['in.jsonl']);
    expect(fs.readFileSync(path.join(cwd, 'in.jsonl'), 'utf8')).toBe(jsonl(RECORDS));
  });

  it('R1 opens no socket and starts no process (no network, no gh)', () => {
    const dir = tempDir();
    const marker = path.join(dir, 'used');
    const guard = path.join(dir, 'guard.cjs');
    fs.writeFileSync(guard, `
      const fs = require('node:fs');
      const trip = (what) => () => { fs.appendFileSync(${JSON.stringify(marker)}, what + '\\n'); throw new Error(what); };
      require('node:net').Socket.prototype.connect = trip('socket');
      const cp = require('node:child_process');
      for (const name of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) cp[name] = trip(name);
      globalThis.fetch = trip('fetch');
      require('node:module').syncBuiltinESMExports();
    `);
    output(run([], { input: jsonl(RECORDS), nodeArgs: ['--require', guard] }));
    expect(fs.existsSync(marker)).toBe(false);
  });

  it('R1 prints a large report whole', () => {
    const records = Array.from({ length: 3000 }, (_, i) => record(i + 1, undefined));
    expect(output(run([], { input: jsonl(records) })).violations).toHaveLength(3000);
  });
});

describe('metadata-report.js errors and line handling (R2)', () => {
  it('R2 bad arguments exit 2 with usage on stderr and nothing on stdout', () => {
    for (const args of [['--bogus'], ['--in'], ['records.jsonl'], ['--out', 'x.json']]) {
      const result = run(args, { input: jsonl(RECORDS) });
      expect(result.status, args.join(' ')).toBe(2);
      expect(result.stderr, args.join(' ')).toMatch(/usage/i);
      expect(result.stdout, args.join(' ')).toBe('');
    }
  });

  it('R2 a missing or unreadable input exits 1 with nothing on stdout', () => {
    const cwd = tempDir();
    fs.mkdirSync(path.join(cwd, 'a-directory'));
    for (const file of ['absent.jsonl', 'a-directory']) {
      const result = run(['--in', file], { cwd });
      expect(result.status, file).toBe(1);
      expect(result.stderr, file).not.toBe('');
      expect(result.stderr, file).not.toMatch(/Cannot find module/);
      expect(result.stdout, file).toBe('');
    }
  });

  it('R2 a line whose value is not an object exits 1 and names its physical 1-based line', () => {
    for (const bad of ['[1,2]', '42', '"text"', 'null', 'true']) {
      // lines 2, 4, 5 and 6 are blank, so line 7 is only the third non-blank line
      const input = `${JSON.stringify(record(1, 1))}\n\n${JSON.stringify(record(2, 1))}\n\n\n\n${bad}\n`;
      const result = run([], { input });
      expect(result.status, bad).toBe(1);
      expect(result.stderr, bad).toMatch(/\b7\b/);
      expect(result.stderr, bad).not.toMatch(/Cannot find module/);
      expect(result.stdout, bad).toBe('');
    }
  });

  it('R2 a line that is not valid JSON exits 1 and names its physical 1-based line', () => {
    // lines 2, 4, 5 and 6 are blank, so line 7 is only the third non-blank line
    const input = `${JSON.stringify(record(1, 1))}\n\n${JSON.stringify(record(2, 1))}\n\n\n\n{"kind": \n`;
    const result = run([], { input });
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/\b7\b/);
    expect(result.stderr).not.toMatch(/Cannot find module/);
    expect(result.stdout).toBe('');
  });

  it('R2 skips blank lines, ignores a leading BOM and accepts CRLF', () => {
    const input = `\uFEFF${JSON.stringify(record(1, 10))}\r\n\r\n   \r\n${JSON.stringify(record(2, 30))}\r\n\r\n`;
    const fromStdin = output(run([], { input }));
    expect(fromStdin).toEqual(output(run([], { input: jsonl(RECORDS) })));
    const cwd = tempDir();
    fs.writeFileSync(path.join(cwd, 'bom.jsonl'), input);
    expect(output(run(['--in', 'bom.jsonl'], { cwd }))).toEqual(fromStdin);
  });

  it('R2 accepts a last line with no newline', () => {
    expect(output(run([], { input: JSON.stringify(record(1, 10)) })).coverage.stepReports).toBe(1);
  });

  it('R2 empty input exits 0 with zero counts, empty maps and arrays, and null values', () => {
    for (const input of ['', '\n\n', '\uFEFF']) {
      expect(output(run([], { input })), JSON.stringify(input)).toEqual(EMPTY);
    }
  });
});

describe('collect-metadata.js (R3)', () => {
  // Only the import is checkable here: running the collector needs `gh` and the network.
  it('R3 no longer imports summarize', () => {
    const source = fs.readFileSync(path.join(HERE, 'collect-metadata.js'), 'utf8');
    const imports = source.match(/^import\b[^;]*?from\s+['"][^'"]+['"]/gm) ?? [];
    expect(imports.length).toBeGreaterThan(0);
    expect(imports.filter((statement) => /\bsummarize\b/.test(statement))).toEqual([]);
  });
});
