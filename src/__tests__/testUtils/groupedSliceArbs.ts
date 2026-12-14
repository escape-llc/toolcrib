/**
 * Valid-value arbitraries for the groups of every grouped slice (#1307).
 *
 * A group is a sum or a record whose string leaves are closed enums, so an arbitrary derived from the
 * default state (a random string per string leaf) is not a valid group value. The snapshot property
 * tests use these for the slices that have them and derive the rest from `defaultState`. The schema
 * law test asserts every registered grouped slice has an entry, so a new grouped slice cannot be
 * skipped silently.
 *
 * The shared group types (`Spacing`, `Edge`, `Step`) have one arbitrary each, reused by every slice that
 * uses the group: the arbitrary is part of the group's definition as far as the tests go.
 */
import fc from 'fast-check';

const SIZE5 = ['xs', 'sm', 'md', 'lg', 'xl'] as const;
const SIZE3 = ['sm', 'md', 'lg'] as const;

/** The shared `Edge` group: no line, or a solid line of a width (a step or the hairline). */
export const edgeArb: fc.Arbitrary<unknown> = fc.oneof(
  fc.constant({ line: 'none' }),
  fc.record({ line: fc.constant('solid'), width: fc.constantFrom(...SIZE5, 'hairline') }),
);
/** The shared `Spacing` group, with or without `none`. */
export const spacingArb = (none: boolean): fc.Arbitrary<unknown> => fc.record({ step: fc.constantFrom(...(none ? [...SIZE5, 'none'] : SIZE5)) });
/** The shared ladder-step groups (blur, shadow, overlay, recede): a Size3 step, with or without `none`. */
export const step3Arb = (none: boolean): fc.Arbitrary<unknown> => fc.record({ step: fc.constantFrom(...(none ? [...SIZE3, 'none'] : SIZE3)) });

/** The unit groups (`constGroup`) of each grouped slice: they have one value, so no patch of them exists (an absent key). */
export const UNIT_GROUPS: Record<string, readonly string[]> = { drawer: ['motion'], animation: ['loop', 'transitionProperties'] };
/** `keys` without the slice's unit groups: what a snapshot or a patch can name. */
export const withoutUnits = (id: string, keys: string[]): string[] => keys.filter((k) => !(UNIT_GROUPS[id] ?? []).includes(k));

export const GROUP_ARBS: Record<string, Record<string, fc.Arbitrary<unknown>>> = {
  // #1308 step 2, contract A1: `motion` is one record (speed inside the documented [0.5, 2]); `loop` and
  // `transitionProperties` are unit groups.
  animation: {
    motion: fc.record({
      preset: fc.constantFrom('none', 'subtle', 'smooth', 'snappy', 'spring'),
      speed: fc.double({ min: 0.5, max: 2, noNaN: true, noDefaultInfinity: true }),
      enableHoverEffects: fc.boolean(),
      reducedMotion: fc.constantFrom('auto', 'always', 'never'),
      crossFade: fc.boolean(),
    }),
    loop: fc.constant({}),
    transitionProperties: fc.constant({}),
  },
  card: {
    spacing: spacingArb(true),
    headerPaint: fc.record({ paint: fc.constantFrom('none', 'tone') }),
    headerEdge: edgeArb,
  },
  table: {
    density: spacingArb(false),
    rowLines: edgeArb,
    columnLines: edgeArb,
    stripes: fc.record({ on: fc.boolean() }),
  },
  modal: {
    backdrop: step3Arb(true),
    overlay: step3Arb(false),
    recede: step3Arb(true),
  },
  drawer: {
    size: fc.oneof(fc.constant({ fill: true }), fc.record({ fill: fc.constant(false), extent: fc.constantFrom(...SIZE5) })),
    placement: fc.record({ position: fc.constantFrom('right', 'left', 'top', 'bottom') }),
    backdrop: step3Arb(true),
    header: fc.oneof(
      fc.record({ detached: fc.constant(false), margin: fc.constantFrom(...SIZE5, 'none') }),
      fc.record({ detached: fc.constant(true), margin: fc.constantFrom(...SIZE5) }),
    ),
    motion: fc.constant({}),
  },
};
