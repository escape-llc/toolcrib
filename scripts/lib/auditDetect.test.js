import { describe, it, expect } from 'vitest';

// Issue #1178, ruling 1 (detection field). Interface the implementer must
// provide in a NEW pure module, scripts/lib/auditDetect.js (no import.meta.url
// use, so it loads under Vitest like manifestContracts.js):
//
//   renderDetect(detect: string, ruleNames: Iterable<string>): string
//     - `lint:<rule>` with <rule> in ruleNames -> 'Covered by lint rule `<rule>`'
//     - `lint:<rule>` with an unknown rule     -> throws an Error naming the rule
//     - anything else (free text)              -> returned verbatim
//     - empty / non-string / whitespace-only   -> throws
//
//   validateAntiPatternComponents(components, ruleNames): void
//     components are objects shaped like generateComponents() entries:
//     { name, antiPatternAvoid?, antiPatternInstead?, antiPatternDetect? }.
//     Throws an Error naming the component when avoid/instead are present
//     without detect, or when its detect is an unknown `lint:` rule.
import { renderDetect, validateAntiPatternComponents } from './auditDetect.js';

const RULES = ['no-unexplained-zindex', 'no-computed-prop-before-spread'];

describe('renderDetect (@manifestAntiPatternDetect / static detect)', () => {
  it('renders a lint: row naming a real rule as "Covered by lint rule `<rule>`"', () => {
    expect(renderDetect('lint:no-unexplained-zindex', RULES)).toBe('Covered by lint rule `no-unexplained-zindex`');
  });

  it('accepts any iterable of rule names (a Set works)', () => {
    expect(renderDetect('lint:no-computed-prop-before-spread', new Set(RULES))).toBe(
      'Covered by lint rule `no-computed-prop-before-spread`'
    );
  });

  it('fails generation for a lint: row naming an unknown rule, naming the rule', () => {
    expect(() => renderDetect('lint:no-such-rule', RULES)).toThrow(/no-such-rule/);
  });

  it('renders free text verbatim', () => {
    const text = 'Search for `style={{` on toolcrib components and read each match';
    expect(renderDetect(text, RULES)).toBe(text);
  });

  it('does not treat free text that merely mentions lint as a lint: row', () => {
    const text = 'Run a grep for "lint:" comments';
    expect(renderDetect(text, RULES)).toBe(text);
  });

  it('rejects an empty detect string', () => {
    expect(() => renderDetect('', RULES)).toThrow();
    expect(() => renderDetect('   ', RULES)).toThrow();
  });
});

describe('validateAntiPatternComponents', () => {
  it('passes when avoid/instead come with a detect', () => {
    expect(() =>
      validateAntiPatternComponents(
        [{ name: 'Modal', antiPatternAvoid: 'a', antiPatternInstead: 'b', antiPatternDetect: 'grep for x' }],
        RULES
      )
    ).not.toThrow();
  });

  it('ignores components with no anti-pattern tags at all', () => {
    expect(() => validateAntiPatternComponents([{ name: 'Card' }], RULES)).not.toThrow();
  });

  it('fails naming the component when avoid/instead exist without detect', () => {
    expect(() =>
      validateAntiPatternComponents([{ name: 'Tooltip', antiPatternAvoid: 'a', antiPatternInstead: 'b' }], RULES)
    ).toThrow(/Tooltip/);
  });

  it('fails naming the component when its detect names an unknown lint rule', () => {
    expect(() =>
      validateAntiPatternComponents(
        [{ name: 'Popup', antiPatternAvoid: 'a', antiPatternInstead: 'b', antiPatternDetect: 'lint:nope' }],
        RULES
      )
    ).toThrow(/Popup/);
  });
});
