import { describe, it, expect } from 'vitest';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REPO_ROOT } from './testUtils/ladderScan';

// Issue #1178: ai-docs/AUDIT_APP.md is a generated audit procedure + table.
// Expectations come from the arbiter's rulings on the issue, not from the
// generator. Run from the repo root (vitest's cwd).
const ROOT = REPO_ROOT;
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf-8');

// Rows of the first 2-column "Don't | Do Instead" table (CORE.md) or the
// 3-column "Avoid | Detect | Instead" table (AUDIT_APP.md).
function tableRows(md: string, columns: number): string[][] {
  const rows: string[][] = [];
  for (const line of md.split(/\r?\n/)) {
    const t = line.trim();
    if (!t.startsWith('|') || !t.endsWith('|')) continue;
    // split on unescaped pipes
    const cells = t.slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim());
    if (cells.length !== columns) continue;
    if (cells.every((c) => /^:?-+:?$/.test(c))) continue;
    rows.push(cells);
  }
  return rows;
}

function antiPatternSection(core: string): string {
  const m = core.match(/^## \d+\. .*Anti-Patterns.*$/m);
  expect(m, 'CORE.md has an Anti-Patterns heading').not.toBeNull();
  const start = m!.index!;
  const rest = core.slice(start + m![0].length);
  const next = rest.search(/^## /m);
  return next === -1 ? rest : rest.slice(0, next);
}

function headings(md: string): string[] {
  return md.split(/\r?\n/).filter((l) => /^#{2,3} /.test(l));
}

describe('AUDIT_APP.md generation (#1178)', () => {
  it('template and generated file exist', () => {
    expect(fs.existsSync(path.join(ROOT, 'ai-docs/templates/AUDIT_APP.md.hbs'))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, 'ai-docs/AUDIT_APP.md'))).toBe(true);
  });

  it('generate-docs --check passes with AUDIT_APP.md as one of its targets', () => {
    // The live check passes, and drift in AUDIT_APP.md is detected. The drift proof runs
    // against a throwaway copy of the generator's inputs so the shared working tree is never mutated.
    expect(() => execSync('node scripts/generate-docs.js --check', { cwd: ROOT, stdio: 'pipe' })).not.toThrow();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-app-drift-'));
    try {
      for (const entry of ['scripts', 'src', 'ai-docs', 'eslint-rules']) {
        fs.cpSync(path.join(ROOT, entry), path.join(tmp, entry), {
          recursive: true,
          filter: (p) => !p.split(path.sep).includes('node_modules'),
        });
      }
      for (const file of ['README.md', 'llms.txt', 'llms-full.txt', 'package.json', 'tsconfig.json']) {
        if (fs.existsSync(path.join(ROOT, file))) fs.copyFileSync(path.join(ROOT, file), path.join(tmp, file));
      }
      fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(tmp, 'node_modules'), 'junction');
      fs.symlinkSync(path.join(ROOT, 'scripts', 'node_modules'), path.join(tmp, 'scripts', 'node_modules'), 'junction');
      expect(() => execSync('node scripts/generate-docs.js --check', { cwd: tmp, stdio: 'pipe' })).not.toThrow();
      const target = path.join(tmp, 'ai-docs', 'AUDIT_APP.md');
      fs.writeFileSync(target, fs.readFileSync(target, 'utf-8') + '\nDRIFT\n');
      expect(() => execSync('node scripts/generate-docs.js --check', { cwd: tmp, stdio: 'pipe' })).toThrow();
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }, 60_000);

  it('has one row per CORE.md anti-pattern row, with identical avoid/instead text and order', () => {
    const coreRows = tableRows(antiPatternSection(read('ai-docs/CORE.md')), 2).filter(
      (r) => !/Don't/.test(r[0]) && r[0] !== ''
    );
    const auditRows = tableRows(read('ai-docs/AUDIT_APP.md'), 3).filter((r) => !/^Avoid$/i.test(r[0]));
    expect(coreRows.length).toBeGreaterThan(5);
    expect(auditRows.map((r) => r[0])).toEqual(coreRows.map((r) => r[0]));
    expect(auditRows.map((r) => r[2])).toEqual(coreRows.map((r) => r[1]));
  });

  it('gives every row a non-empty detect cell; lint-covered rows name a real vendored rule', () => {
    // eslint-rules/index.js can't be imported under Vitest's transform (import.meta.url), so ask plain node.
    const script = "import p from './eslint-rules/index.js'; console.log(JSON.stringify(Object.keys(p.rules)))";
    const rules: string[] = JSON.parse(
      execSync(`node --input-type=module -e "${script}"`, { cwd: ROOT }).toString()
    );
    const auditRows = tableRows(read('ai-docs/AUDIT_APP.md'), 3).filter((r) => !/^Avoid$/i.test(r[0]));
    expect(auditRows.length).toBeGreaterThan(5);
    for (const [avoid, detect] of auditRows) {
      expect(detect.length, `detect cell for: ${avoid}`).toBeGreaterThan(0);
      const m = detect.match(/^Covered by lint rule `([^`]+)`$/);
      if (m) expect(rules).toContain(m[1]);
      expect(detect).not.toMatch(/^lint:/);
    }
  });

  it('is tool-neutral: names no harness tools', () => {
    const md = read('ai-docs/AUDIT_APP.md');
    expect(md).not.toMatch(/\b(Bash|Read|Edit|Write|Grep) tool\b/);
    expect(md).not.toMatch(/\bGlob\b/);
  });

  it('is not inlined in llms-full.txt', () => {
    const full = read('llms-full.txt');
    expect(full).not.toMatch(/=====\s*AUDIT_APP\.md/);
    const h1 = read('ai-docs/AUDIT_APP.md').split(/\r?\n/).find((l) => /^# /.test(l));
    expect(h1).toBeDefined();
    expect(full).not.toContain(h1!);
  });
});

describe('AUDIT_APP.md pointers (#1178 ruling 3)', () => {
  it('REFACTOR_APP.md and the generated CORE.md mention AUDIT_APP.md', () => {
    expect(read('ai-docs/REFACTOR_APP.md')).toContain('AUDIT_APP.md');
    expect(read('ai-docs/CORE.md')).toContain('AUDIT_APP.md');
  });

  it('the CORE.md pointer sits inside the existing Anti-Patterns section and adds no heading', () => {
    const core = read('ai-docs/CORE.md');
    expect(antiPatternSection(core)).toContain('AUDIT_APP.md');
    for (const h of headings(core)) expect(h).not.toMatch(/audit/i);
  });
});
