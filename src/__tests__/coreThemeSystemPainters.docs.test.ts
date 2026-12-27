/**
 * #1271 (2b, "domains in use"), contract C7: documentation for non-CSS painters.
 *
 * Contract (issue #1271, "2b contract, narrowed"): `ai-docs/templates/CORE.md.hbs`, section `theme-system`: a
 * canvas painter reads the computed `color` of a probe element and repaints on `theme:changed`. The docs are
 * regenerated, so the generated files carry it too.
 *
 * Sources outside the code: the contract text above; dd:1 F "Non-CSS painters" (the owner-ruled read: set the
 * `style.color` of an element inside the domain to `var(--ai-...)` and read `getComputedStyle(element).color`;
 * a read is a snapshot, so the painter listens for `theme:changed` and repaints); CSS Custom Properties 1 (a
 * `var()` is not a color to a canvas `fillStyle`).
 *
 * Scope: this is the one law-like fact a doc test can hold, that the section exists and names the three
 * things a painter needs. It does not check wording; whether the sentences are good is a review question.
 * The assertions are on the `theme-system` section only, not on the whole file, because `theme:changed`
 * already appears in the event-bus section.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './testUtils/ladderScan';

const ROOT = REPO_ROOT;
const read = (...p: string[]) => fs.readFileSync(path.join(ROOT, ...p), 'utf8').replace(/\r\n/g, '\n');

/** The text of the `##` section whose heading matches `re`, up to the next `## `. Throws when there is none. */
function section(md: string, re: RegExp): string {
  const lines = md.split('\n');
  const start = lines.findIndex((l) => /^## /.test(l) && re.test(l));
  if (start < 0) throw new Error(`no ## section matching ${re}`);
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) if (/^## /.test(lines[i])) { end = i; break; }
  return lines.slice(start, end).join('\n');
}

describe.each([
  ['the template ai-docs/templates/CORE.md.hbs', () => read('ai-docs', 'templates', 'CORE.md.hbs')],
  ['the generated ai-docs/CORE.md', () => read('ai-docs', 'CORE.md')],
  ['the generated ai-docs/core/theme-vars.md (the same section, split out)', () => read('ai-docs', 'core', 'theme-vars.md')],
])('C7 in %s', (_name, load) => {
  const theme = section(load(), /CSS Variable Theme System/);

  it('tells a canvas painter to read a probe element\'s computed color', () => {
    expect(theme).toMatch(/canvas/i);
    expect(theme).toMatch(/getComputedStyle/);
    expect(theme).toMatch(/probe/i);
  });

  it('tells it to repaint on the theme:changed event', () => {
    expect(theme).toMatch(/theme:changed/);
  });
});
