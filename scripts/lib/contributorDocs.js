// Checker for the contributor docs (issue #1263). Pure module: reads from
// `root`, returns errors, never exits. The CLI is scripts/check-contributor-docs.js.
//
//   checkContributorDocs({ root }) -> Array<{ file, line, rule, message }>
//
// Rules:
//   agents-too-large  AGENTS.md is larger than AGENTS_MAX_BYTES bytes.
//   missing-doc       AGENTS.md or CONTRIBUTING.md does not exist.
//   broken-link       a relative markdown link in AGENTS.md, CONTRIBUTING.md or
//                     contributing/*.md points at a path that does not exist.

import fs from 'node:fs';
import path from 'node:path';

export const AGENTS_MAX_BYTES = 6144;

// [text](target) or [text](target "title"); the target stops at whitespace or ')'.
const LINK_RE = /\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;

function isExternal(target) {
  return /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(target) || target.startsWith('//');
}

function linksOf(text) {
  const out = [];
  let inFence = false;
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      return;
    }
    if (inFence) return;
    const bare = line.replace(/`[^`]*`/g, (s) => ' '.repeat(s.length));
    for (const m of bare.matchAll(LINK_RE)) out.push({ target: m[1], line: i + 1 });
  });
  return out;
}

export function checkContributorDocs({ root }) {
  const errors = [];
  const add = (file, line, rule, message) => errors.push({ file, line, rule, message });

  const files = [];
  for (const f of ['AGENTS.md', 'CONTRIBUTING.md']) {
    if (fs.existsSync(path.join(root, f))) files.push(f);
    else add(f, 0, 'missing-doc', `${f} does not exist`);
  }
  const dir = path.join(root, 'contributing');
  if (fs.existsSync(dir)) {
    for (const name of fs.readdirSync(dir).sort()) {
      if (name.endsWith('.md')) files.push(`contributing/${name}`);
    }
  }

  if (files.includes('AGENTS.md')) {
    const size = fs.statSync(path.join(root, 'AGENTS.md')).size;
    if (size > AGENTS_MAX_BYTES) {
      add('AGENTS.md', 0, 'agents-too-large', `AGENTS.md is ${size} bytes; the cap is ${AGENTS_MAX_BYTES}. Move detail into a contributing/ topic file.`);
    }
  }

  for (const file of files) {
    const text = fs.readFileSync(path.join(root, file), 'utf-8');
    for (const { target, line } of linksOf(text)) {
      if (isExternal(target) || target.startsWith('#')) continue;
      const rel = decodeURI(target.split('#')[0].split('?')[0]);
      if (rel === '') continue;
      const abs = path.resolve(root, path.dirname(file), rel);
      if (!fs.existsSync(abs)) add(file, line, 'broken-link', `link target "${target}" does not exist`);
    }
  }
  return errors;
}
