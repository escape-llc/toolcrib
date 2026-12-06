// Table-driven tests for ../../eslint-rules/manifest-constraints.js
// (issue #1014, rulings 2 and 3 in the "Proposal and rulings" comment),
// using ESLint's RuleTester under espree + JSX.
//
// Most cases inject a small manifest through the `{ manifest }` option so the
// expected answers do not depend on the generated one. A few cases use the
// real default (../ai-docs/component-manifest.json, read relative to the rule
// file), and one covers the missing-manifest report.

import { RuleTester } from 'eslint';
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
    { name: 'Modal', slots: ['Header', 'Body', 'Footer'] },
    { name: 'Card', slots: ['Header', 'Content'] },
    { name: 'Splitter', slots: [], constraintRules: [{ kind: 'children', count: 2 }] },
    { name: 'Button', slots: [] },
  ],
};
const opt = [{ manifest }];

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
    { options: opt, code: '<Splitter><A />{...rest}</Splitter>' },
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
      errors: [{ type: 'Program', message: /no-such-manifest-1014\.json/ }],
    },
    {
      options: [{ manifestPath: 'nonexistent-dir/no-such-manifest-1014.json' }],
      code: 'const x = 1;',
      errors: [{ type: 'Program', message: /no-such-manifest-1014\.json/ }],
    },
  ],
});

console.log('manifest-constraints.rule-check: all assertions passed');
