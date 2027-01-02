/**
 * Spike #1307, trouble spot 6: instance-scoped overrides (the spike's ruling, which the owner may reverse). An
 * instance override reaches that instance and not a descendant of the same slice: the instance publishes the groups
 * it overrides, and a descendant that does not override one re-emits the theme's value for it. For every grouped
 * slice, over random chains of nested instances:
 *   effective(node) = emit(theme (+) own patch of node)        (the ancestors' patches have no say)
 * That is the instance override as a right zero (`reset`) for the descendant domain. Then the portals: a Modal inside an
 * overridden Card and a Modal inside an overridden Modal (React context follows the portal, the DOM does not).
 */
import { describe, it, expect, afterEach } from 'vitest';
import * as fc from 'fast-check';
import type { ReactNode } from 'react';
import { render, cleanup } from '@testing-library/react';
import { ThemeProvider } from '../theme/themeContext';
import type { GroupDefs, GroupedSlice } from '../theme/groupedSlice';
import { InstanceOverrideScope, useInstanceScopedOverrides } from '../theme/instanceScope';
import { cardGrouped } from '../components/Card/CardSlice';
import { tableGrouped } from '../components/DataTable/DataTableSlice';
import { modalGrouped } from '../components/Overlay/ModalSlice';
import { drawerGrouped } from '../components/Overlay/DrawerSlice';
import { accordionGrouped } from '../components/Accordion/AccordionSlice';
import { collapsibleGrouped } from '../components/Collapsible/CollapsibleSlice';
import { tabGrouped } from '../components/TabStrip/TabSlice';
import { stepperGrouped } from '../components/Stepper/StepperSlice';
import { appShellGrouped } from '../components/AppShell/AppShellSlice';
import { sidebarGrouped } from '../components/Sidebar/SidebarSlice';
import { Card } from '../components/Card/Card';
import { Modal } from '../components/Overlay/Modal';
import { Drawer } from '../components/Overlay/Drawer';
import { GROUP_ARBS } from './testUtils/groupedSliceArbs';
import { setTo } from '../theme/patchAlgebra';
import { effectiveVars, themeVarsOf, constPatch } from './testUtils/effectiveVars';

afterEach(cleanup);

const cfg = { seed: 20261214, numRuns: 20 } as const;
const themed = (ui: ReactNode, initialSliceStates?: object) => (
  <ThemeProvider initialParameters={{ separation: 'border' }} initialSliceStates={initialSliceStates && (Object.fromEntries(Object.entries(initialSliceStates).map(([k, v]) => [k, constPatch(v)])) as never)}>
    {ui}
  </ThemeProvider>
);

type AnySlice = GroupedSlice<GroupDefs>;
const SLICES = [cardGrouped, tableGrouped, modalGrouped, drawerGrouped, accordionGrouped, collapsibleGrouped, tabGrouped, stepperGrouped, appShellGrouped, sidebarGrouped] as unknown as AnySlice[];
// A theme state that differs from the default in every slice, so a reset is not the default by accident.
const THEME: Record<string, object> = {
  card: { spacing: { step: 'sm' }, headerEdge: { line: 'none' } },
  table: { density: { step: 'lg' }, columnLines: { line: 'solid', width: 'md' } },
  modal: { backdrop: { step: 'sm' }, overlay: { step: 'lg' } },
  drawer: { backdrop: { step: 'lg' }, header: { detached: true, margin: 'lg' } },
  accordion: { headerPadding: { step: 'sm' }, itemGap: { step: 'lg' }, frame: { variant: 'bordered', edge: { line: 'solid', width: 'md' } }, panel: { animation: 'expand' } },
  collapsible: { padding: { step: 'lg' } },
  tab: { size: { step: 'sm' }, active: { variant: 'underline', subtheme: 'success' }, panel: { transition: 'none' } },
  stepper: { size: { step: 'lg' }, transition: { enter: 'fade' } },
  appshell: { density: { step: 'sm' } },
  sidebar: { itemGap: { step: 'lg' } },
};

