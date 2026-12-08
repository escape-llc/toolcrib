/**
 * Issue #1221 (campaign #1202, phase 3), scope item 3: CORE docs for the scale.
 *
 * Oracle: the issue's "Amendments after step 0b". A `###` heading "Sizing scale" is added
 * under the existing Theme Slices `##` section of CORE.md.hbs (a new `##` is ruled out: it
 * would renumber every later `##`), about 25 lines of prose. The prose names
 * `toolcrib/theme/scale.ts` as where the units and steps are defined, `Size5`/`Size3`/`none`,
 * `md` as the identity step, `--ai-scale`, and how a size field is overridden (a ladder
 * step, never a rem). The generated CORE.md must carry it, and so must the template it is
 * generated from (a hand edit of the generated file alone would be overwritten).
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..', '..');
const read = (...p: string[]) => fs.readFileSync(path.join(ROOT, ...p), 'utf8').replace(/\r\n/g, '\n');

/** The text of the `###` section named `title`, up to the next `##` or `###`; or null. */
function subsection(md: string, title: string): string | null {
  const lines = md.split('\n');
  const start = lines.findIndex((l) => l === `### ${title}`);
  if (start < 0) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^#{2,3}\s/.test(lines[i])) { end = i; break; }
  }
  return lines.slice(start + 1, end).join('\n');
}

/** The text of the `##` section whose heading matches `re`, up to the next `## `. */
function section(md: string, re: RegExp): string | null {
  const lines = md.split('\n');
  const start = lines.findIndex((l) => /^## /.test(l) && re.test(l));
  if (start < 0) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) if (/^## /.test(lines[i])) { end = i; break; }
  return lines.slice(start, end).join('\n');
}

describe.each([
  ['the generated ai-docs/CORE.md', () => read('ai-docs', 'CORE.md')],
  ['the template ai-docs/templates/CORE.md.hbs', () => read('ai-docs', 'templates', 'CORE.md.hbs')],
])('%s', (_name, load) => {
  const md = load();

  it('has exactly one `### Sizing scale` heading', () => {
    expect(md.split('\n').filter((l) => l === '### Sizing scale')).toHaveLength(1);
  });

  it('puts it inside the Theme Slices `##` section, not in a new `##`', () => {
    const slices = section(md, /Theme Slices/);
    expect(slices, 'Theme Slices section exists').not.toBeNull();
    expect(slices!).toContain('\n### Sizing scale\n');
    expect(md.split('\n').filter((l) => /^## .*Sizing scale/i.test(l))).toEqual([]);
  });

  it('names where the units and steps are defined, the ladders, the identity step and --ai-scale', () => {
    const body = subsection(md, 'Sizing scale');
    expect(body, 'Sizing scale section exists').not.toBeNull();
    expect(body!).toContain('toolcrib/theme/scale.ts');
    expect(body!).toContain('Size5');
    expect(body!).toContain('Size3');
    expect(body!).toMatch(/`none`/);
    expect(body!).toMatch(/`md`[\s\S]{0,120}identity|identity[\s\S]{0,120}`md`/i);
    expect(body!).toContain('--ai-scale');
    expect(body!).toMatch(/overrides/);
  });

  it('is a short section, about 25 lines, not a chapter', () => {
    const body = subsection(md, 'Sizing scale');
    expect(body, 'Sizing scale section exists').not.toBeNull();
    const n = body!.split('\n').filter((l) => l.trim()).length;
    expect(n).toBeGreaterThanOrEqual(8);
    expect(n).toBeLessThanOrEqual(60);
  });
});

describe('the section sits where the issue says, without renumbering', () => {
  it('Theme Slices is still `## 9.` and Per-Instance Overrides still `## 10.` (a new `##` would renumber)', () => {
    const md = read('ai-docs', 'CORE.md');
    expect(md).toMatch(/^## 9\. Theme Slices/m);
    expect(md).toMatch(/^## 10\. Per-Instance Overrides/m);
  });
});
