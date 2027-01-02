/**
 * Issue #1273, laws E29 and E30, plus B1/B4/B5 wiring, on the observer manager.
 *
 * Oracles (outside the manager):
 *  - E29 (B2/B3 partition): the W3C Intersection Observer `IntersectionObserverInit` defaults
 *    and constructor steps (number -> list, sort, empty -> [0]; root defaults to the implicit
 *    root; rootMargin defaults to '0px'), with trimming and dedupe as owner/arbiter rulings
 *    R8. `b2Key` in testUtils/mockIntersection.ts is the reference, written from the
 *    definition. Law: two registrations are in the same options set iff their keys are equal,
 *    and registrations share an instance iff their sets are equal.
 *  - E30 (B4 lifecycle): inverse/idempotence as E05. Law: a non-default set's instance exists
 *    exactly while some element still has a registration in that set; it is built on first
 *    need and disconnected when the last one leaves; the default set's instance is built at
 *    the first getObserverManager() call and never disconnected by a removal.
 *  - B5 routing: contract text. API choice made here: the options-set identity on
 *    `element:intersected` is an optional field `intersectionSet` (an opaque string); absent
 *    means the default set.
 *
 * A fresh manager (vi.resetModules) per test, the way observer.test.ts does it.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import * as fc from 'fast-check';
import {
  installMockIO,
  installNoopResizeObserver,
  fire,
  b2Key,
  DEFAULT_KEY,
  type MockIO,
  type Opts,
} from './testUtils/mockIntersection';

type Manager = ReturnType<typeof import('../observer/observerManager').getObserverManager>;

let current: Manager | null = null;

async function fresh(opts: { io?: boolean } = {}) {
  vi.resetModules();
  installNoopResizeObserver();
  // setup.ts installs an inert default IntersectionObserver; `io: false` means the API is absent.
  if (opts.io === false) vi.stubGlobal('IntersectionObserver', undefined);
  const instances = opts.io === false ? [] : installMockIO();
  const mod = await import('../observer/observerManager');
  const { aiBus } = await import('../eventBus/eventBus');
  const manager = mod.getObserverManager();
  current = manager;
  return { instances, manager, aiBus };
}

afterEach(() => {
  current?.destroy();
  current = null;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const div = () => document.createElement('div');

// ------------------------------------------------------------------ E29

describe('E29: registrations share an IntersectionObserver iff their options sets are equal by B2 (partition)', () => {
  const root1 = div();
  const root2 = div();
  const margin = fc.constantFrom(undefined, '0px', ' 0px', '0px ', '10px', ' 10px ', '10px  ', '20px');
  const root = fc.constantFrom<Element | null | undefined>(undefined, null, root1, root2);
  const num = fc.constantFrom(0, 0.25, 0.5, 1);
  const threshold = fc.oneof(fc.constant(undefined), num, fc.array(num, { maxLength: 4 }));
  const optsArb: fc.Arbitrary<Opts> = fc
    .record({ root, rootMargin: margin, threshold }, { requiredKeys: [] })
    .map((o) => {
      // fc.record leaves a key absent or set; an explicit `undefined` value is also a legal input.
      return o as Opts;
    });
  // A registration is either the default set (`enableIntersection: true` alone) or an explicit `intersection`.
  const regArb = fc.oneof(
    fc.constant<{ cfg: object; opts: Opts | undefined }>({ cfg: { enableIntersection: true }, opts: undefined }),
    optsArb.map((o) => ({ cfg: { intersection: o }, opts: o })),
    optsArb.map((o) => ({ cfg: { enableIntersection: true, intersection: o }, opts: o }))
  );

  it('property (seeded): for every pair, same instance <=> equal B2 keys; instance count = distinct sets (+ the eager default)', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(regArb, { minLength: 1, maxLength: 8 }), async (regs) => {
        const { instances, manager } = await fresh();
        const els = regs.map(() => div());
        regs.forEach((r, i) => manager.observe(els[i], { id: `r${i}`, ...r.cfg }));

        const owner = els.map((el) => instances.filter((inst) => inst.observed.has(el)));
        for (const o of owner) expect(o).toHaveLength(1);
        const keys = regs.map((r) => b2Key(r.opts));
        for (let i = 0; i < regs.length; i++) {
          for (let j = i + 1; j < regs.length; j++) {
            expect(owner[i][0] === owner[j][0], `regs ${i}/${j}: ${JSON.stringify([keys[i], keys[j]])}`).toBe(keys[i] === keys[j]);
          }
        }
        // The instance was built with options equal (by B2) to its registrations'.
        regs.forEach((_, i) => expect(b2Key(owner[i][0].options)).toBe(keys[i]));
        // Partition count: one per distinct key, the default set's instance always present (built eagerly).
        const distinct = new Set([...keys, DEFAULT_KEY]);
        expect(instances).toHaveLength(distinct.size);
        // Default-equal sets never get a second instance (`{}`, `{ threshold: 0 }`, `{ rootMargin: '0px ' }` ...).
        regs.forEach((_, i) => {
          if (keys[i] === DEFAULT_KEY) expect(owner[i][0]).toBe(instances[0]);
        });
        manager.destroy();
        current = null;
        vi.unstubAllGlobals();
      }),
      { seed: 1273, numRuns: 120 }
    );
  });

  it('exhaustive over spellings of one set: every equal spelling shares one instance, every unequal one does not', async () => {
    const { instances, manager } = await fresh();
    const spellings: Opts[] = [
      { rootMargin: '10px', threshold: [0, 0.5, 1] },
      { rootMargin: ' 10px ', threshold: [1, 0.5, 0] },
      { rootMargin: '10px', threshold: [0.5, 0, 1, 0.5, 0] },
      { rootMargin: '10px', threshold: [0, 0.5, 1], root: null },
    ];
    const others: Opts[] = [
      { rootMargin: '10px', threshold: [0, 0.5] },
      { rootMargin: '10px 10px 10px 10px', threshold: [0, 0.5, 1] }, // conservative: not equal by B2
      { rootMargin: '11px', threshold: [0, 0.5, 1] },
      { rootMargin: '10px', threshold: [0, 0.5, 1], root: div() },
    ];
    const els = [...spellings, ...others].map(() => div());
    [...spellings, ...others].forEach((o, i) => manager.observe(els[i], { intersection: o }));
    const ownerOf = (i: number) => instances.find((inst) => inst.observed.has(els[i]))!;
    for (let i = 1; i < spellings.length; i++) expect(ownerOf(i)).toBe(ownerOf(0));
    const seen = new Set([ownerOf(0)]);
    for (let i = spellings.length; i < els.length; i++) {
      expect(seen.has(ownerOf(i)), `other ${i - spellings.length}`).toBe(false);
      seen.add(ownerOf(i));
    }
  });

  it('absent root equals null; absent rootMargin equals 0px; absent, [] and 0 and [0] thresholds are equal (the default set)', async () => {
    const { instances, manager } = await fresh();
    const specs: Array<{ enableIntersection?: boolean; intersection?: Opts }> = [
      { enableIntersection: true },
      { intersection: {} },
      { intersection: { root: null } },
      { intersection: { rootMargin: '0px' } },
      { intersection: { rootMargin: '  0px  ' } },
      { intersection: { threshold: 0 } },
      { intersection: { threshold: [] } },
      { intersection: { threshold: [0] } },
      { intersection: { threshold: [0, 0] } },
    ];
    const els = specs.map(() => div());
    specs.forEach((s, i) => manager.observe(els[i], s));
    expect(instances).toHaveLength(1);
    for (const el of els) expect(instances[0].observed.has(el)).toBe(true);
  });

  it('thresholds sort numerically, not as text', async () => {
    const { instances, manager } = await fresh();
    const a = div();
    const b = div();
    manager.observe(a, { intersection: { threshold: [1, 0.25, 0.5, 0.05] } });
    manager.observe(b, { intersection: { threshold: [0.05, 0.25, 0.5, 1] } });
    expect(instances).toHaveLength(2); // default + one shared
    expect(instances[1].observed.has(a) && instances[1].observed.has(b)).toBe(true);
  });

  it('B1: an `intersection` alone implies tracking; with enableIntersection too it uses its own set only', async () => {
    const { instances, manager } = await fresh();
    const only = div();
    const both = div();
    const plain = div();
    manager.observe(only, { intersection: { rootMargin: '10px' } });
    manager.observe(both, { enableIntersection: true, intersection: { rootMargin: '20px' } });
    manager.observe(plain, { id: 'plain' });
    const byMargin = (m: string) => instances.find((i) => (i.options?.rootMargin ?? '').trim() === m)!;
    expect(byMargin('10px').observed.has(only)).toBe(true);
    expect(byMargin('20px').observed.has(both)).toBe(true);
    expect(instances[0].observed.has(both)).toBe(false);
    expect(instances.some((i) => i.observed.has(plain))).toBe(false);
  });
});

// ------------------------------------------------------------------ E30

describe('E30: a non-default set exists exactly while some element still has a registration in it', () => {
  const SETS: Array<{ cfg: object; opts: Opts | undefined; default: boolean }> = [
    { cfg: { enableIntersection: true }, opts: undefined, default: true },
    { cfg: { intersection: { rootMargin: '10px' } }, opts: { rootMargin: '10px' }, default: false },
    { cfg: { intersection: { rootMargin: '20px' } }, opts: { rootMargin: '20px' }, default: false },
    { cfg: { intersection: { threshold: [0, 1] } }, opts: { threshold: [0, 1] }, default: false },
  ];

  type Op =
    | { t: 'add'; set: number; el: number }
    | { t: 'remove'; pick: number; twice: boolean }
    | { t: 'unobserve'; el: number };
  const opArb: fc.Arbitrary<Op> = fc.oneof(
    { weight: 5, arbitrary: fc.record({ t: fc.constant('add' as const), set: fc.integer({ min: 0, max: 3 }), el: fc.integer({ min: 0, max: 2 }) }) },
    { weight: 4, arbitrary: fc.record({ t: fc.constant('remove' as const), pick: fc.nat(50), twice: fc.boolean() }) },
    { weight: 1, arbitrary: fc.record({ t: fc.constant('unobserve' as const), el: fc.integer({ min: 0, max: 2 }) }) }
  );

  it('property (seeded, model-based): live instances and their observed elements follow the registrations; built lazily, disconnected once', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(opArb, { minLength: 1, maxLength: 30 }), async (ops) => {
        const { instances, manager } = await fresh();
        const els = [div(), div(), div()];
        // Eager default, nothing else yet (E27 unchanged, B4).
        expect(instances).toHaveLength(1);
        expect(b2Key(instances[0].options)).toBe(DEFAULT_KEY);

        type Reg = { set: number; el: number; remove: () => void; alive: boolean };
        const regs: Reg[] = [];
        const liveByKey = (key: string) => instances.filter((i) => i.disconnectCalls === 0 && b2Key(i.options) === key);
        let expectedBuilt = 1;

        const check = () => {
          for (const inst of instances) expect(inst.disconnectCalls, `instance ${inst.index} disconnected more than once`).toBeLessThanOrEqual(1);
          expect(instances[0].disconnectCalls, 'the default set is never disconnected by a removal').toBe(0);
          expect(instances).toHaveLength(expectedBuilt);
          SETS.forEach((s, idx) => {
            const members = regs.filter((r) => r.alive && r.set === idx);
            const key = b2Key(s.opts);
            const live = liveByKey(key);
            if (s.default || members.length > 0) {
              expect(live, `set ${idx} has exactly one live instance`).toHaveLength(1);
              const want = new Set(members.map((r) => els[r.el]));
              expect([...live[0].observed].sort((a, b) => els.indexOf(a as HTMLDivElement) - els.indexOf(b as HTMLDivElement))).toEqual(
                els.filter((e) => want.has(e))
              );
            } else {
              expect(live, `set ${idx} has no live instance once its last element left`).toHaveLength(0);
            }
          });
        };

        for (const op of ops) {
          if (op.t === 'add') {
            const s = SETS[op.set];
            const hadMembers = regs.some((r) => r.alive && r.set === op.set);
            const remove = manager.observe(els[op.el], { id: `r${regs.length}`, ...s.cfg });
            regs.push({ set: op.set, el: op.el, remove, alive: true });
            if (!s.default && !hadMembers) expectedBuilt++;
          } else if (op.t === 'remove') {
            const alive = regs.filter((r) => r.alive);
            if (alive.length > 0) {
              const r = alive[op.pick % alive.length];
              r.remove();
              if (op.twice) r.remove(); // E05: idempotent
              r.alive = false;
            }
          } else {
            manager.unobserve(els[op.el]);
            for (const r of regs) if (r.el === op.el) r.alive = false;
          }
          check();
        }
        manager.destroy();
        current = null;
        vi.unstubAllGlobals();
      }),
      { seed: 1273, numRuns: 120 }
    );
  });

  it('a non-default instance is built on the first registration that needs it, not at the first getObserverManager() call', async () => {
    const { instances, manager } = await fresh();
    expect(instances).toHaveLength(1);
    manager.observe(div(), { id: 'plain' });
    manager.observe(div(), { enableIntersection: true });
    expect(instances).toHaveLength(1);
    manager.observe(div(), { intersection: { rootMargin: '10px' } });
    expect(instances).toHaveLength(2);
  });

  it('removing one registration never stops another in the same set (E07)', async () => {
    const { instances, manager } = await fresh();
    const el = div();
    const other = div();
    const stopA = manager.observe(el, { id: 'a', intersection: { rootMargin: '10px' } });
    manager.observe(other, { id: 'b', intersection: { rootMargin: '10px' } });
    const inst = instances[1];
    stopA();
    expect(inst.disconnectCalls).toBe(0);
    expect(inst.observed.has(other)).toBe(true);
    expect(inst.observed.has(el)).toBe(false);
  });

  it('two registrations of one element in one set: the element stays until its last registration leaves', async () => {
    const { instances, manager } = await fresh();
    const el = div();
    const stopA = manager.observe(el, { id: 'a', intersection: { rootMargin: '10px' } });
    const stopB = manager.observe(el, { id: 'b', intersection: { rootMargin: ' 10px' } });
    expect(instances).toHaveLength(2);
    stopA();
    expect(instances[1].disconnectCalls).toBe(0);
    expect(instances[1].observed.has(el)).toBe(true);
    stopB();
    expect(instances[1].disconnectCalls).toBe(1);
  });

  it('after the last element leaves, a later registration builds a fresh instance', async () => {
    const { instances, manager } = await fresh();
    const el = div();
    manager.observe(el, { intersection: { rootMargin: '10px' } })();
    expect(instances[1].disconnectCalls).toBe(1);
    manager.observe(el, { intersection: { rootMargin: '10px' } });
    expect(instances).toHaveLength(3);
    expect(instances[2].disconnectCalls).toBe(0);
    expect(instances[2].observed.has(el)).toBe(true);
  });

  it('B4: typeof IntersectionObserver is checked when a non-default set is first needed, not before', async () => {
    const { instances, manager } = await fresh({ io: false });
    expect(instances).toHaveLength(0);
    const early = div();
    expect(() => manager.observe(early, { intersection: { rootMargin: '10px' } })).not.toThrow();
    const stop = (() => {
      const late = installMockIO();
      const el = div();
      const remove = manager.observe(el, { intersection: { rootMargin: '30px' } });
      return { late, el, remove };
    })();
    expect(stop.late.length).toBeGreaterThanOrEqual(1);
    expect(stop.late.some((i) => i.options?.rootMargin?.trim() === '30px' && i.observed.has(stop.el))).toBe(true);
    stop.remove();
  });
});

// ------------------------------------------------------------------ B5

describe('B5: element:intersected routing carries the options-set identity; id is the first id of that set on that element', () => {
  const collect = (aiBus: any) => {
    const events: any[] = [];
    aiBus.on('element:intersected', (e: any) => events.push(e));
    return events;
  };
  const byMargin = (instances: MockIO[], m: string) => instances.find((i) => (i.options?.rootMargin ?? '').trim() === m)!;

  it('default-set events carry no set identity and the default set`s first id', async () => {
    const { instances, manager, aiBus } = await fresh();
    const events = collect(aiBus);
    const el = div();
    manager.observe(el, { id: 'a', enableIntersection: true });
    manager.observe(el, { id: 'b', intersection: { rootMargin: '10px' } });
    manager.observe(el, { id: 'c', enableIntersection: true });
    fire(instances[0], el, true, 0.5);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ id: 'a', target: el, isIntersecting: true, ratio: 0.5 });
    expect(events[0].intersectionSet).toBeUndefined();
  });

  it('a non-default set`s event carries a defined identity and the first id among that set`s registrations', async () => {
    const { instances, manager, aiBus } = await fresh();
    const events = collect(aiBus);
    const el = div();
    manager.observe(el, { id: 'a', enableIntersection: true });
    const stopB = manager.observe(el, { id: 'b', intersection: { rootMargin: '10px' } });
    manager.observe(el, { id: 'c', intersection: { rootMargin: '10px' } });
    fire(byMargin(instances, '10px'), el, true, 1);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ id: 'b', target: el, isIntersecting: true, ratio: 1 });
    expect(events[0].intersectionSet).toBeDefined();
    // The first id is per set: removing 'b' leaves 'c' as that set's first id.
    stopB();
    fire(byMargin(instances, '10px'), el, false, 0);
    expect(events[1]).toMatchObject({ id: 'c', isIntersecting: false });
  });

  it('identities: equal for events of one set (any element), different between sets, and never the default`s (absent)', async () => {
    const { instances, manager, aiBus } = await fresh();
    const events = collect(aiBus);
    const e1 = div();
    const e2 = div();
    manager.observe(e1, { intersection: { rootMargin: '10px' } });
    manager.observe(e2, { intersection: { rootMargin: ' 10px ' } });
    manager.observe(e1, { intersection: { rootMargin: '20px' } });
    manager.observe(e1, { enableIntersection: true });
    fire(byMargin(instances, '10px'), e1, true, 1);
    fire(byMargin(instances, '10px'), e2, true, 1);
    fire(byMargin(instances, '20px'), e1, true, 1);
    fire(instances[0], e1, true, 1);
    const [s10a, s10b, s20, sDefault] = events.map((e) => e.intersectionSet);
    expect(s10a).toBeDefined();
    expect(s10b).toBe(s10a);
    expect(s20).toBeDefined();
    expect(s20).not.toBe(s10a);
    expect(sDefault).toBeUndefined();
  });

  it('an event for an element is emitted only by an instance of a set the element is registered in', async () => {
    const { instances, manager, aiBus } = await fresh();
    const events = collect(aiBus);
    const el = div();
    manager.observe(el, { id: 'only', intersection: { rootMargin: '10px' } });
    fire(instances[0], el, true, 1); // the default instance reports an element only registered elsewhere
    expect(events).toHaveLength(0);
  });

  it('an element with a registration in a non-default set only is not reported by the default instance after a sibling leaves', async () => {
    const { instances, manager, aiBus } = await fresh();
    const events = collect(aiBus);
    const el = div();
    const stopDefault = manager.observe(el, { id: 'd', enableIntersection: true });
    manager.observe(el, { id: 'x', intersection: { rootMargin: '10px' } });
    stopDefault();
    fire(instances[0], el, true, 1);
    expect(events).toHaveLength(0);
    fire(byMargin(instances, '10px'), el, true, 1);
    expect(events).toHaveLength(1);
    expect(events[0].id).toBe('x');
  });
});