/** One instance of a slice, in the way every migrated component uses the hook. */
function Probe({ slice, overrides, id, children }: { slice: AnySlice; overrides: object; id: string; children?: ReactNode }) {
  const { vars, groups } = useInstanceScopedOverrides(slice, overrides as never);
  return (
    <div data-testid={id} style={vars}>
      <InstanceOverrideScope sliceId={slice.id} groups={groups}>
        {children}
      </InstanceOverrideScope>
    </div>
  );
}

describe.each(SLICES.map((s) => [s.id, s] as const))('instance scope: %s', (id, slice) => {
  const names = Object.values(slice.groups).flatMap((g) => [...g.vars]);
  const themeState = THEME[id];
  const themeVars = themeVarsOf(slice, themeState);
  const patchArb = fc.record(GROUP_ARBS[id], { requiredKeys: [] }).map(constPatch);
  const expected = (patch: object) => {
    const want = slice.theme.getCSSVariables(slice.apply(slice.normalizeState(themeState), patch as never), { separation: 'border' } as never);
    return Object.fromEntries(names.map((n) => [n, want[n]]));
  };

  it('LAW: at every depth of a chain of instances, the variables are the theme with that instance\'s own patch, whatever the ancestors override', async () => {
    await fc.assert(
      fc.property(patchArb, patchArb, patchArb, (p1, p2, p3) => {
        const { getByTestId } = render(
          themed(
            <Probe slice={slice} overrides={p1} id="n1">
              <Probe slice={slice} overrides={p2} id="n2">
                <Probe slice={slice} overrides={p3} id="n3" />
              </Probe>
            </Probe>,
            { [id]: themeState },
          ),
        );
        expect(effectiveVars(getByTestId('n1'), names, themeVars)).toEqual(expected(p1));
        expect(effectiveVars(getByTestId('n2'), names, themeVars)).toEqual(expected(p2));
        expect(effectiveVars(getByTestId('n3'), names, themeVars)).toEqual(expected(p3));
        cleanup();
      }),
      cfg,
    );
  });

  it('LAW: an instance without overrides renders the same variables with and without an overridden ancestor', async () => {
    await fc.assert(
      fc.property(patchArb, (outer) => {
        const mount = (ancestor: object) => {
          const { getByTestId } = render(
            themed(
              <Probe slice={slice} overrides={ancestor} id="outer">
                <Probe slice={slice} overrides={{}} id="inner" />
              </Probe>,
              { [id]: themeState },
            ),
          );
          const got = effectiveVars(getByTestId('inner'), names, themeVars);
          cleanup();
          return got;
        };
        expect(mount(outer)).toEqual(mount({}));
      }),
      cfg,
    );
  });

  it('a sibling subtree is untouched, and a different slice\'s instance in between does not reset this one', async () => {
    const other = SLICES.find((s) => s.id !== id)!;
    const outer = (await fc.sample(patchArb.filter((p) => Object.keys(p).length > 0), { seed: 7, numRuns: 1 }))[0];
    const { getByTestId } = render(
      themed(
        <Probe slice={slice} overrides={outer} id="outer">
          <Probe slice={other} overrides={{}} id="between">
            <Probe slice={slice} overrides={{}} id="inner" />
          </Probe>
        </Probe>,
        { [id]: themeState },
      ),
    );
    // the inner instance of THIS slice still resets, through the other slice's instance
    expect(effectiveVars(getByTestId('inner'), names, themeVars)).toEqual(expected({}));
  });
});

describe('instance scope: the context is keyed by slice id', () => {
  it('an overridden Card does not make a DataTable-slice instance below it re-emit anything', () => {
    const { getByTestId } = render(
      themed(
        <Probe slice={cardGrouped as unknown as AnySlice} overrides={{ spacing: setTo({ step: 'xl' }) }} id="card">
          <Probe slice={tableGrouped as unknown as AnySlice} overrides={{}} id="table" />
        </Probe>,
      ),
    );
    expect(getByTestId('table').getAttribute('style') ?? '').toBe('');
  });
});

