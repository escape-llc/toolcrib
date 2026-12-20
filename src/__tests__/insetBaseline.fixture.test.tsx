/**
 * #1308 step 6, the baseline (commit 1 of the step 6 tests): checks that the frozen fixture
 * `fixtures/insetPre1308s6.json` is a usable oracle for T83, and that the reader that produced it is right.
 *
 * Sources outside the code:
 *  - the fixture: captured by the generator at 40235f6, before any step 6 change (see its header);
 *  - CSS Custom Properties 1 section 3 (`var()` with and without a fallback) and CSS Box 4 (one-to-four value
 *    shorthands, `padding-block` / `padding-inline` pairs), for the reader's unit checks.
 * It passes before and after the change: it checks the oracle, not the new behaviour (T83 does that).
 */
import { describe, it, expect } from 'vitest';
import baseline from './fixtures/insetPre1308s6.json';
import { recordOf, recordsOf, substitute, declarations, rootVariables, type ElementRecord } from './testUtils/insetBaseline';

type Fixture = { source: string; surface: Record<string, ElementRecord[]>; border: Record<string, ElementRecord[]> };
const fixture = baseline as unknown as Fixture;

const el = (style: string): Element => {
  const div = document.createElement('div');
  div.setAttribute('style', style);
  return div;
};

describe('the baseline fixture is a real oracle (no vacuous pass)', () => {
  it('names its source commit', () => {
    expect(fixture.source).toContain('40235f6');
  });

  it('has surface and border cases, each with at least one element', () => {
    for (const mode of ['surface', 'border'] as const) {
      const cases = Object.entries(fixture[mode]);
      expect(cases.length, mode).toBeGreaterThan(20);
      for (const [name, records] of cases) expect(records.length, `${mode} ${name}`).toBeGreaterThan(0);
    }
  });

  it('covers the parts the contract names, in both modes, with and without a direct container', () => {
    const surface = Object.keys(fixture.surface);
    for (const wanted of ['card text', 'card divs', 'card wrapped Card', 'card Card in a VStack', 'sidebar text', 'sidebar Sidebar nav, collapsed', 'sidebar wrapped Card', 'Card.Content paddingMode xs']) {
      expect(surface, wanted).toContain(wanted);
    }
    const border = Object.keys(fixture.border);
    expect(border.some((k) => k.startsWith('plain:card around a Card (direct)'))).toBe(true);
    expect(border.some((k) => k.startsWith('plain:sidebar around a Card (direct)'))).toBe(true);
    expect(border.some((k) => k.startsWith('container:'))).toBe(true);
    expect(border.some((k) => k.startsWith('control:'))).toBe(true);
    expect(border.some((k) => k.startsWith('overlay:'))).toBe(true);
  });

  it('every padding and margin is four sides and nothing is left unresolved', () => {
    for (const mode of ['surface', 'border'] as const) {
      for (const [name, records] of Object.entries(fixture[mode])) {
        for (const r of records) {
          expect(r.padding, `${mode} ${name}`).toHaveLength(4);
          expect(r.margin, `${mode} ${name}`).toHaveLength(4);
          expect(JSON.stringify(r), `${mode} ${name}: an unresolved variable`).not.toContain('VAR_UNSET');
        }
      }
    }
  });

  it('records the padding the contract says a Card part and a sidebar have today (md, scale 1)', () => {
    // Card.Content: 2.5 x 3 unit-space (0.5rem) per side pair = 1.25rem 1.5rem; the sidebar 2 x 1.5 = 1rem 0.75rem, 16rem wide.
    const card = fixture.surface['card text'].find((r) => r.padding[0] !== '0');
    expect(card?.padding).toEqual(['1.25', '1.5', '1.25', '1.5']);
    const side = fixture.surface['sidebar text'].find((r) => r.tag === 'aside');
    expect(side?.padding).toEqual(['1', '0.75', '1', '0.75']);
    expect(side?.width).toBe('16');
  });

  it('no baseline element carries a part marker or a row marker (they are new)', () => {
    for (const mode of ['surface', 'border'] as const) {
      for (const records of Object.values(fixture[mode])) {
        for (const r of records) {
          expect(Object.keys(r.attrs).filter((a) => a === 'data-ai-inset' || a === 'data-ai-row')).toEqual([]);
        }
      }
    }
  });
});

