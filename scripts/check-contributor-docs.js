// Fails if AGENTS.md is over 6144 bytes, or if a relative markdown link in
// AGENTS.md, CONTRIBUTING.md or contributing/*.md points at a missing file
// (issue #1263). The logic lives in scripts/lib/contributorDocs.js.
//
// Run: node scripts/check-contributor-docs.js   (npm run lint-contributor-docs)

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkContributorDocs } from './lib/contributorDocs.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = checkContributorDocs({ root: ROOT });

if (errors.length > 0) {
  console.error('Contributor docs check failed:');
  for (const e of errors) console.error(`  ${e.file}${e.line ? `:${e.line}` : ''} [${e.rule}] ${e.message}`);
  process.exit(1);
}
console.log('check-contributor-docs: ok');