describe('instance scope: portals', () => {
  const popupOf = (el: HTMLElement) => el.closest('[data-ai-testid="modal-container"]') as HTMLElement;
  const modalNames = Object.values(modalGrouped.groups).flatMap((g) => [...g.vars]);
  const modalTheme = themeVarsOf(modalGrouped, THEME.modal);

  it('a Modal inside an overridden Card renders the same variables as a Modal in no Card', async () => {
    await fc.assert(
      fc.property(fc.record(GROUP_ARBS.card, { requiredKeys: [] }).map(constPatch), (cardPatch) => {
        const inCard = render(
          themed(
            <Card overrides={cardPatch as never}>
              <Modal isOpen overrides={{ overlay: setTo({ step: 'sm' }) }}>
                <Modal.Body>m</Modal.Body>
              </Modal>
            </Card>,
            THEME,
          ),
        );
        const a = effectiveVars(popupOf(inCard.getByText('m')), modalNames, modalTheme);
        cleanup();
        const alone = render(
          themed(
            <Modal isOpen overrides={{ overlay: setTo({ step: 'sm' }) }}>
              <Modal.Body>m</Modal.Body>
            </Modal>,
            THEME,
          ),
        );
        const b = effectiveVars(popupOf(alone.getByText('m')), modalNames, modalTheme);
        cleanup();
        expect(a).toEqual(b);
      }),
      { seed: 20261214, numRuns: 10 },
    );
  });

  it('a Modal inside an overridden Modal re-emits the theme for the groups the outer one overrides (the portal does not leak either)', () => {
    const { getByText } = render(
      themed(
        <Modal isOpen overrides={{ overlay: setTo({ step: 'sm' }), backdrop: setTo({ step: 'lg' }) }}>
          <Modal.Body>
            outer
            <Modal isOpen>
              <Modal.Body>inner</Modal.Body>
            </Modal>
          </Modal.Body>
        </Modal>,
        THEME,
      ),
    );
    const outer = popupOf(getByText('outer'));
    const inner = popupOf(getByText('inner'));
    expect(outer).not.toBe(inner);
    expect(effectiveVars(outer, modalNames, modalTheme)['--ai-modal-overlay-bg']).toBe(
      modalGrouped.theme.getCSSVariables({ ...modalGrouped.normalizeState(THEME.modal), overlay: { step: 'sm' } })['--ai-modal-overlay-bg'],
    );
    // the inner Modal's own root carries the theme's value for both groups the outer one overrides
    expect(effectiveVars(inner, modalNames, modalTheme)).toEqual(Object.fromEntries(modalNames.map((n) => [n, modalTheme[n]])));
    expect(inner.style.getPropertyValue('--ai-modal-overlay-bg')).toBe(modalTheme['--ai-modal-overlay-bg']);
    expect(inner.style.getPropertyValue('--ai-modal-backdrop-blur')).toBe(modalTheme['--ai-modal-backdrop-blur']);
  });

  it('a Drawer inside an overridden Card carries none of the Card\'s variables (the slices partition the variables)', () => {
    const { getByText } = render(
      themed(
        <Card overrides={{ spacing: setTo({ step: 'xl' }), headerPaint: setTo({ paint: 'tone' }) }} data-testid="card">
          <Drawer isOpen title="t">
            <span>d</span>
          </Drawer>
        </Card>,
        THEME,
      ),
    );
    const cardVars: string[] = Object.values(cardGrouped.groups).flatMap((g) => [...g.vars]);
    const drawerVars: string[] = Object.values(drawerGrouped.groups).flatMap((g) => [...g.vars]);
    expect(cardVars.filter((v) => drawerVars.includes(v))).toEqual([]);
    const panel = getByText('d').closest('[role="dialog"]') as HTMLElement;
    for (const v of cardVars) expect(panel.style.getPropertyValue(v), v).toBe('');
  });
});
