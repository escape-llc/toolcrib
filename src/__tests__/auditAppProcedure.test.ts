import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './testUtils/ladderScan';

// Issue #1015, arbiter ruling (latest comment): the generated ai-docs/AUDIT_APP.md procedure gains
// (1) a first step running `toolcrib doctor`, (2) a mechanism rule, (3) a ranked-report requirement.
// Expectations come from that ruling, not from the generator or template. Assertions allow several
// wordings per requirement so the implementer can phrase it freely.
const ROOT = REPO_ROOT;
const md = fs.readFileSync(path.join(ROOT, 'ai-docs/AUDIT_APP.md'), 'utf-8');

// The text of the "## Procedure" section (up to the next heading or the table).
function procedureText(): string {
  const m = md.match(/^## Procedure\s*$/m);
  expect(m, 'AUDIT_APP.md has a "## Procedure" heading').not.toBeNull();
  const rest = md.slice(m!.index! + m![0].length);
  const end = rest.search(/^(## |\|)/m);
  return end === -1 ? rest : rest.slice(0, end);
}

// Numbered steps ("1. ...") with their continuation lines folded in.
function steps(proc: string): string[] {
  const out: string[] = [];
  for (const line of proc.split(/\r?\n/)) {
    if (/^\s*\d+\.\s/.test(line)) out.push(line);
    else if (out.length && line.trim() !== '') out[out.length - 1] += ' ' + line.trim();
  }
  return out;
}

describe('AUDIT_APP.md procedure (#1015 ruling point 1: toolcrib doctor first)', () => {
  it('the first numbered step runs `toolcrib doctor`', () => {
    const s = steps(procedureText());
    expect(s.length).toBeGreaterThan(1);
    expect(s[0]).toMatch(/toolcrib doctor/);
  });

  it('no earlier step precedes doctor, and the lint step comes after it', () => {
    const proc = procedureText();
    const doctor = proc.search(/toolcrib doctor/);
    const lint = proc.search(/npm run lint|oxlint|lint rules?/i);
    expect(doctor).toBeGreaterThanOrEqual(0);
    expect(lint).toBeGreaterThanOrEqual(0);
    expect(doctor).toBeLessThan(lint);
  });

  it('says to carry doctor findings (drift, version, advisories, unwired lint rules) into the report', () => {
    const first = steps(procedureText())[0] ?? '';
    expect(first).toMatch(/\b(carry|carried|include|included|add|fold|copy|bring|feed|report)\b/i);
    expect(first).toMatch(/\breport\b/i);
    expect(first).toMatch(/drift/i);
    expect(first).toMatch(/version/i);
    expect(first).toMatch(/advisor(y|ies)/i);
    expect(first).toMatch(/lint/i);
  });
});

describe('AUDIT_APP.md procedure (#1015 ruling point 2: mechanism rule)', () => {
  const proc = () => procedureText();

  it('requires confirming in the code why the mechanism actually operates there', () => {
    expect(proc()).toMatch(/\b(confirm|verify|establish|prove|check)\b[^.\n]*\bmechanism\b|\bmechanism\b[^.\n]*\b(confirm|verify|operates?|applies|holds)\b/i);
    expect(proc()).toMatch(/\bin the code\b|\bin the (app'?s? )?source\b|\bby reading\b|\bread the (code|source|surrounding)\b/i);
  });

  it('requires naming the concrete failure the current code causes', () => {
    expect(proc()).toMatch(/\bconcrete\b[^.\n]*\b(failure|bug|defect|problem|harm|consequence)\b|\bname\b[^.\n]*\bfailure\b/i);
  });

  it('says to drop a finding that cannot be confirmed, and that a matching code shape alone is not a finding', () => {
    expect(proc()).toMatch(/\b(drop|discard|omit|remove|exclude|do not report|don't report|not a finding)\b[^.\n]*\b(confirm|unconfirmed|cannot|can't|unable|not)\b|\b(cannot|can't|unable to)\b[^.\n]*\bconfirm\w*\b[^.\n]*\b(drop|discard|omit|remove|exclude|not report)/i);
    expect(proc()).toMatch(/\b(shape|pattern|match|grep)\b[^.\n]*\b(alone|by itself|is not|isn't|not enough|insufficient)\b|\b(alone|by itself)\b[^.\n]*\b(not|isn't)\b[^.\n]*\bfinding\b/i);
  });

  it('applies the rule to non-lint rows, i.e. does not exempt only everything', () => {
    // Same sentence/line as the mechanism-confirmation requirement.
    expect(proc()).toMatch(/(non-lint|not (covered|answered) by (a )?lint|other than (the )?lint|every other row|other rows|rows? (not|without) (covered|marked))[^\n]*\b(mechanism|confirm\w*)\b|\b(mechanism|confirm\w*)\b[^\n]*(non-lint|not (covered|answered) by (a )?lint|other than (the )?lint|every other row|other rows|rows? (not|without) (covered|marked))/i);
  });
});

describe('AUDIT_APP.md procedure (#1015 ruling point 3: one ranked report)', () => {
  const proc = () => procedureText();

  it('asks for one ranked report', () => {
    expect(proc()).toMatch(/\b(one|single|a)\b[^.\n]*\b(ranked|prioriti[sz]ed|ordered)\b[^.\n]*\breport\b|\breport\b[^.\n]*\b(ranked|prioriti[sz]ed|ordered by)\b|\brank(ed)?\b/i);
  });

  it('each finding carries file:line', () => {
    // The pre-existing "file and line locations" wording must not satisfy this.
    expect(proc()).toMatch(/file:line|path:line|`[\w./-]+:\d+`/i);
  });

  it('each finding names the toolcrib component or mechanism to use instead', () => {
    expect(proc()).toMatch(/\b(component|mechanism)\b[^.\n]*\b(use instead|instead|replac\w+|to use)\b|\b(instead|replacement)\b[^.\n]*\b(component|mechanism)\b/i);
  });

  it('each finding states the concrete failure', () => {
    expect(proc()).toMatch(/\bconcrete failure\b|\bfailure\b[^.\n]*\b(finding|each)\b|\b(each|every) finding\b[^.\n]*\bfailure\b/i);
  });

  it('hands fixes to REFACTOR_APP.md', () => {
    expect(proc()).toMatch(/REFACTOR_APP\.md/);
    expect(proc()).toMatch(/\b(fix|fixes|refactor|change|hand|pass|send|use)\b[^.\n]*REFACTOR_APP\.md|REFACTOR_APP\.md[^.\n]*\b(fix|fixes|apply|change)\b/i);
  });
});
