import { lastOrReset, type Domain, type LastOrReset } from '../../theme/fold';

/**
 * A position domain as a fold (#1307): the state is `Option<P>` (`null` is none), the contribution monoid is
 * `Option<Option<P>>` (`keep` is the identity, `set` a position, `reset` clears). `reset` is what an overlay
 * portal, a `<Card>` and a `<Grid>` contribute: where content is no longer in the position, whatever was set
 * above is gone. It is a right zero of `concat` (it absorbs the outer path), and an inner `set` still wins.
 * That zero is the formal difference from a meaning domain (subtheme, surface, contrast), which has none.
 */
export const positionDomain = <P>(): Domain<P | null, LastOrReset<P>> => ({
  monoid: lastOrReset<P>(),
  root: null,
  act: (s, m) => {
    switch (m.kind) {
      case 'keep':
        return s;
      case 'set':
        return m.value;
      case 'reset':
        return null;
    }
  },
});

export const RESET_POSITION = { kind: 'reset' } as const satisfies LastOrReset<never>;
