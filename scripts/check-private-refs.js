// Fails if any tracked file references the private, gitignored plans folder.
//
// Every tracked file is public, and the vendored ones (src/, ai-docs/,
// eslint-rules/, cli/src/, mcp/src/, and src/__tests__/ via --with-tests)
// ship to consumers. The plans folder is maintainer-private and gitignored,
// so nothing tracked may point at it. See AGENTS.md ("Generalizing lessons")
// for the rule: cite the GitHub issue, PR or Discussion that carries the
// decision instead.
//
// Exempt by exact path:
//  - .gitignore: it has to name the folder to ignore it.
//  - scripts/usage-report.js: it uses that folder as local, gitignored data
//    storage, not as a doc reference.
//  - scripts/lib/designRefs.test.js: it needs the folder name as test input
//    for the design-doc checker's own private-ref rule.
//
// Run: node scripts/check-private-refs.js   (npm run lint-private-refs)

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Built from two pieces so this file doesn't match its own pattern.
const PATTERN = new RegExp('\\.' + 'plans\\b');
const EXEMPT = new Set(['.gitignore', 'scripts/usage-report.js', 'scripts/lib/designRefs.test.js']);
const BINARY_EXT = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.bmp', '.avif',
  '.woff', '.woff2', '.ttf', '.otf', '.eot',
  '.zip', '.gz', '.tgz', '.pdf', '.mp4', '.webm', '.mov', '.wasm',
]);

const files = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 })
  .toString('utf8')
  .split('\0')
  .filter(Boolean);

const hits = [];
for (const file of files) {
  if (EXEMPT.has(file)) continue;
  if (BINARY_EXT.has(path.extname(file).toLowerCase())) continue;
  let buf;
  try {
    buf = readFileSync(path.join(ROOT, file));
  } catch {
    continue; // listed by git but absent on disk (e.g. deleted, unstaged)
  }
  if (buf.includes(0)) continue; // binary
  const lines = buf.toString('utf8').split(/\r?\n/);
  lines.forEach((line, i) => {
    if (PATTERN.test(line)) hits.push(`${file}:${i + 1}`);
  });
}

if (hits.length > 0) {
  console.error('Tracked files must not reference the private plans folder (see AGENTS.md):');
  for (const h of hits) console.error(`  ${h}`);
  process.exit(1);
}
console.log(`check-private-refs: ok (${files.length} tracked files scanned)`);
