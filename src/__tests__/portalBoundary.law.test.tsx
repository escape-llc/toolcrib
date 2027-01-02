/**
 * LAWS.md T100 (portal boundary: each domain follows its rule; React and DOM folds agree; boundaries nest; a `fresh`
 * domain stamps nothing; the rule record is exhaustive).
 * Spike #1307, plan section 2: the portal boundary. Each structural domain declares a carrier, a root, a witness
 * (the function that stamps the DOM from a state) and a rule `beta_D` (`carry`, `fresh`, `restart f`) for crossing
 * a portal. Laws checked here:
 *  - (a) agreement: inside a portal the context is `beta_D(s)` and the DOM implies the same (witness of `beta(s)`),
 *    with one exception (#1308 step 4, L-one-stamp): the boundary stamps no surface attribute. A surface attribute
 *    comes from the element that paints it, so the context says depth 2 while the boundary says nothing;
 *  - (b) nesting: a portal in a portal is `beta(beta(s))`;
 *  - (c) a fully-`fresh` boundary stamps nothing;
 *  - (d) witness reuse: `w_D` is the function normal render stamps with;
 *  - (e) exhaustiveness: a domain without a rule does not compile (`@ts-expect-error` lines, checked by tsc).
 * Plus per-overlay smoke tests (Tooltip, Toast, Modal's own subtheme, AlertDialog's popup variables).
 */
import { useContext, useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, screen, fireEvent, waitFor } from '@testing-library/react';
import * as fc from 'fast-check';
import { getAi } from './testUtils/aiTestId';
import {
  BOUNDARY_ATTR,
  CARRY,
  FRESH,
  PORTAL_DOMAINS,
  PORTAL_RULES,
  PortalBoundary,
  boundaryStamp,
  crossBoundary,
  restart,
  rootStates,
  witnessOf,
  type BoundaryRule,
  type PortalDomainName,
  type PortalRules,
  type PortalStates,
} from '../theme/portalBoundary';
import { setTo } from '../theme/patchAlgebra';
import { SurfaceProvider } from '../theme/SurfaceContext';
import { StyleDomainProvider } from '../theme/StyleDomainContext';
import { containerChild, containerPaint, paintedAttrs, type SurfaceState } from '../theme/surfaceDomain';
import type { SubthemeName } from '../theme/subtheme';
import type { LayoutDomainInfo } from '../components/Splitter/LayoutDomainContext';
import type { SquareCornerOption } from '../components/Card/Card';
import { Card } from '../components/Card/Card';
import { Alert } from '../components/Alert/Alert';
import { Modal } from '../components/Overlay/Modal';
import { AlertDialog } from '../components/AlertDialog/AlertDialog';
import { Tooltip } from '../components/Tooltip/Tooltip';
import { ToastProvider, useToast } from '../components/Toast/ToastContext';
import { ToastContainer } from '../components/Toast/Toast';

afterEach(() => cleanup());

const cfg = { seed: 20261214, numRuns: 40 } as const;
const NAMES = Object.keys(PORTAL_DOMAINS) as PortalDomainName[];

// ---- (e) exhaustiveness ------------------------------------------------------------------------------------------------

describe('(e) the boundary is an exhaustive Record over the domains', () => {
  it('the rules and the domains have the same names', () => {
    expect(Object.keys(PORTAL_RULES).sort()).toEqual([...NAMES].sort());
  });

  it('a domain without a rule, an unknown domain, and a rule of the wrong carrier do not compile', () => {
    // @ts-expect-error `subtheme` has no rule
    const missing: PortalRules = { layout: FRESH, uiGroup: FRESH, surface: CARRY, instanceScope: FRESH, inset: FRESH };
    // @ts-expect-error `sizing` is not a portal domain
    const unknown: PortalRules = { ...PORTAL_RULES, sizing: CARRY };
    // @ts-expect-error a `restart` on the subtheme must map a subtheme to a subtheme
    const wrong: PortalRules = { ...PORTAL_RULES, subtheme: restart((n: number) => n) };
    expect([missing, unknown, wrong]).toHaveLength(3);
  });
});

// ---- generators --------------------------------------------------------------------------------------------------------

