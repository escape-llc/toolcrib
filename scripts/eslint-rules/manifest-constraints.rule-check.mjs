// Table-driven tests for ../../eslint-rules/manifest-constraints.js
// (issue #1014, rulings 2 and 3 in the "Proposal and rulings" comment),
// using ESLint's RuleTester under espree + JSX.
//
// Most cases inject a small manifest through the `{ manifest }` option so the
// expected answers do not depend on the generated one. A few cases use the
// real default (../ai-docs/component-manifest.json, read relative to the rule
// file), and one covers the missing-manifest report.

import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint, RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { manifestConstraints } from '../../eslint-rules/manifest-constraints.js';

const tester = new RuleTester({
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

const manifest = {
  components: [
    { name: 'Modal', slots: ['Header', 'Body', 'Footer', 'CloseButton'] },
    { name: 'Card', slots: ['Header', 'Content', 'Actions'] },
    { name: 'Popup', slots: ['Trigger'] },
    { name: 'UIGroup', slots: [] },
    { name: 'Form', slots: [] },
    { name: 'Splitter', slots: [], constraintRules: [{ kind: 'children', count: 2 }] },
    { name: 'Button', slots: [] },
  ],
};
const opt = [{ manifest }];
// Ruling B: a slot a component declares `unbound` is placed anywhere.
const tabStrip = { name: 'TabStrip', slots: ['Panel', 'Tab'] };
const splitter = { name: 'Splitter', slots: ['Panel'] };
const unboundOpt = [{ manifest: { components: [splitter, { ...tabStrip, constraintRules: [{ kind: 'unbound', slots: ['Panel'] }] }] } }];
const plainTabOpt = [{ manifest: { components: [splitter, tabStrip] } }];

// Ruling 2: the message names the slot's own component and the ancestor.
const wrongParent = (slotName, ancestor) => ({
  message: new RegExp(`^(?=[\\s\\S]*${slotName.replace('.', '\\.')})(?=[\\s\\S]*${ancestor})`),
});
// Ruling 3: the message names the component and the required count.
const wrongCount = (name, count) => ({
  message: new RegExp(`^(?=[\\s\\S]*${name})(?=[\\s\\S]*\\b${count}\\b)`),
});

tester.run('manifest-constraints', manifestConstraints, {
  valid: [
    // --- slot placement (ruling 2) ---------------------------------------
    { options: opt, code: '<Card><Card.Header /></Card>' },
    { options: opt, code: '<Modal><Modal.Header /><Modal.Body>x</Modal.Body></Modal>' },
    // A host element between the slot and its parent does not change the parent.
    { options: opt, code: '<Card><div><Card.Header /></div></Card>' },
    // A fragment between them does not either.
    { options: opt, code: '<Card><><Card.Header /></></Card>' },
    // Modal.Body counts as Modal for its descendants.
    { options: opt, code: '<Modal><Modal.Body><Modal.Footer /></Modal.Body></Modal>' },
    // An unknown custom component between slot and nearest manifest ancestor: skip.
    { options: opt, code: '<Modal><MyWrapper><Card.Header /></MyWrapper></Modal>' },
    { options: opt, code: '<Card><Custom.Thing><Modal.Body /></Custom.Thing></Card>' },
    // No manifest ancestor at all: skip.
    { options: opt, code: '<Card.Header />' },
    { options: opt, code: '<div><Card.Header /></div>' },
    { options: opt, code: '<MyWrapper><Card.Header /></MyWrapper>' },
    // A slot name the component does not declare is not this rule's business.
    { options: opt, code: '<Modal><Card.Unknown /></Modal>' },
    // Not a manifest component at all.
    { options: opt, code: '<Modal><Other.Header /></Modal>' },
    // A nested manifest component resets the nearest ancestor.
    { options: opt, code: '<Modal><Modal.Body><Card><Card.Header /></Card></Modal.Body></Modal>' },
    // Attribute values and expression containers are walked: correct parent is fine.
    { options: opt, code: '<Card header={<Card.Header />} />' },
    { options: opt, code: '<Modal>{cond && <Modal.Footer />}</Modal>' },
    // Ruling A: a component with no slots is transparent; keep walking up.
    { options: opt, code: '<Modal.Footer><UIGroup><Modal.CloseButton /></UIGroup></Modal.Footer>' },
    { options: opt, code: '<Card><Form><Card.Actions /></Form></Card>' },
    // No slot-bearing ancestor at all (Button is transparent): skip.
    { options: opt, code: '<Button><Popup.Trigger /></Button>' },
    // Ruling B: unbound slot placed inside another component's slot.
    { options: unboundOpt, code: '<Splitter.Panel><TabStrip.Panel /></Splitter.Panel>' },
    // Aliases are out of scope.
    { options: opt, code: 'const H = Card.Header; <Modal><H /></Modal>' },

    // --- child count (ruling 3) ------------------------------------------
    { options: opt, code: '<Splitter><A /><B /></Splitter>' },
    // Element and text children both count.
    { options: opt, code: '<Splitter><A />text</Splitter>' },
    { options: opt, code: '<Splitter>left<B /></Splitter>' },
    // Whitespace-only text between children is ignored.
    { options: opt, code: '<Splitter>\n  <A />\n  <B />\n</Splitter>' },
    // An expression container makes the count non-literal: skip.
    { options: opt, code: '<Splitter>{children}</Splitter>' },
    { options: opt, code: '<Splitter><A />{rest}<B /><C /></Splitter>' },
    { options: opt, code: '<Splitter>{items.map((i) => <A key={i} />)}</Splitter>' },
    // A JSX spread child is also non-literal.
    // A component with no children rule is never counted.
    { options: opt, code: '<Button />' },
    { options: opt, code: '<Button>a</Button>' },
    { options: opt, code: '<Card><A /><B /><C /></Card>' },
    // Other-named elements are not counted.
    { options: opt, code: '<Panel><A /></Panel>' },

    // --- real default manifest -------------------------------------------
    { code: '<Modal><Modal.Body /></Modal>' },
    { code: '<Card><Card.Header /></Card>' },
    { code: '<Splitter><A /><B /></Splitter>' },
    { code: '<Card.Header />' },
  ],
  invalid: [
    // --- slot placement (ruling 2) ---------------------------------------
    {
      options: opt,
      code: '<Modal><Card.Header /></Modal>',
      errors: [wrongParent('Card.Header', 'Modal')],
    },
    {
      options: opt,
      code: '<Card><Modal.Body /></Card>',
      errors: [wrongParent('Modal.Body', 'Card')],
    },
    // Through a host element.
    {
      options: opt,
      code: '<Modal><div><Card.Header /></div></Modal>',
      errors: [wrongParent('Card.Header', 'Modal')],
    },
    // Through a fragment.
    {
      options: opt,
      code: '<Modal><><Card.Header /></></Modal>',
      errors: [wrongParent('Card.Header', 'Modal')],
    },
    // Nearest manifest ancestor is a slot of another component (Modal.Body counts as Modal).
    {
      options: opt,
      code: '<Modal><Modal.Body><Card.Header /></Modal.Body></Modal>',
      errors: [wrongParent('Card.Header', 'Modal')],
    },
    // Nearest wins even when a farther ancestor matches.
    {
      options: opt,
      code: '<Card><Modal><Card.Header /></Modal></Card>',
      errors: [wrongParent('Card.Header', 'Modal')],
    },
    // A slot placed inside an attribute value is walked.
    {
      options: opt,
      code: '<Modal title={<Card.Header />} />',
      errors: [wrongParent('Card.Header', 'Modal')],
    },
    // Inside an expression container.
    {
      options: opt,
      code: '<Modal>{cond && <Card.Header />}</Modal>',
      errors: [wrongParent('Card.Header', 'Modal')],
    },
    // Two misplaced slots, two reports.
    {
      options: opt,
      code: '<Modal><Card.Header /><Card.Content /></Modal>',
      errors: [wrongParent('Card.Header', 'Modal'), wrongParent('Card.Content', 'Modal')],
    },

    // --- child count (ruling 3) ------------------------------------------
    { options: opt, code: '<Splitter><A /></Splitter>', errors: [wrongCount('Splitter', 2)] },
    { options: opt, code: '<Splitter><A /><B /><C /></Splitter>', errors: [wrongCount('Splitter', 2)] },
    // Ruling A: Button is transparent, so the nearest slot-bearing ancestor is Modal.
    {
      options: opt,
      code: '<Modal><Button><Card.Header /></Button></Modal>',
      errors: [wrongParent('Card.Header', 'Modal')],
    },
    // Ruling B: without the unbound rule the same placement is reported.
    {
      options: plainTabOpt,
      code: '<Splitter.Panel><TabStrip.Panel /></Splitter.Panel>',
      errors: [wrongParent('TabStrip.Panel', 'Splitter')],
    },
    // Self-closing has 0 children.
    { options: opt, code: '<Splitter />', errors: [wrongCount('Splitter', 2)] },
    // Empty and whitespace-only bodies are 0 children.
    { options: opt, code: '<Splitter></Splitter>', errors: [wrongCount('Splitter', 2)] },
    { options: opt, code: '<Splitter>\n  \n</Splitter>', errors: [wrongCount('Splitter', 2)] },
    // Non-whitespace text counts as a child.
    { options: opt, code: '<Splitter>text</Splitter>', errors: [wrongCount('Splitter', 2)] },
    { options: opt, code: '<Splitter><A />a<B /></Splitter>', errors: [wrongCount('Splitter', 2)] },
    // Whitespace text beside one element still leaves 1.
    { options: opt, code: '<Splitter>\n  <A />\n</Splitter>', errors: [wrongCount('Splitter', 2)] },
    // Count rule is generic over N.
    {
      options: [{ manifest: { components: [{ name: 'Trio', slots: [], constraintRules: [{ kind: 'children', count: 3 }] }] } }],
      code: '<Trio><A /><B /></Trio>',
      errors: [wrongCount('Trio', 3)],
    },
    // Nested: each literal element is checked on its own.
    {
      options: opt,
      code: '<Splitter><Splitter><A /></Splitter><B /></Splitter>',
      errors: [wrongCount('Splitter', 2)],
    },

    // --- real default manifest -------------------------------------------
    { code: '<Modal><Card.Header /></Modal>', errors: [wrongParent('Card.Header', 'Modal')] },
    { code: '<Splitter><A /></Splitter>', errors: [wrongCount('Splitter', 2)] },

    // --- missing manifest: reports once at the program node, naming the path -
    {
      options: [{ manifestPath: 'nonexistent-dir/no-such-manifest-1014.json' }],
      code: '<Modal><Card.Header /></Modal>',
      errors: [{ message: /no-such-manifest-1014\.json/, line: 1, column: 1 }],
    },
    {
      options: [{ manifestPath: 'nonexistent-dir/no-such-manifest-1014.json' }],
      code: 'const x = 1;',
      errors: [{ message: /no-such-manifest-1014\.json/, line: 1, column: 1 }],
    },
  ],
});

// A JSX spread child needs the TypeScript parser (espree cannot parse it).
const tsTester = new RuleTester({
  languageOptions: {
    parser: tseslint.parser,
    ecmaVersion: 2022,
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});
tsTester.run('manifest-constraints (typescript-eslint)', manifestConstraints, {
  valid: [{ options: opt, code: '<Splitter><A />{...rest}</Splitter>' }],
  invalid: [],
});

// Ruling C: zero findings over the real demo tree with the real manifest.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const eslint = new ESLint({
  cwd: root,
  overrideConfigFile: true,
  overrideConfig: [
    {
      files: ['**/*.tsx'],
      languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
      plugins: { toolcrib: { rules: { 'manifest-constraints': manifestConstraints } } },
      rules: { 'toolcrib/manifest-constraints': 'error' },
    },
  ],
});
const results = await eslint.lintFiles(['demo/**/*.tsx']);
assert.ok(results.length > 0, 'demo/**/*.tsx matched no files');
const offenders = results.flatMap((r) =>
  r.messages
    .filter((m) => m.ruleId === 'toolcrib/manifest-constraints' || m.fatal)
    .map((m) => ({ file: path.relative(root, r.filePath), line: m.line, message: m.message }))
);
assert.equal(
  offenders.length,
  0,
  `manifest-constraints reported ${offenders.length} finding(s) over demo/; first: ` +
    `${offenders[0]?.file}:${offenders[0]?.line} ${offenders[0]?.message}`
);

console.log('manifest-constraints.rule-check: all assertions passed');
