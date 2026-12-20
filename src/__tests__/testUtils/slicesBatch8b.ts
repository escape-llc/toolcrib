/// <reference types="vite/client" />
/**
 * Helpers of #1308 step 8, batch 8b (the generic control emitter and the simple slices). See `slicesBatch8b.law.test.tsx`.
 *
 * The emitter and spec types are the test author's API choice, declared here (not imported); the two modules are loaded
 * by glob so the law file compiles and runs before the source has them.
 */
import { createElement, Fragment, useState, type ReactNode } from 'react';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import { settleOverlay } from './overlay';

export interface ControlSpec {
  readonly label: string;
  /** Help text of the control. */
  readonly tooltip?: string;
  /** Option label by value; a value without one shows the value itself. */
  readonly options?: Readonly<Record<string, string>>;
}
/** One slice: an entry per shown group, in display order. */
export type SliceSpec = Readonly<Record<string, ControlSpec>>;
export type SliceControl = (state: any, onChange: (patch: any) => void) => ReactNode;
export type DeriveControls = (grouped: any, spec?: SliceSpec) => SliceControl;

const MODULES = import.meta.glob(['../../components/ThemeEditor/deriveControls.{ts,tsx}', '../../components/ThemeEditor/sliceSpecs.{ts,tsx}'], {
  eager: true,
}) as Record<string, Record<string, unknown>>;

function exported<T>(name: string): T {
  for (const mod of Object.values(MODULES)) if (name in mod) return mod[name] as T;
  throw new Error(`no export \`${name}\` in components/ThemeEditor/{deriveControls,sliceSpecs}`);
}
export const deriveControls: DeriveControls = (grouped, spec) => exported<DeriveControls>('deriveControls')(grouped, spec);
export const sliceSpecs = () => exported<Readonly<Record<string, SliceSpec>>>('SLICE_SPECS');

/** The slices of audit section 3: hand-written until 8c. */
export const COMPOUND = ['accordion', 'animation', 'avatar', 'drawer', 'livingColor', 'progress', 'slider', 'tab', 'typography', 'viewport', 'vumeter'];

/** Every other slice with a Theme Editor section: emitted from 8b on. */
export const SIMPLE = [
  'alertdialog', 'appshell', 'breadcrumb', 'button', 'card', 'carousel', 'chart', 'collapsible', 'combobox', 'commandpalette',
  'contextmenu', 'datepicker', 'dropdownmenu', 'fileUpload', 'gallery', 'hoverCard', 'input', 'kbd', 'label', 'modal', 'popup',
  'radiogroup', 'rating', 'scrollArea', 'select', 'separator', 'sidebar', 'stepper', 'table', 'text', 'toast', 'toggle',
  'togglecontrol', 'toolbar', 'tooltip', 'tree', 'uigroup', 'viewer',
];

/** Renders one control over a live state, recording each patch and applying it through the slice. */
export function mountControl(grouped: any, control: SliceControl, initial: Record<string, unknown> = {}) {
  const log: any[] = [];
  const start = { ...grouped.defaultState, ...initial };
  function Host() {
    const [state, setState] = useState<any>(start);
    return createElement(
      Fragment,
      null,
      control(state, (patch) => {
        log.push(patch);
        setState((s: any) => grouped.theme.applyPatch(s, patch));
      }),
    );
  }
  const view = render(createElement(Host));
  return { ...view, log, start };
}

const clean = (s: string | null | undefined) => (s ?? '').replace(/✓\s*$/, '').replace(/\s+/g, ' ').trim();

export const selects = (): HTMLElement[] => screen.queryAllByRole('combobox');
export const labelOf = (el: Element): string =>
  el.getAttribute('aria-label') || clean(el.id ? document.querySelector(`label[for="${el.id}"]`)?.textContent : '');
export const helpOf = (el: Element): string =>
  clean((el.getAttribute('aria-describedby') ?? '').split(' ').map((i) => (i ? document.getElementById(i)?.textContent : '')).join(' '));

async function open(el: HTMLElement): Promise<HTMLElement[]> {
  act(() => void fireEvent.click(el));
  await settleOverlay();
  return within(screen.getByRole('listbox')).getAllByRole('option');
}

/** The option labels of a select; leaves it closed. */
export async function optionsOf(el: HTMLElement): Promise<string[]> {
  const options = await open(el);
  const texts = options.map((o) => clean(o.textContent));
  act(() => void fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' }));
  await settleOverlay();
  return texts;
}

export async function choose(el: HTMLElement, label: string): Promise<void> {
  const option = (await open(el)).find((o) => clean(o.textContent) === label);
  if (!option) throw new Error(`no option ${label}`);
  act(() => void fireEvent.click(option));
  await settleOverlay();
}

export async function press(input: HTMLElement, key: string): Promise<void> {
  act(() => {
    input.focus();
    fireEvent.keyDown(input, { key });
    fireEvent.keyUp(input, { key });
  });
  await settleOverlay();
}