const SUBTHEMES: SubthemeName[] = ['error', 'success', 'warning', 'info'];
const surfaceState: fc.Arbitrary<SurfaceState> = fc.record({
  separation: fc.constantFrom('border' as const, 'surface' as const),
  depth: fc.integer({ min: 0, max: 5 }),
  bordered: fc.boolean(),
  keepFirst: fc.boolean(),
});
const layoutState: fc.Arbitrary<LayoutDomainInfo | null> = fc.option(
  fc.record({ domainId: fc.constantFrom('a', 'b'), slot: fc.constantFrom('first' as const, 'second' as const), orientation: fc.constantFrom('horizontal' as const, 'vertical' as const) }),
  { nil: null },
);
const uiGroupState: fc.Arbitrary<SquareCornerOption | undefined> = fc.option(fc.constantFrom<SquareCornerOption>('top', 'bottom', 'left'), { nil: undefined });
const scopeState: fc.Arbitrary<PortalStates['instanceScope']> = fc
  .array(fc.tuple(fc.constantFrom('card', 'modal'), fc.array(fc.constantFrom('padding', 'shadow'), { maxLength: 2 })), { maxLength: 2 })
  .map((entries) => new Map(entries.map(([id, gs]) => [id, new Set(gs)])));
const triggerStates: fc.Arbitrary<PortalStates> = fc.record({
  layout: layoutState,
  uiGroup: uiGroupState,
  surface: surfaceState,
  subtheme: fc.option(fc.constantFrom(...SUBTHEMES), { nil: undefined }),
  instanceScope: scopeState,
  inset: fc.constantFrom('none' as const, 'offered' as const),
});

/** One rule per domain, over all three kinds (the `restart` maps are arbitrary but fixed per domain). */
const randomRules: fc.Arbitrary<PortalRules> = fc
  .record({
    layout: fc.constantFrom<BoundaryRule<LayoutDomainInfo | null>>(CARRY, FRESH, restart<LayoutDomainInfo | null>(() => ({ domainId: 'r', slot: 'first', orientation: 'vertical' }))),
    uiGroup: fc.constantFrom<BoundaryRule<SquareCornerOption | undefined>>(CARRY, FRESH, restart<SquareCornerOption | undefined>(() => 'top')),
    surface: fc.constantFrom<BoundaryRule<SurfaceState>>(CARRY, FRESH, PORTAL_RULES.surface, restart((s) => ({ ...s, separation: 'surface', depth: s.depth + 1 }))),
    subtheme: fc.constantFrom<BoundaryRule<SubthemeName | undefined>>(CARRY, FRESH, restart<SubthemeName | undefined>(() => 'warning')),
    instanceScope: fc.constantFrom<BoundaryRule<PortalStates['instanceScope']>>(CARRY, FRESH, restart<PortalStates['instanceScope']>(() => new Map([['x', new Set(['g'])]]))),
    inset: fc.constantFrom<BoundaryRule<PortalStates['inset']>>(CARRY, FRESH, restart<PortalStates['inset']>(() => 'offered')),
  });

const ALL_FRESH: PortalRules = { layout: FRESH, uiGroup: FRESH, surface: FRESH, subtheme: FRESH, instanceScope: FRESH, inset: FRESH };

// ---- rendering the trigger context and reading what is inside ----------------------------------------------------------

/** Provides every domain's context at `s` (through the domains' own `write`), renders no element. */
function Trigger({ s, children }: { s: PortalStates; children: ReactNode }) {
  const D = PORTAL_DOMAINS;
  return (
    <D.layout.context.Provider value={D.layout.write(s.layout)}>
      <D.uiGroup.context.Provider value={D.uiGroup.write(s.uiGroup)}>
        <D.surface.context.Provider value={D.surface.write(s.surface)}>
          <D.subtheme.context.Provider value={D.subtheme.write(s.subtheme)}>
            <D.instanceScope.context.Provider value={D.instanceScope.write(s.instanceScope)}>
              <D.inset.context.Provider value={D.inset.write(s.inset)}>{children}</D.inset.context.Provider>
            </D.instanceScope.context.Provider>
          </D.subtheme.context.Provider>
        </D.surface.context.Provider>
      </D.uiGroup.context.Provider>
    </D.layout.context.Provider>
  );
}

/** Reads every domain's context and reports the states it sees. */
function Probe({ onSeen }: { onSeen: (s: PortalStates) => void }) {
  const D = PORTAL_DOMAINS;
  const seen: PortalStates = {
    layout: D.layout.read(useContext(D.layout.context)),
    uiGroup: D.uiGroup.read(useContext(D.uiGroup.context)),
    surface: D.surface.read(useContext(D.surface.context)),
    subtheme: D.subtheme.read(useContext(D.subtheme.context)),
    instanceScope: D.instanceScope.read(useContext(D.instanceScope.context)),
    inset: D.inset.read(useContext(D.inset.context)),
  };
  useEffect(() => {
    onSeen(seen);
  });
  return <span data-testid="probe" />;
}

