/**
 * LAWS.md T98 (the fold laws for the inset domain).
 * #1308 step 6, the fold laws for the inset offer (contract item 5) and the portal rule (item 4, T86).
 *
 * Contract: `JointState` gains `inset: 'none' | 'offered'`; the generators are `insetPart` (sets `offered`) and
 * `container`, `overlay` and `region` (reset it to `none`); the Sidebar is a container and a part on one element,
 * so it takes a combined step (read the offer, then offer its own); `PortalBoundary` gets a `FRESH` rule and a
 * witness for the new domain.
 *
 * Sources: the contract text above; the harness laws of `fold.ts` (identity, associativity, action) checked by
 * `testUtils/foldLaws.ts`; for the path law, a reference model written from the definition (the offer is what the
 * last offering-or-resetting step left).
 *
 * API designed here: `jointGenerators.insetPart()`, `jointGenerators.insetContainer(options?)` (the combined step:
 * a container that also offers its own inset), `PORTAL_DOMAINS.inset` / `PORTAL_RULES.inset` with state
 * `'none' | 'offered'`. `card` is a container for this purpose (the Card root resets the offer; its Content offers).
 * The offer is read by CSS, not by the fold (a wrapped container still sees `offered`: see T85), so the fold has
 * no "absorbed" output.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { jointDomain, jointGenerators, type JointState, type JointStep, type SurfaceState } from '../theme/surfaceDomain';
import { run } from '../theme/fold';
import { PORTAL_DOMAINS, PORTAL_RULES, boundaryStamp, crossBoundary, rootStates, witnessOf } from '../theme/portalBoundary';
import { checkFoldLaws } from './testUtils/foldLaws';

const cfg = { seed: 20261215, numRuns: 300 } as const;

type Inset = 'none' | 'offered';
type Gens = typeof jointGenerators & { insetPart?: () => JointStep; insetContainer?: (o?: object) => JointStep };
const gens = jointGenerators as Gens;
const need = <T,>(v: T | undefined, what: string): T => {
  if (v === undefined) throw new Error(`jointGenerators.${what} does not exist`);
  return v;
};
const insetPart = () => need(gens.insetPart, 'insetPart')();
const insetContainer = (o?: object) => need(gens.insetContainer, 'insetContainer')(o);
const insetOf = (s: JointState): Inset | undefined => (s as unknown as { inset?: Inset }).inset;

const arbSeparation = fc.constantFrom('border' as const, 'surface' as const);
const arbSubtheme = fc.option(fc.constantFrom('error' as const, 'success' as const, 'warning' as const, 'info' as const), { nil: undefined });
const arbSurface: fc.Arbitrary<SurfaceState> = fc.record({ separation: arbSeparation, depth: fc.integer({ min: 0, max: 8 }), bordered: fc.boolean(), keepFirst: fc.boolean() });
const arbInset = fc.constantFrom<Inset>('none', 'offered');
const arbJoint: fc.Arbitrary<JointState> = fc
  .record({ subtheme: arbSubtheme, surface: arbSurface, inset: arbInset })
  .map((s) => s as unknown as JointState);
const arbOptions = fc.record({ container: fc.boolean(), explicitBorder: fc.boolean(), drawsBorder: fc.boolean() }, { requiredKeys: [] });

/** The steps that exist before step 6, and the new ones when they exist (their absence is a failure of its own test). */
const old: Array<fc.Arbitrary<JointStep>> = [
  arbSubtheme.map(jointGenerators.styleDomain),
  fc.option(arbSeparation, { nil: undefined }).map(jointGenerators.region),
  arbOptions.map(jointGenerators.container),
  arbSubtheme.map(jointGenerators.card),
  fc.constant(jointGenerators.overlay()),
];
const added: Array<fc.Arbitrary<JointStep>> = [
  ...(gens.insetPart ? [fc.constant(gens.insetPart())] : []),
  ...(gens.insetContainer ? [arbOptions.map((o) => gens.insetContainer!(o))] : []),
];
const arbStep = fc.oneof(...old, ...added);

describe('item 5: the state and the generators exist', () => {
  it('JointState has an inset, `none` at the root, in both separations', () => {
    for (const separation of ['border', 'surface'] as const) expect(insetOf(jointDomain(separation).root), separation).toBe('none');
  });
  it('insetPart and the combined step are generators', () => {
    expect(typeof gens.insetPart).toBe('function');
    expect(typeof gens.insetContainer).toBe('function');
  });
});

describe('item 5: insetPart sets the offer and touches nothing else', () => {
  it('for every state: inset is offered, subtheme and surface are unchanged', async () => {
    await fc.assert(
      fc.property(arbJoint, (s) => {
        const next = insetPart()(s);
        expect(insetOf(next)).toBe('offered');
        expect(next.subtheme).toBe(s.subtheme);
        expect(next.surface).toEqual(s.surface);
      }),
      cfg,
    );
  });
});

