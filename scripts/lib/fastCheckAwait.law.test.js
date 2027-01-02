// LAWS.md X43 (issue #1345): every call of fast-check's `assert`, `sample`,
// `statistics` or `check` in the test suite is awaited or returned, and so is
// every call of a function that contains one. fast-check v5's runners are all
// async: a floating `fc.assert` lets its test finish before the run settles, so
// a failing property surfaces (at best) as a run-level unhandled rejection.
//
// Oracle: the fast-check v5 migration guide ("Always await `assert`", "Changes
// on `sample`") plus the arbiter's rulings R2 to R5 on #1345:
//  - The chain of awaiting ends at the runner's nearest enclosing function when
//    that is a test or hook callback (`it`, `test`, `.each` forms, `beforeAll`,
//    `beforeEach`, `afterAll`, `afterEach`) or the predicate of `fc.property` /
//    `fc.asyncProperty`.
//  - Any other enclosing function that holds a runner is a helper: it, and then
//    every call of it, must be awaited or returned, recursively. Helpers
//    defined in `src/__tests__/testUtils/` are checked in every file.
//  - "Awaited or returned" means the call is the direct operand of `await` or
//    `return` (or the concise body of an arrow). `void`, `.then()`, a bare
//    statement, an unawaited variable, or a non-test callback all fail.
//  - A predicate that awaits must be built with `fc.asyncProperty`: on 4.x a
//    `fc.property` predicate that returns a Promise passes without awaiting it.
//
// The scan throws when it finds no file that imports fast-check, so it cannot
// pass vacuously. TypeScript is reached through the `scripts/lib/ts.js` facade.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from './ts.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const K = ts.SyntaxKind;
const RUNNERS = new Set(['assert', 'sample', 'statistics', 'check']);
const TEST_ROOTS = new Set(['it', 'test', 'beforeAll', 'beforeEach', 'afterAll', 'afterEach']);
const FUNCTION_KINDS = new Set([K.FunctionDeclaration, K.FunctionExpression, K.ArrowFunction, K.MethodDeclaration]);

function walkFiles(dir, accept, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, accept, out);
    else if (accept(full)) out.push(full);
  }
  return out;
}

const posix = (p) => p.split(path.sep).join('/');
const CODE = /\.(?:[cm]?[jt]s|tsx|jsx)$/;

function candidateFiles() {
  const inTests = walkFiles(path.join(ROOT, 'src', '__tests__'), (f) => CODE.test(f));
  const inScripts = walkFiles(path.join(ROOT, 'scripts'), (f) => /\.test\.[cm]?js$/.test(f));
  return [...inTests, ...inScripts];
}

function walk(node, visit) {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
}

function parse(file, text) {
  const kind = /\.tsx$/.test(file) ? ts.ScriptKind.TSX : /\.jsx$/.test(file) ? ts.ScriptKind.JSX : /\.[cm]?js$/.test(file) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
}

function isFunction(n) {
  return FUNCTION_KINDS.has(n.kind);
}

function nearestFunction(node) {
  for (let p = node.parent; p; p = p.parent) if (isFunction(p)) return p;
  return null;
}

function hasAsyncModifier(fn) {
  let found = false;
  ts.forEachChild(fn, (c) => {
    if (c.kind === K.AsyncKeyword) found = true;
  });
  return found;
}

/** The root identifier name of a callee such as `it`, `it.each(rows)` or `test.skip.each(rows)`. */
function calleeRoot(expr) {
  let e = expr;
  for (;;) {
    if (e.kind === K.CallExpression || e.kind === K.PropertyAccessExpression || e.kind === K.ParenthesizedExpression) e = e.expression;
    else if (e.kind === K.NonNullExpression) e = e.expression;
    else break;
  }
  return e.kind === K.Identifier ? e.text : null;
}

/** 'test' for a test or hook callback, 'predicate' / 'asyncPredicate' for an fc property body, else null. */
function callbackRole(fn) {
  const call = fn.parent;
  if (!call || call.kind !== K.CallExpression) return null;
  if (![...call.arguments].includes(fn)) return null;
  const callee = call.expression;
  if (callee.kind === K.PropertyAccessExpression && callee.name.text === 'property') return 'predicate';
  if (callee.kind === K.PropertyAccessExpression && callee.name.text === 'asyncProperty') return 'asyncPredicate';
  if (callee.kind === K.Identifier && callee.text === 'property') return 'predicate';
  if (callee.kind === K.Identifier && callee.text === 'asyncProperty') return 'asyncPredicate';
  const root = calleeRoot(callee);
  if (root && TEST_ROOTS.has(root)) return 'test';
  return null;
}

/** The name a function is bound to: `function f`, `const f = () =>`, or null. */
function functionName(fn) {
  if ((fn.kind === K.FunctionDeclaration || fn.kind === K.MethodDeclaration) && fn.name) return fn.name.text;
  const p = fn.parent;
  if (p && p.kind === K.VariableDeclaration && p.name.kind === K.Identifier) return p.name.text;
  return null;
}

function isAwaitedOrReturned(call) {
  let child = call;
  let p = call.parent;
  while (p && p.kind === K.ParenthesizedExpression) {
    child = p;
    p = p.parent;
  }
  if (!p) return false;
  if (p.kind === K.AwaitExpression || p.kind === K.ReturnStatement) return true;
  if (p.kind === K.ArrowFunction && p.body === child) return true;
  return false;
}

function lineOf(text, pos) {
  let i = pos;
  for (;;) {
    const rest = text.slice(i);
    const m = /^(?:\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)/.exec(rest);
    if (!m) break;
    i += m[0].length;
  }
  return text.slice(0, i).split('\n').length;
}