/** What the DOM implies at `el`: the nearest value of each attribute and each custom property from `el` up to `<body>`. */
function domImplied(el: Element): { attrs: Record<string, string>; vars: Record<string, string> } {
  const attrs: Record<string, string> = {};
  const vars: Record<string, string> = {};
  for (let cur: Element | null = el; cur !== null; cur = cur.parentElement) {
    for (const a of Array.from(cur.attributes)) {
      if (a.name.startsWith('data-ai-') && a.name !== BOUNDARY_ATTR && a.name !== 'data-testid' && !(a.name in attrs)) attrs[a.name] = a.value;
    }
    const style = (cur as HTMLElement).style;
    for (let i = 0; i < style.length; i++) {
      const name = style.item(i);
      if (name.startsWith('--') && !(name in vars)) vars[name] = style.getPropertyValue(name);
    }
  }
  return { attrs, vars };
}

/** Renders `<PortalBoundary>` nested `depth` times in a portal to `<body>` under the trigger at `s`. */
function crossAt(s: PortalStates, rules: PortalRules, depth = 1) {
  const out: { seen?: PortalStates } = {};
  let inner: ReactNode = <Probe onSeen={(s) => { out.seen = s; }} />;
  for (let i = 0; i < depth; i++) inner = <PortalBoundary rules={rules}>{inner}</PortalBoundary>;
  render(<Trigger s={s}>{createPortal(inner, document.body)}</Trigger>);
  const probe = screen.getByTestId('probe');
  const seen = out.seen!;
  const dom = domImplied(probe);
  cleanup();
  return { seen, dom };
}

const sameState = (a: PortalStates, b: PortalStates) => {
  for (const k of NAMES) expect(a[k], k).toEqual(b[k]);
};

// ---- (a) agreement -----------------------------------------------------------------------------------------------------

/** What the boundary itself puts in the DOM for `s`: every domain's witness but the surface's (L-one-stamp). */
const boundaryDom = (s: PortalStates) => witnessOf({ ...s, surface: rootStates().surface });

describe('(a) agreement: inside the portal the context is beta(s) and the DOM implies the same', () => {
  it('the toolkit rules, over random trigger contexts', async () => {
    await fc.assert(
      fc.property(triggerStates, (s) => {
        const { seen, dom } = crossAt(s, PORTAL_RULES);
        const want = crossBoundary(PORTAL_RULES, s);
        sameState(seen, want);
        expect(dom.attrs).toEqual(boundaryDom(want).attrs);
        expect(dom.vars).toEqual(boundaryDom(want).vars);
      }),
      cfg,
    );
  });

  it('every combination of carry / fresh / restart, over random trigger contexts', async () => {
    await fc.assert(
      fc.property(triggerStates, randomRules, (s, rules) => {
        const { seen, dom } = crossAt(s, rules);
        const want = crossBoundary(rules, s);
        sameState(seen, want);
        expect(dom.attrs).toEqual(boundaryDom(want).attrs);
      }),
      cfg,
    );
  });

  it('per domain: carry hands the trigger value in, fresh the root, restart its map', async () => {
    await fc.assert(
      fc.property(triggerStates, (s) => {
        const root = rootStates();
        sameState(crossBoundary({ ...ALL_FRESH, subtheme: CARRY, surface: CARRY }, s), { ...root, subtheme: s.subtheme, surface: s.surface });
        expect(crossBoundary(PORTAL_RULES, s).surface.depth).toBe(s.surface.separation === 'surface' ? 2 : s.surface.depth);
      }),
      cfg,
    );
  });
});

// ---- (b) nesting ---------------------------------------------------------------------------------------------------------

describe('(b) nesting: a portal inside a portal is beta(beta(s))', () => {
  it('the toolkit rules and arbitrary rules', async () => {
    await fc.assert(
      fc.property(triggerStates, randomRules, (s, rules) => {
        const { seen, dom } = crossAt(s, rules, 2);
        const want = crossBoundary(rules, crossBoundary(rules, s));
        sameState(seen, want);
        expect(dom.attrs).toEqual(boundaryDom(want).attrs);
      }),
      cfg,
    );
  });
});

// ---- (c) fresh emits nothing --------------------------------------------------------------------------------------------

describe('(c) a fully-fresh boundary stamps no attribute and no variable', () => {
  it('over the root context, and over any trigger context', async () => {
    expect(boundaryStamp(rootStates())).toEqual({ attrs: {}, vars: {} });
    await fc.assert(
      fc.property(triggerStates, (s) => {
        expect(boundaryStamp(crossBoundary(ALL_FRESH, s))).toEqual({ attrs: {}, vars: {} });
        render(<Trigger s={s}>{createPortal(<PortalBoundary rules={ALL_FRESH}><Probe onSeen={() => {}} /></PortalBoundary>, document.body)}</Trigger>);
        const el = screen.getByTestId('probe').parentElement!;
        expect(el.hasAttribute(BOUNDARY_ATTR)).toBe(true);
        expect(Array.from(el.attributes).map((a) => a.name).sort()).toEqual([BOUNDARY_ATTR, 'style']);
        expect(el.getAttribute('style')?.trim()).toBe('display: contents;');
        cleanup();
      }),
      cfg,
    );
  });
});

