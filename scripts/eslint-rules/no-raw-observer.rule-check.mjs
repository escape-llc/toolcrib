// Table-driven tests for ../../eslint-rules/no-raw-observer.js (issue #1273,
// law X34), using ESLint's RuleTester. Parsed with espree only.
//
// X34: the rule reports iff the node matches contract A1; every form A2 lists
// as a non-report stays silent. Oracle: the ESTree spec shapes and the owner
// rulings on #1273 (A1/A2/A3, R7). Messages are asserted by the replacement
// they name (A3), never by exact wording.
//
// Contract ambiguity reported to the arbiter: A1(a) says "optional chaining
// counts", but `new win?.X()` is a syntax error, and `new (win?.X)()` has a
// ChainExpression callee in ESTree. Neither is tested here; the optional-chain
// case that is testable is A1(b) `win?.addEventListener('resize', f)`.

import { RuleTester } from 'eslint';
import { noRawObserver } from '../../eslint-rules/no-raw-observer.js';

const ruleTester = new RuleTester({
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

// One message per kind (A3); each names its own replacement and none names
// another kind's, so a single shared message would fail.
const only = (name, others) => new RegExp(`^(?!.*(?:${others.join('|')}))(?=.*${name})`, 's');
const resizeMsg = only('useAdaptiveSize', ['useInView', 'useMutationObserver', 'useViewportSize']);
const mutationMsg = only('useMutationObserver', ['useInView', 'useAdaptiveSize', 'useViewportSize']);
const intersectionMsg = only('useInView', ['useMutationObserver', 'useAdaptiveSize', 'useViewportSize']);
// The resize-listener kind names the hook and says CSS first (A3).
const listenerMsg = /^(?=.*useViewportSize)(?=.*\bCSS\b)(?!.*(?:useInView|useMutationObserver|useAdaptiveSize))/is;
// Every message says how to mark a justified exception: a disable comment (A3).
const disableMsg = /disable/i;

const valid = [
  // --- A2: other *Observer names ------------------------------------------
  'new PerformanceObserver(cb);',
  'new window.PerformanceObserver(cb);',
  'new ReportingObserver(cb);',
  'new FooObserver(cb);',
  'new ResizeObserverPolyfill(cb);',
  'new MyResizeObserver(cb);',
  // --- A2: computed members ------------------------------------------------
  "new win['ResizeObserver'](cb);",
  "new win['MutationObserver'](cb);",
  "new win['IntersectionObserver'](cb);",
  "el['addEventListener']('resize', f);",
  "window['onresize'] = f;",
  // --- A2: any other event name --------------------------------------------
  "el.addEventListener('scroll', f);",
  "window.addEventListener('click', f);",
  "window.addEventListener('Resize', f);",
  "window.addEventListener('resized', f);",
  "window.addEventListener('orientationchange', f);",
  "addEventListener('keydown', f);",
  // --- A2: dynamic event name, template literal with expressions -----------
  'el.addEventListener(name, f);',
  "el.addEventListener(kind + 'ize', f);",
  'el.addEventListener(`res${x}`, f);',
  "el.addEventListener(`${'resize'}`, f);",
  'el.addEventListener(`${x}`, f);',
  // --- A2: not a call with a first-argument string --------------------------
  'el.addEventListener();',
  'el.addEventListener(1, f);',
  "window.removeEventListener('resize', f);",
  "el.addEventListener?.removeEventListener('resize', f);",
  // --- A2: a call that isn't `new` -----------------------------------------
  'ResizeObserver(cb);',
  'window.ResizeObserver(cb);',
  'MutationObserver(cb);',
  'IntersectionObserver(cb);',
  // --- A2: references that never construct ----------------------------------
  'const R = window.ResizeObserver;',
  "if (typeof ResizeObserver !== 'undefined') {}",
  "const ok = 'ResizeObserver' in window;",
  'const o = { ResizeObserver: 1, MutationObserver: 2, IntersectionObserver: 3 };',
  // --- A2: aliased constructor (known, accepted gap) -------------------------
  'const O = win.ResizeObserver; new O(cb);',
  'const O = ResizeObserver; const o = new O(cb);',
  // --- A1(c) edge: only a non-computed member on the left side --------------
  'onresize = f;',
  'const onresize = f;',
  'window.onscroll = f;',
  'window.onresized = f;',
  'const x = window.onresize;',
  'const o = { onresize: f };',
  // --- unrelated code ---------------------------------------------------------
  'const a = 1;',
  "const el = <div id=\"resize\" />;",
];

const invalid = [
  // --- A1(a): a new observer, bare identifier --------------------------------
  { code: 'new ResizeObserver(cb);', errors: [{ message: resizeMsg }] },
  { code: 'new MutationObserver(cb);', errors: [{ message: mutationMsg }] },
  { code: 'new IntersectionObserver(cb);', errors: [{ message: intersectionMsg }] },
  { code: 'const ro = new ResizeObserver();', errors: [{ message: resizeMsg }] },
  { code: 'const ro = new ResizeObserver;', errors: [{ message: resizeMsg }] },
  // --- A1(a): member callee, any object ---------------------------------------
  { code: 'new window.ResizeObserver(cb);', errors: [{ message: resizeMsg }] },
  { code: 'new globalThis.MutationObserver(cb);', errors: [{ message: mutationMsg }] },
  { code: 'new win.IntersectionObserver(cb);', errors: [{ message: intersectionMsg }] },
  { code: 'new this.win.ResizeObserver(cb);', errors: [{ message: resizeMsg }] },
  { code: 'new (getWin().MutationObserver)(cb);', errors: [{ message: mutationMsg }] },
  { code: 'new (window.IntersectionObserver)(cb);', errors: [{ message: intersectionMsg }] },
  // --- A1(a): in context --------------------------------------------------------
  {
    code: 'useEffect(() => { const ro = new ResizeObserver(() => {}); ro.observe(el); return () => ro.disconnect(); }, []);',
    errors: [{ message: resizeMsg }],
  },
  { code: 'class A { m() { this.io = new IntersectionObserver(cb, { rootMargin: "10px" }); } }', errors: [{ message: intersectionMsg }] },
  // --- A1(a): one report per construction ----------------------------------------
  {
    code: 'new ResizeObserver(a); new MutationObserver(b); new IntersectionObserver(c);',
    errors: [{ message: resizeMsg }, { message: mutationMsg }, { message: intersectionMsg }],
  },
  // --- A1(b): resize listener, member callee --------------------------------------
  { code: "window.addEventListener('resize', f);", errors: [{ message: listenerMsg }] },
  { code: 'window.addEventListener("resize", f);', errors: [{ message: listenerMsg }] },
  { code: "el.addEventListener('resize', f);", errors: [{ message: listenerMsg }] },
  { code: "this.win.addEventListener('resize', f);", errors: [{ message: listenerMsg }] },
  { code: "window.addEventListener('resize', f, { passive: true });", errors: [{ message: listenerMsg }] },
  { code: "window.addEventListener('resize');", errors: [{ message: listenerMsg }] },
  // --- A1(b): optional chaining ------------------------------------------------------
  { code: "win?.addEventListener('resize', f);", errors: [{ message: listenerMsg }] },
  { code: "a?.b.addEventListener('resize', f);", errors: [{ message: listenerMsg }] },
  { code: "win.addEventListener?.('resize', f);", errors: [{ message: listenerMsg }] },
  // --- A1(b): bare addEventListener --------------------------------------------------
  { code: "addEventListener('resize', f);", errors: [{ message: listenerMsg }] },
  { code: 'addEventListener("resize", f);', errors: [{ message: listenerMsg }] },
  // --- A1(b): template literal without expressions --------------------------------------
  { code: 'window.addEventListener(`resize`, f);', errors: [{ message: listenerMsg }] },
  { code: 'addEventListener(`resize`, f);', errors: [{ message: listenerMsg }] },
  { code: 'win?.addEventListener(`resize`, f);', errors: [{ message: listenerMsg }] },
  // --- A1(b): in context ---------------------------------------------------------------------
  {
    code: "useEffect(() => { window.addEventListener('resize', onResize); return () => window.removeEventListener('resize', onResize); }, []);",
    errors: [{ message: listenerMsg }],
  },
  // --- A1(c): an onresize assignment ----------------------------------------------------------
  { code: 'window.onresize = f;', errors: [{ message: listenerMsg }] },
  { code: 'el.onresize = null;', errors: [{ message: listenerMsg }] },
  { code: 'this.win.onresize = () => {};', errors: [{ message: listenerMsg }] },
  { code: 'globalThis.onresize = f;', errors: [{ message: listenerMsg }] },
  // --- mixed: each form reports once ------------------------------------------------------------
  {
    code: "new ResizeObserver(a); window.addEventListener('resize', f); window.onresize = g;",
    errors: [{ message: resizeMsg }, { message: listenerMsg }, { message: listenerMsg }],
  },
];

// A3: every message says how to mark a justified exception. Asserted once per
// kind, on the same fixtures, in a second run (a RuleTester message may be a
// single regex; the kind regexes above already pin the replacement).
const exceptionRun = [
  'new ResizeObserver(cb);',
  'new MutationObserver(cb);',
  'new IntersectionObserver(cb);',
  "window.addEventListener('resize', f);",
  'window.onresize = f;',
].map((code) => ({ code, errors: [{ message: disableMsg }] }));

ruleTester.run('no-raw-observer', noRawObserver, { valid, invalid });
ruleTester.run('no-raw-observer (A3: exception hint)', noRawObserver, { valid: [], invalid: exceptionRun });

console.log('no-raw-observer.rule-check: all assertions passed');