function analyse() {
  const files = [];
  for (const file of candidateFiles()) {
    const text = readFileSync(file, 'utf8');
    // Sound prefilter: a file can hold a runner only by importing 'fast-check', and can call a helper that wraps one
    // only by importing a module whose path names testUtils (helpers live there), so other files are never parsed.
    if (!text.includes('fast-check') && !text.includes('testUtils')) continue;
    const sf = parse(file, text);
    // One walk per file: every later pass works from this list of call expressions.
    const calls = [];
    walk(sf, (n) => {
      if (n.kind === K.CallExpression) calls.push(n);
    });
    files.push({ file, text, sf, calls });
  }

  // Which files import fast-check, and under which local names.
  const fcFiles = [];
  for (const f of files) {
    if (!f.sf) continue;
    const namespaces = new Set();
    const named = new Set();
    for (const st of f.sf.statements) {
      if (st.kind !== K.ImportDeclaration || st.moduleSpecifier.text !== 'fast-check') continue;
      const clause = st.importClause;
      if (!clause) continue;
      if (clause.name) namespaces.add(clause.name.text);
      const b = clause.namedBindings;
      if (b && b.kind === K.NamespaceImport) namespaces.add(b.name.text);
      if (b && b.kind === K.NamedImports) {
        for (const el of b.elements) {
          const imported = (el.propertyName ?? el.name).text;
          if (RUNNERS.has(imported)) named.add(el.name.text);
        }
      }
    }
    if (namespaces.size === 0 && named.size === 0) continue;
    f.namespaces = namespaces;
    f.named = named;
    fcFiles.push(f);
  }
  if (fcFiles.length < 1) throw new Error('X43 scan found zero files that import fast-check: vacuous scan refused.');

  const isRunnerCall = (f, n) => {
    if (n.kind !== K.CallExpression) return false;
    const c = n.expression;
    if (c.kind === K.PropertyAccessExpression && c.expression.kind === K.Identifier && f.namespaces.has(c.expression.text) && RUNNERS.has(c.name.text)) return true;
    return c.kind === K.Identifier && f.named.has(c.text);
  };

  // Helper discovery: functions (outside test callbacks and predicates) that hold a runner or a helper call.
  const localHelpers = new Map(); // file -> Set(name)
  const globalHelpers = new Set(); // names exported from testUtils
  for (const f of fcFiles) localHelpers.set(f.file, new Set());
  const inTestUtils = (file) => posix(file).includes('/src/__tests__/testUtils/');
  const isHelperCall = (f, n) => {
    if (n.kind !== K.CallExpression || n.expression.kind !== K.Identifier) return false;
    const name = n.expression.text;
    return localHelpers.get(f.file)?.has(name) || globalHelpers.has(name);
  };

  // Every file calls global helpers, so the call scan covers all files that import fast-check or a testUtils module.
  let changed = true;
  while (changed) {
    changed = false;
    for (const f of files) {
      if (!f.sf) continue;
      const isFc = !!f.namespaces;
      if (!isFc && globalHelpers.size === 0) continue;
      if (!localHelpers.has(f.file)) localHelpers.set(f.file, new Set());
      for (const n of f.calls) {
        const runner = isFc && isRunnerCall(f, n);
        if (!runner && !isHelperCall(f, n)) continue;
        const fn = nearestFunction(n);
        if (!fn || callbackRole(fn)) continue;
        const name = functionName(fn);
        if (!name) continue;
        const set = localHelpers.get(f.file);
        if (!set.has(name)) {
          set.add(name);
          changed = true;
        }
        if (inTestUtils(f.file) && !globalHelpers.has(name)) {
          globalHelpers.add(name);
          changed = true;
        }
      }
    }
  }

  const violations = [];
  const report = (f, n, why) => violations.push(`${posix(path.relative(ROOT, f.file))}:${lineOf(f.text, n.pos)} ${why}`);
  for (const f of files) {
    if (!f.sf) continue;
    const isFc = !!f.namespaces;
    for (const n of f.calls) {
      const runner = isFc && isRunnerCall(f, n);
      const helper = isHelperCall(f, n);
      if (runner || helper) {
        const label = runner ? `${n.expression.getText?.() ?? 'fc runner'}` : n.expression.text;
        const what = runner ? `floating fast-check runner` : `floating call of async helper ${label}`;
        if (!isAwaitedOrReturned(n)) report(f, n, what);
        const fn = nearestFunction(n);
        if (fn && !callbackRole(fn) && !functionName(fn)) report(f, n, `${runner ? 'runner' : 'helper call'} inside a callback that is not a test, hook or property predicate`);
      }
      if (isFc && n.expression.kind === K.PropertyAccessExpression && f.namespaces.has(n.expression.expression.text ?? '') && n.expression.name.text === 'property') {
        for (const arg of n.arguments) {
          if (!isFunction(arg)) continue;
          let awaits = hasAsyncModifier(arg);
          walk(arg.body, (m) => {
            if (m.kind === K.AwaitExpression && nearestFunction(m) === arg) awaits = true;
          });
          if (awaits) report(f, arg, 'async predicate passed to fc.property (use fc.asyncProperty)');
        }
      }
    }
  }
  return { fcFiles, violations };
}

describe('X43: fast-check runners are awaited or returned', () => {
  it('X43 every fc.assert / fc.sample / fc.statistics / fc.check call and every async helper call is awaited or returned', () => {
    const { fcFiles, violations } = analyse();
    expect(fcFiles.length).toBeGreaterThan(0);
    expect(violations, `${violations.length} floating fast-check call(s):\n${violations.join('\n')}`).toEqual([]);
  });
});
