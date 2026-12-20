#!/usr/bin/env node
// Prints the process-metadata report (issue #1324) over records collected as JSONL.
// Reads --in, or stdin without it. Writes one JSON object to stdout and no file; no network.
//
// Usage:
//   node scripts/metadata-report.js [--in <file.jsonl>]

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { report } from './lib/metadataReport.js';

export const USAGE = `Usage: node scripts/metadata-report.js [--in <file.jsonl>]

  --in  JSONL file written by collect-metadata.js (default: stdin)
`;

/** One record per non-blank line; throws naming the physical 1-based line that is not a JSON object. */
export function parseJsonl(text) {
  const records = [];
  text.replace(/^\uFEFF/, '').split('\n').forEach((line, i) => {
    if (line.trim() === '') return;
    let value;
    try {
      value = JSON.parse(line);
    } catch (e) {
      throw new Error(`line ${i + 1}: not valid JSON`, { cause: e });
    }
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`line ${i + 1}: not a JSON object`);
    }
    records.push(value);
  });
  return records;
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function main(argv) {
  let values;
  try {
    ({ values } = parseArgs({ args: argv, options: { in: { type: 'string' } }, strict: true, allowPositionals: false }));
  } catch (e) {
    process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n${USAGE}`);
    return 2;
  }
  let records;
  try {
    records = parseJsonl(values.in === undefined ? await readStdin() : readFileSync(values.in, 'utf8'));
  } catch (e) {
    process.stderr.write(`read failed: ${e instanceof Error ? e.message : String(e)}\n`);
    return 1;
  }
  process.stdout.write(`${JSON.stringify(report(records), null, 2)}\n`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