describe('item 5: container, card, overlay and region reset the offer; a style domain leaves it', () => {
  it('container(options), card(subtheme), overlay() and region(separation) leave inset `none`, from either offer', async () => {
    await fc.assert(
      fc.property(arbJoint, arbOptions, arbSubtheme, fc.option(arbSeparation, { nil: undefined }), (s, o, sub, sep) => {
        expect(insetOf(jointGenerators.container(o)(s)), 'container').toBe('none');
        expect(insetOf(jointGenerators.card(sub)(s)), 'card').toBe('none');
        expect(insetOf(jointGenerators.overlay()(s)), 'overlay').toBe('none');
        expect(insetOf(jointGenerators.region(sep)(s)), 'region').toBe('none');
      }),
      cfg,
    );
  });

  it('the surface, subtheme parts of these steps are what they were before step 6 (the offer is a third factor)', async () => {
    await fc.assert(
      fc.property(arbJoint, arbOptions, (s, o) => {
        const { inset: _i, ...rest } = jointGenerators.container(o)(s) as JointState & { inset?: Inset };
        const before = jointGenerators.container(o)({ ...s, inset: 'none' } as unknown as JointState) as JointState & { inset?: Inset };
        expect({ ...rest }).toEqual({ subtheme: before.subtheme, surface: before.surface });
      }),
      cfg,
    );
  });

  it('a style domain keeps the offer', async () => {
    await fc.assert(
      fc.property(arbJoint, arbSubtheme, (s, sub) => {
        expect(insetOf(jointGenerators.styleDomain(sub)(s))).toBe(insetOf(s));
      }),
      cfg,
    );
  });
});

describe('item 5: the Sidebar is a container and a part on one element (the combined step)', () => {
  it('it steps like a container and then offers its own inset: the element is not wrongly a non-part', async () => {
    await fc.assert(
      fc.property(arbJoint, arbOptions, (s, o) => {
        const combined = insetContainer(o)(s);
        expect(insetOf(combined)).toBe('offered');
        expect(combined).toEqual(insetPart()(jointGenerators.container(o)(s)));
      }),
      cfg,
    );
  });

  it('it does not reset the offer it makes itself (container alone would), and it does not depend on the offer it reads', async () => {
    await fc.assert(
      fc.property(arbJoint, arbOptions, (s, o) => {
        const asNone = { ...s, inset: 'none' } as unknown as JointState;
        const asOffered = { ...s, inset: 'offered' } as unknown as JointState;
        expect(insetContainer(o)(asNone)).toEqual(insetContainer(o)(asOffered));
        expect(insetOf(jointGenerators.container(o)(asOffered))).toBe('none');
      }),
      cfg,
    );
  });
});

describe('item 5: the joint fold with the offer obeys the harness laws', () => {
  checkFoldLaws(jointDomain('surface'), arbJoint, arbStep, { eqM: null });
  checkFoldLaws(jointDomain('border'), arbJoint, arbStep, { eqM: null });

  it('along any path the offer is `offered` exactly when the last offering-or-resetting step offered', async () => {
    const OFFERING = [(sub: unknown) => sub];
    void OFFERING;
    type Tag = 'offer' | 'reset' | 'keep';
    const tagged: fc.Arbitrary<[JointStep, Tag]> = fc.oneof(
      arbSubtheme.map((s): [JointStep, Tag] => [jointGenerators.styleDomain(s), 'keep']),
      fc.option(arbSeparation, { nil: undefined }).map((s): [JointStep, Tag] => [jointGenerators.region(s), 'reset']),
      arbOptions.map((o): [JointStep, Tag] => [jointGenerators.container(o), 'reset']),
      arbSubtheme.map((s): [JointStep, Tag] => [jointGenerators.card(s), 'reset']),
      fc.constant<[JointStep, Tag]>([jointGenerators.overlay(), 'reset']),
      fc.constant<[JointStep, Tag]>([insetPart(), 'offer']),
      arbOptions.map((o): [JointStep, Tag] => [insetContainer(o), 'offer']),
    );
    await fc.assert(
      fc.property(fc.array(tagged, { maxLength: 12 }), arbSeparation, (path, separation) => {
        const domain = jointDomain(separation);
        const final = run(domain, path.map(([step]) => step));
        const decisive = [...path].reverse().find(([, tag]) => tag !== 'keep');
        expect(insetOf(final)).toBe(decisive?.[1] === 'offer' ? 'offered' : 'none');
      }),
      cfg,
    );
  });
});

describe('item 4, T86: a portaled overlay never absorbs (the boundary rule and witness for the inset domain)', () => {
  const rules = PORTAL_RULES as unknown as Record<string, { kind: string }>;
  const domains = PORTAL_DOMAINS as unknown as Record<string, { root: () => Inset; witness: (s: Inset) => { attrs: object; vars: object } } | undefined>;
  const states = (inset: Inset) => ({ ...rootStates(), inset }) as unknown as ReturnType<typeof rootStates>;

  it('there is an inset domain with a root of `none` and the rule FRESH', () => {
    expect(domains.inset, 'PORTAL_DOMAINS.inset').toBeDefined();
    expect(domains.inset!.root()).toBe('none');
    expect(rules.inset, 'PORTAL_RULES.inset').toEqual({ kind: 'fresh' });
    expect((rootStates() as unknown as { inset?: Inset }).inset).toBe('none');
  });

  it('crossing a boundary from an offering part gives `none`, whatever the other domains hold', () => {
    const crossed = crossBoundary(PORTAL_RULES, states('offered')) as unknown as { inset?: Inset };
    expect(crossed.inset).toBe('none');
    expect((crossBoundary(PORTAL_RULES, states('none')) as unknown as { inset?: Inset }).inset).toBe('none');
  });

  it('the witness stamps nothing (a part marker comes only from the part itself) and the boundary stamp carries no inset attribute or variable', () => {
    for (const inset of ['none', 'offered'] as const) {
      const w = witnessOf(states(inset));
      const stamp = boundaryStamp(states(inset));
      for (const part of [w, stamp]) {
        expect(Object.keys(part.attrs).filter((k) => /inset/.test(k)), inset).toEqual([]);
        expect(Object.keys(part.vars).filter((k) => /surface-(inset|pad|gain)/.test(k)), inset).toEqual([]);
      }
    }
    expect(domains.inset!.witness('offered')).toEqual({ attrs: {}, vars: {} });
  });
});