describe('the reader resolves what a browser resolves', () => {
  const vars = { '--a': '2px', '--b': 'var(--a)', '--c': '3px 4px' };

  it('substitute: a set variable wins over its fallback, an unset one takes it, nesting resolves', () => {
    expect(substitute('var(--a)', vars)).toBe('2px');
    expect(substitute('var(--a, 9px)', vars)).toBe('2px');
    expect(substitute('var(--zz, 9px)', vars)).toBe('9px');
    expect(substitute('var(--zz, var(--a))', vars)).toBe('2px');
    expect(substitute('var(--b)', vars)).toBe('2px');
    expect(substitute('calc(var(--zz, calc(1px + 2px)) * 2)', vars)).toBe('calc(calc(1px + 2px) * 2)');
  });

  it('declarations splits outside parentheses', () => {
    expect(declarations('a: 1; b: calc(1px; 2px); c: var(--x, 3)')).toEqual([['a', '1'], ['b', 'calc(1px; 2px)'], ['c', 'var(--x, 3)']]);
  });

  it.each([
    ['padding: 1px', ['1', '1', '1', '1']],
    ['padding: 1px 2px', ['1', '2', '1', '2']],
    ['padding: 1px 2px 3px', ['1', '2', '3', '2']],
    ['padding: 1px 2px 3px 4px', ['1', '2', '3', '4']],
    ['padding-block: 1px 2px; padding-inline: 3px', ['1', '3', '2', '3']],
    ['padding-block: 1px; padding-inline: 3px 4px', ['1', '4', '1', '3']],
    ['padding: 9px; padding-inline: 3px', ['9', '3', '9', '3']],
    ['padding-inline: 3px; padding: 9px', ['9', '9', '9', '9']],
    ['padding-top: 5px', ['5', '0', '0', '0']],
  ])('padding sides of "%s"', (style, expected) => {
    expect(recordOf(el(style), {}).padding).toEqual(expected);
  });

  it('a value that reads a variable is the variable\'s value, wherever the variable is set', () => {
    const parent = el('--ai-surface-pad-inline: 7px');
    const child = el('padding-inline: var(--ai-surface-pad-inline, 5px)');
    parent.appendChild(child);
    expect(recordOf(child, {}).padding).toEqual(['0', '7', '0', '7']);
    expect(recordOf(el('padding-inline: var(--ai-surface-pad-inline, 5px)'), {}).padding).toEqual(['0', '5', '0', '5']);
  });

  it('rem and px are read as numbers and calc() is evaluated', () => {
    expect(recordOf(el('padding: calc(var(--k) * 2)'), { '--k': '0.5rem' }).padding).toEqual(['1', '1', '1', '1']);
    expect(recordOf(el('padding: 0 0.75rem'), {}).padding).toEqual(['0', '0.75', '0', '0.75']);
  });

  it('reads data-ai-* attributes only, and the width, margin and display', () => {
    const d = el('display: flex; margin: 0 auto; width: calc(10px + 2 * 3px)');
    d.setAttribute('data-ai-domain', 'surface-1');
    d.setAttribute('data-other', 'x');
    expect(recordOf(d, {})).toMatchObject({ display: 'flex', margin: ['0', 'auto', '0', 'auto'], width: '16', attrs: { 'data-ai-domain': 'surface-1' } });
    expect(Object.keys(recordOf(d, {}).attrs)).toEqual(['data-ai-domain']);
  });

  it('the readers throw on an empty parse instead of passing', () => {
    expect(() => recordsOf(document.createElement('div'), {})).toThrow(/no element/);
  });

  it('the root sheet parses to a full variable map that holds the scale and the sidebar width', () => {
    const all = rootVariables();
    expect(Object.keys(all).length).toBeGreaterThan(200);
    expect(all['--ai-unit-space']).toBeTypeOf('string');
    expect(all['--ai-appshell-sidebar-width']).toBeTypeOf('string');
  });
});