// ---- (d) witness reuse ---------------------------------------------------------------------------------------------------

describe('(d) the witness is the function normal render stamps with', () => {
  it('surface: a container at state s paints what the witness of the state below it names', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 6 }), fc.boolean(), (depth, keepFirst) => {
        const painted = containerPaint('level', depth, keepFirst);
        const child = containerChild('level', depth)!;
        expect(PORTAL_DOMAINS.surface.witness(child).attrs['data-ai-domain']).toBe(paintedAttrs(painted)['data-ai-domain']);
      }),
      { seed: cfg.seed, numRuns: 100 },
    );
  });

  it('surface: a rendered Card carries the domain the witness gives the state its content sees', () => {
    for (const levels of [1, 2, 3, 4]) {
      const out: { seen?: PortalStates } = {};
      let tree: ReactNode = <Probe onSeen={(s) => { out.seen = s; }} />;
      for (let i = 0; i < levels; i++) tree = <Card data-testid={`card-${i}`}>{tree}</Card>;
      render(<SurfaceProvider separation="surface">{tree}</SurfaceProvider>);
      const innermost = screen.getByTestId(`card-0`);
      expect(innermost.getAttribute('data-ai-domain'), `${levels} cards`).toBe(PORTAL_DOMAINS.surface.witness(out.seen!.surface).attrs['data-ai-domain']);
      cleanup();
    }
  });

  it('subtheme: an Alert under a style domain stamps what the witness stamps', () => {
    for (const subtheme of SUBTHEMES) {
      const { container } = render(<StyleDomainProvider subtheme={subtheme}><Alert>x</Alert></StyleDomainProvider>);
      expect(container.querySelector('[data-ai-subtheme]')?.getAttribute('data-ai-subtheme') ?? null).toBe(PORTAL_DOMAINS.subtheme.witness(subtheme).attrs['data-ai-subtheme']);
      cleanup();
    }
  });
});

// ---- per-overlay smoke --------------------------------------------------------------------------------------------------

describe('overlays use the boundary', () => {
  it('L-one-stamp, T60: in a surface region a Tooltip has no domain on itself or any ancestor', async () => {
    render(
      <SurfaceProvider separation="surface">
        <Tooltip content="Help text" delayDuration={0}><button>Hover target</button></Tooltip>
      </SurfaceProvider>,
    );
    const target = screen.getByText('Hover target');
    fireEvent.mouseEnter(target);
    fireEvent.mouseMove(target);
    const tip = await waitFor(() => screen.getByRole('tooltip'));
    expect(tip.closest('[data-ai-domain]')).toBeNull();
  });

  it('L-one-stamp, T63: in a surface region a toast carries surface-2 itself, not through the boundary', async () => {
    const Add = () => {
      const { addToast } = useToast();
      return <button onClick={() => addToast({ id: 't1', type: 'info', message: 'Toast message', duration: 60000 })}>add</button>;
    };
    render(
      <SurfaceProvider separation="surface">
        <ToastProvider>
          <Add />
          <ToastContainer />
        </ToastProvider>
      </SurfaceProvider>,
    );
    fireEvent.click(screen.getByText('add'));
    const msg = await waitFor(() => screen.getByText('Toast message'));
    const carrier = msg.closest('[data-ai-domain]');
    expect(carrier?.getAttribute('data-ai-domain')).toBe('surface-2');
    expect(carrier?.hasAttribute(BOUNDARY_ATTR)).toBe(false);
  });

  it("Modal: its own overrides.subtheme is stamped on the popup's region, and an outer style domain is not (fresh)", () => {
    render(
      <StyleDomainProvider subtheme="info">
        <Modal isOpen overrides={{ subtheme: 'error' }}><Modal.Body>body</Modal.Body></Modal>
      </StyleDomainProvider>,
    );
    expect(getAi('modal-container').closest('[data-ai-subtheme]')?.getAttribute('data-ai-subtheme')).toBe('error');
    cleanup();
    render(
      <StyleDomainProvider subtheme="info">
        <Modal isOpen><Modal.Body>body</Modal.Body></Modal>
      </StyleDomainProvider>,
    );
    expect(getAi('modal-container').closest('[data-ai-subtheme]')).toBeNull();
  });

  it('AlertDialog: the instance variables are on the popup as well as the backdrop', () => {
    render(
      <AlertDialog isOpen overrides={{ backdrop: setTo({ step: 'lg' }) }}>
        <AlertDialog.Body>body</AlertDialog.Body>
      </AlertDialog>,
    );
    const popup = getAi('alertdialog-container');
    expect(popup.style.getPropertyValue('--ai-alertdialog-backdrop-blur')).not.toBe('');
  });
});
