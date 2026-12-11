// Checker for design/ docs and contributing/KITS.md (issue #1258). Pure module: reads from
// `root`, returns errors, no process exit. The CLI is scripts/check-design-refs.js.
//
//   checkDesignDocs({ root, files, github }) -> Array<{ file, line, rule, message }>
//
// Synchronous without `github`. With `github = async (kind, number) => boolean`
// (kinds 'issue', 'pr', 'comment') it returns a Promise and also checks that
// every well-formed issue:/pr: reference exists.

import fs from 'node:fs';
import path from 'node:path';

const LAWS_FILE = 'contributing/LAWS.md';
const KITS_FILE = 'contributing/KITS.md';

const SECTION_TITLES = {
  S: 'Scope',
  P: 'Parts',
  F: 'Flow',
  L: 'Laws',
  K: 'Kits',
  D: 'Decisions',
  Q: 'Questions',
};

const TEMPORAL_RE = /\b(previously|was renamed|no longer|used to|formerly|legacy|old name|now|as-built)\b/i;
const DATE_RE = /\b\d{4}-\d{2}-\d{2}\b/;
// Built from two pieces so this file does not match the private-refs guard.
const PRIVATE_RE = new RegExp('\\.' + 'plans/');
const SPAN_RE = /`([^`\n]+)`/g;
const REF_RE = /^([a-z][a-z0-9-]*):(.*)$/s;
const POSITIVE_INT = /^[1-9]\d*$/;

function readText(root, rel) {
  try {
    return fs.readFileSync(path.join(root, ...rel.split('/')), 'utf-8');
  } catch {
    return null;
  }
}

function splitLines(text) {
  return text.split(/\r?\n/);
}

/** Yields { text, line, inFence } for each line, tracking ``` fences. */
function scanLines(text) {
  const out = [];
  let fence = false;
  splitLines(text).forEach((raw, i) => {
    const isFence = /^\s*```/.test(raw);
    if (isFence) {
      fence = !fence;
      out.push({ text: raw, line: i + 1, code: true });
    } else {
      out.push({ text: raw, line: i + 1, code: fence });
    }
  });
  return out;
}

/** First-column values of the data rows (rows after a `|---|` separator). */
function tableRows(text) {
  const rows = [];
  let inData = false;
  splitLines(text).forEach((raw, i) => {
    if (!raw.trimStart().startsWith('|')) {
      inData = false;
      return;
    }
    if (/^\s*\|[\s|:-]*-[\s|:-]*$/.test(raw)) {
      inData = true;
      return;
    }
    if (!inData) return;
    const cell = raw.split('|')[1];
    rows.push({ id: (cell ?? '').trim(), line: i + 1 });
  });
  return rows;
}

function headingsOf(text) {
  const set = new Set();
  for (const l of scanLines(text)) {
    if (l.code) continue;
    const m = /^#{1,6}\s+(.+?)\s*$/.exec(l.text);
    if (m) set.add(m[1]);
  }
  return set;
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function declaresSymbol(source, name) {
  const n = escapeRegExp(name);
  const decl = new RegExp(
    `^\\s*(?:export\\s+(?:default\\s+)?)?(?:declare\\s+)?(?:abstract\\s+)?(?:async\\s+)?(?:function\\*?|const|let|var|class|interface|type|enum)\\s+${n}(?![\\w$])`,
    'm',
  );
  if (decl.test(source)) return true;
  const named = new RegExp(`^\\s*export\\s*(?:type\\s*)?\\{[^}]*(?<![\\w$])${n}(?![\\w$])[^}]*\\}`, 'm');
  return named.test(source);
}

function loadManifest(root) {
  const text = readText(root, 'ai-docs/component-manifest.json');
  if (text == null) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

/** Section IDs (letters and numbers) a design doc's `## X. Title` headings declare. */
function sectionIds(text) {
  const ids = new Set();
  for (const l of scanLines(text)) {
    if (l.code) continue;
    const m = /^## ([A-Z]|\d+)\./.exec(l.text);
    if (m) ids.add(m[1]);
  }
  return ids;
}

export function checkDesignDocs({ root, files, github }) {
  const tracked = new Set(files);
  const errors = [];
  const pending = [];
  const add = (file, line, rule, message) => errors.push({ file, line, rule, message });

  const docs = [];
  for (const f of tracked) {
    const m = /^design\/DD-(\d+)-[^/]+\.md$/.exec(f);
    if (m) docs.push({ file: f, number: parseInt(m[1], 10) });
  }
  docs.sort((a, b) => a.number - b.number || a.file.localeCompare(b.file));
  for (const d of docs) {
    d.text = readText(root, d.file) ?? '';
    d.sections = sectionIds(d.text);
  }

  const lawsText = readText(root, LAWS_FILE);
  const kitsText = readText(root, KITS_FILE);
  const lawIds = new Set(lawsText ? tableRows(lawsText).map((r) => r.id) : []);
  const kitRows = kitsText ? tableRows(kitsText) : [];
  const kitSlugs = new Set(kitRows.map((r) => r.id));
  // `agents:` resolves against a heading in AGENTS.md or in any contributing/*.md topic file.
  const agentHeadings = new Set();
  for (const f of ['AGENTS.md', ...[...tracked].filter((t) => /^contributing\/[^/]+\.md$/.test(t))]) {
    const text = readText(root, f);
    if (text) for (const h of headingsOf(text)) agentHeadings.add(h);
  }
  const manifest = loadManifest(root);
  const tokens = new Set(manifest.themeSystem?.cssVariables ?? []);
  const components = new Set((manifest.components ?? []).map((c) => c.name));
  const events = new Set((manifest.eventBus?.channels ?? []).map((c) => c.name));
  const docByNumber = new Map(docs.map((d) => [d.number, d]));

  function resolveRef(file, line, scheme, rest, span) {
    const bad = (why) => add(file, line, 'unresolved-ref', `\`${span}\`: ${why}`);
    switch (scheme) {
      case 'law':
        if (!lawIds.has(rest)) bad(`no such row in ${LAWS_FILE}`);
        return;
      case 'file': {
        const m = /^([^#]+)(?:#(.+))?$/.exec(rest);
        if (!m || !tracked.has(m[1])) return bad('not a tracked file');
        if (m[2] !== undefined) {
          const src = readText(root, m[1]);
          if (src == null || !/^[A-Za-z_$][\w$]*$/.test(m[2]) || !declaresSymbol(src, m[2])) {
            return bad(`${m[1]} does not declare "${m[2]}"`);
          }
        }
        return;
      }
      case 'token':
        if (!tokens.has(rest)) bad('not in the manifest themeSystem.cssVariables');
        return;
      case 'component':
        if (!components.has(rest)) bad('not a manifest component');
        return;
      case 'event':
        if (!events.has(rest)) bad('not a manifest event channel');
        return;
      case 'dd': {
        const m = /^(\d+)(?:#(.+))?$/.exec(rest);
        const doc = m && docByNumber.get(parseInt(m[1], 10));
        if (!doc) return bad('no such design doc');
        if (m[2] !== undefined && !doc.sections.has(m[2])) bad(`${doc.file} has no section "${m[2]}"`);
        return;
      }
      case 'kit':
        if (!kitSlugs.has(rest)) bad(`no such slug in ${KITS_FILE}`);
        return;
      case 'agents':
        if (!agentHeadings.has(rest)) bad('no such heading in AGENTS.md or contributing/*.md');
        return;
      case 'issue': {
        const m = /^([^#]*)(?:#(.*))?$/.exec(rest);
        if (!POSITIVE_INT.test(m[1]) || (m[2] !== undefined && !POSITIVE_INT.test(m[2]))) {
          return bad('expected issue:N or issue:N#M with positive integers');
        }
        if (m[2] !== undefined) pending.push({ kind: 'comment', number: Number(m[2]), file, line, span });
        else pending.push({ kind: 'issue', number: Number(m[1]), file, line, span });
        return;
      }
      case 'pr':
        if (!POSITIVE_INT.test(rest)) return bad('expected pr:N with a positive integer');
        pending.push({ kind: 'pr', number: Number(rest), file, line, span });
        return;
      default:
        add(file, line, 'unknown-scheme', `\`${span}\`: unknown reference scheme "${scheme}"`);
    }
  }

  function checkRefs(file, text) {
    for (const l of scanLines(text)) {
      if (l.code) continue;
      for (const m of l.text.matchAll(SPAN_RE)) {
        const r = REF_RE.exec(m[1]);
        if (r) resolveRef(file, l.line, r[1], r[2], m[1]);
      }
    }
  }

  function checkPrivate(file, text) {
    splitLines(text).forEach((raw, i) => {
      if (PRIVATE_RE.test(raw)) add(file, i + 1, 'private-ref', 'mentions the private plans folder');
    });
  }

  // Document numbering.
  for (let i = 0; i < docs.length; i++) {
    if (docs[i].number !== i + 1) {
      add(docs[i].file, 1, 'doc-gap', `document numbers must run 1..n with no gaps; expected DD-${String(i + 1).padStart(4, '0')}`);
      break;
    }
  }

  for (const d of docs) {
    checkPrivate(d.file, d.text);
    checkRefs(d.file, d.text);

    // Sections.
    const seenLetters = new Set();
    const numbers = [];
    for (const l of scanLines(d.text)) {
      if (l.code || !l.text.startsWith('## ')) continue;
      const head = l.text.trimEnd();
      const letter = /^## ([A-Z])\. (.+)$/.exec(head);
      const num = /^## (\d+)\. (.+)$/.exec(head);
      if (letter) {
        const [, id, title] = letter;
        if (SECTION_TITLES[id] !== title) {
          add(d.file, l.line, 'section-heading', `"${head}": letter sections are ${Object.entries(SECTION_TITLES).map(([k, v]) => `${k}. ${v}`).join(', ')}`);
        } else if (seenLetters.has(id)) {
          add(d.file, l.line, 'section-heading', `section ${id} appears more than once`);
        } else {
          seenLetters.add(id);
        }
      } else if (num) {
        numbers.push({ n: parseInt(num[1], 10), line: l.line });
      } else {
        add(d.file, l.line, 'section-heading', `"${head}": a section is "## X. Title" (S P F L K D Q) or "## N. Title"`);
      }
    }
    for (let i = 0; i < numbers.length; i++) {
      if (numbers[i].n !== i + 1) {
        add(d.file, numbers[i].line, 'section-gap', `numbered sections must run 1..n with no gaps; expected ${i + 1}`);
        break;
      }
    }

    // Temporal words and dates, outside code.
    for (const l of scanLines(d.text)) {
      if (l.code) continue;
      const bare = l.text.replace(SPAN_RE, (s) => ' '.repeat(s.length));
      const t = TEMPORAL_RE.exec(bare);
      if (t) add(d.file, l.line, 'temporal', `temporal word "${t[1]}": describe the system in the present tense`);
      if (DATE_RE.test(bare)) add(d.file, l.line, 'date', 'dates do not belong in a design doc');
    }
  }

  if (kitsText != null) {
    checkPrivate(KITS_FILE, kitsText);
    checkRefs(KITS_FILE, kitsText);
    const seen = new Set();
    for (const r of kitRows) {
      if (seen.has(r.id)) add(KITS_FILE, r.line, 'kit-duplicate', `slug "${r.id}" appears more than once`);
      seen.add(r.id);
    }
  }

  if (!github) return errors;

  return (async () => {
    const cache = new Map();
    const lookup = (kind, number) => {
      const key = `${kind}:${number}`;
      if (!cache.has(key)) cache.set(key, Promise.resolve(github(kind, number)));
      return cache.get(key);
    };
    await Promise.all(
      pending.map(async (p) => {
        p.ok = await lookup(p.kind, p.number);
      }),
    );
    for (const p of pending) {
      if (!p.ok) add(p.file, p.line, 'unresolved-ref', `\`${p.span}\`: GitHub has no such ${p.kind}`);
    }
    return errors;
  })();
}
