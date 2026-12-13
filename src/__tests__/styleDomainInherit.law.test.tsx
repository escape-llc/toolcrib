/**
 * #1303 amendment 3, law T80 (style domain): a `StyleDomainProvider` whose `subtheme` is omitted or `undefined`
 * leaves the outer domain's subtheme in force; a defined `subtheme` replaces it. There is no way to clear an outer
 * subtheme. Source: owner ruling on #1303 (meaning domains say what content is, so they follow it).
 *
 * Exhaustive over every chain of two and three providers, each level omitted, `undefined` or one of the four
 * subthemes. Oracle: the last defined value in the chain, outermost first.
 */
import type { ReactElement, ReactNode } from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { StyleDomainProvider, useStyleDomain } from '../theme/StyleDomainContext';
import { type SubthemeName } from '../theme/subtheme';
import { Button } from '../components/Form/FormComponents';

const SUBTHEMES: SubthemeName[] = ['error', 'success', 'warning', 'info'];
type Level = 'omitted' | SubthemeName | undefined;
const LEVELS: Level[] = ['omitted', undefined, ...SUBTHEMES];

const chainsOf = (depth: number): Level[][] =>
  depth === 0 ? [[]] : chainsOf(depth - 1).flatMap((c) => LEVELS.map((l) => [...c, l]));

const expected = (chain: Level[]): SubthemeName | undefined =>
  chain.reduce<SubthemeName | undefined>((held, l) => (l === 'omitted' || l === undefined ? held : l), undefined);

const nest = (chain: Level[], leaf: ReactNode): ReactElement =>
  chain.reduceRight<ReactElement>(
    (inner, l) =>
      l === 'omitted' ? (
        <StyleDomainProvider>{inner}</StyleDomainProvider>
      ) : (
        <StyleDomainProvider subtheme={l}>{inner}</StyleDomainProvider>
      ),
    <>{leaf}</>,
  );

const show = (chain: Level[]) => chain.map((l) => (l === undefined ? 'undefined' : l)).join(' > ');

const Reader = () => <output>{useStyleDomain()?.subtheme ?? 'none'}</output>;

/** What a user sees: the inline style of a Button under the chain. */
const look = (chain: Level[]): { style: string | null; read: string | null } => {
  const { container, unmount } = render(
    nest(chain, (
      <>
        <Button>x</Button>
        <Reader />
      </>
    )),
  );
  const found = { style: container.querySelector('button')!.getAttribute('style'), read: container.querySelector('output')!.textContent };
  unmount();
  return found;
};

describe('T80: an omitted or undefined subtheme inherits, a defined one replaces', () => {
  const styleFor = new Map<SubthemeName | undefined, string | null>(
    [undefined, ...SUBTHEMES].map((s) => [s, look(s ? [s] : []).style]),
  );

  it('control: each subtheme, and none, gives a Button a different look', () => {
    expect(new Set(styleFor.values()).size).toBe(SUBTHEMES.length + 1);
  });

  it.each([2, 3])('every chain of %i providers', (depth) => {
    const chains = chainsOf(depth);
    expect(chains).toHaveLength(LEVELS.length ** depth);
    const failures = chains.flatMap((chain) => {
      const want = expected(chain);
      const got = look(chain);
      return got.read === (want ?? 'none') && got.style === styleFor.get(want)
        ? []
        : [`${show(chain)}: subtheme in force "${got.read}", want "${want ?? 'none'}"`];
    });
    expect(failures.length, failures.slice(0, 8).join('\n')).toBe(0);
  });
});
