import { describe, it, expect } from 'vitest';
import { validateStates, validateGuarantees, parseManifestConstraints } from './manifestContracts.js';

// Issue #1014, ruling 1: `@manifestConstraints` may start with machine-readable
// rules, then ` | `, then the human text.
describe('parseManifestConstraints (@manifestConstraints)', () => {
  it('treats plain text as text with no rules', () => {
    expect(parseManifestConstraints('Requires exactly 2 children')).toEqual({ text: 'Requires exactly 2 children', rules: [] });
    expect(parseManifestConstraints('Intended to be rendered once, at the root')).toEqual({
      text: 'Intended to be rendered once, at the root',
      rules: [],
    });
  });

  it('parses a children rule and strips it from the text', () => {
    expect(parseManifestConstraints('children=2 | Requires exactly 2 children')).toEqual({
      text: 'Requires exactly 2 children',
      rules: [{ kind: 'children', count: 2 }],
    });
    expect(parseManifestConstraints('children=12 | Needs a dozen')).toEqual({
      text: 'Needs a dozen',
      rules: [{ kind: 'children', count: 12 }],
    });
  });

  it('keeps a later | inside the human text', () => {
    expect(parseManifestConstraints('children=2 | A | B')).toEqual({ text: 'A | B', rules: [{ kind: 'children', count: 2 }] });
  });

  it('treats a string with | that does not start with key=value as plain text', () => {
    expect(parseManifestConstraints('Use a | b')).toEqual({ text: 'Use a | b', rules: [] });
    expect(parseManifestConstraints('Either X | Y, never both')).toEqual({ text: 'Either X | Y, never both', rules: [] });
  });

  it('throws on an unknown key', () => {
    expect(() => parseManifestConstraints('foo=2 | x')).toThrow(/foo/);
  });

  it('throws on a count that is not a positive integer', () => {
    expect(() => parseManifestConstraints('children=0 | x')).toThrow(/count/i);
    expect(() => parseManifestConstraints('children=two | x')).toThrow(/count/i);
    expect(() => parseManifestConstraints('children=-1 | x')).toThrow(/count/i);
    expect(() => parseManifestConstraints('children=1.5 | x')).toThrow(/count/i);
  });

  it('throws on an empty text part', () => {
    expect(() => parseManifestConstraints('children=2 |')).toThrow(/empty|text/i);
    expect(() => parseManifestConstraints('children=2 |   ')).toThrow(/empty|text/i);
  });

  // Ruling B (amendment): the `unbound` key lists slots placed anywhere.
  it('parses an unbound rule', () => {
    expect(parseManifestConstraints('unbound=Panel | Slots bind by groupId')).toEqual({
      text: 'Slots bind by groupId',
      rules: [{ kind: 'unbound', slots: ['Panel'] }],
    });
  });

  it('parses a comma-separated unbound slot list', () => {
    expect(parseManifestConstraints('unbound=Panel,Tab | t')).toEqual({
      text: 't',
      rules: [{ kind: 'unbound', slots: ['Panel', 'Tab'] }],
    });
  });

  it('parses two keys, in token order', () => {
    expect(parseManifestConstraints('children=2 unbound=Panel | t')).toEqual({
      text: 't',
      rules: [{ kind: 'children', count: 2 }, { kind: 'unbound', slots: ['Panel'] }],
    });
    expect(parseManifestConstraints('unbound=Panel children=2 | t').rules).toEqual([
      { kind: 'unbound', slots: ['Panel'] },
      { kind: 'children', count: 2 },
    ]);
  });

  it('throws on a repeated key', () => {
    expect(() => parseManifestConstraints('children=2 children=3 | t')).toThrow(/repeat|duplicate/i);
    expect(() => parseManifestConstraints('unbound=A unbound=B | t')).toThrow(/repeat|duplicate/i);
  });

  it('throws on an empty or malformed unbound slot list', () => {
    expect(() => parseManifestConstraints('unbound= | t')).toThrow(/empty|slot/i);
    expect(() => parseManifestConstraints('unbound=Panel,,Tab | t')).toThrow(/empty|slot/i);
  });

  it('throws on an unbound slot that is not an identifier', () => {
    expect(() => parseManifestConstraints('unbound=1x | t')).toThrow(/identifier|invalid/i);
  });
});

describe('validateGuarantees (@manifestGuarantees)', () => {
  it('accepts form-contract on a control declaring the states it depends on', () => {
    expect(() => validateGuarantees([
      { name: 'Slider', states: ['default', 'focused', 'disabled', 'invalid'], guarantees: ['form-contract'] },
      { name: 'Card' },
    ])).not.toThrow();
  });

  it('rejects an unknown guarantee', () => {
    expect(() => validateGuarantees([{ name: 'X', guarantees: ['bulletproof'] }])).toThrow(/unknown guarantee 'bulletproof'/);
  });

  it('rejects form-contract without the states it depends on', () => {
    expect(() => validateGuarantees([{ name: 'Toggle', states: ['default'], guarantees: ['form-contract'] }]))
      .toThrow(/'Toggle' claims 'form-contract' but doesn't declare @manifestStates disabled, invalid/);
  });
});

const ownProps = (names) => Object.fromEntries(names.map(n => [n, { type: 'boolean' }]));

describe('validateStates (@manifestStates)', () => {
  it('accepts declared states the props can switch on', () => {
    expect(() => validateStates([
      { name: 'Slider', states: ['default', 'focused', 'disabled', 'invalid'], props: ownProps(['disabled', 'aria-invalid']) },
      { name: 'TimeField', states: ['default', 'disabled'], props: ownProps(['isDisabled']) },
      { name: 'Rating', states: ['default', 'read-only'], props: ownProps(['readOnly']) },
      { name: 'Card' },
    ])).not.toThrow();
  });

  it('rejects an unknown state', () => {
    expect(() => validateStates([{ name: 'X', states: ['default', 'hovered'] }])).toThrow(/unknown state 'hovered'/);
  });

  it('requires default', () => {
    expect(() => validateStates([{ name: 'X', states: ['disabled'], props: ownProps(['disabled']) }])).toThrow(/must include 'default'/);
  });

  it('rejects a state with no prop to switch it on', () => {
    expect(() => validateStates([{ name: 'Toggle', states: ['default', 'read-only'], props: ownProps(['disabled']) }]))
      .toThrow(/'Toggle' declares 'read-only' but has none of the props that switch it on: readOnly, isReadOnly/);
  });

  it('leaves a state an inherited HTML attribute provides to the render-time proof', () => {
    const input = { name: 'Input', states: ['default', 'disabled', 'read-only'], props: ownProps(['size']) };
    Object.defineProperty(input, 'inheritsHtmlAttributes', { value: true, enumerable: false });
    expect(() => validateStates([input])).not.toThrow();
  });
});
