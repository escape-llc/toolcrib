import { describe, it, expect, expectTypeOf } from 'vitest';
import type { HarmonyMode, ThemeParameters } from '../theme/harmonies';
import type { PaddingMode } from '../theme/padding';
import type { MarginMode } from '../theme/margin';
import type { CornerRadiusMode } from '../theme/radius';
import type { ShadowMode } from '../theme/shadow';
import type { Size3 } from '../theme/scale';
import type { EventKey } from '../eventBus/eventBus';
import { isThemeSnapshotLike } from '../theme/themePersistence';
import { globalThemeSliceRegistry } from '../theme/slice';
import { ensureThemeSlicesRegistered } from '../theme/registerThemeSlices';
import manifest from '../../ai-docs/component-manifest.json';

// LAWS.md T46 (issue #1153): every runtime list that mirrors a union equals
// that union exactly, in both directions, and `tsc` checks it. The oracle is
// the union type itself (the single source of truth); nothing here is read
// from the code that holds the private lists.
//
// Technique: a `Record<Union, true>` literal in this file is exhaustive AND
// closed (a missing key and an extra key are both compile errors), so it is
// a tsc-proven runtime list of exactly the union's members. The private
// mirrors are then compared to that list at runtime (themePersistence's
// snapshot validator, the manifest's event channels), and the type-level
// facts (`expectTypeOf(...).toEqualTypeOf`) pin the union <-> list element
// types. `tsc` fails the build if a union gains a member without this file
// (and therefore without a reviewer looking at every mirror) being updated.

const HARMONY: Record<HarmonyMode, true> = {
  monochromatic: true,
  analogous: true,
  'split-complementary': true,
  triadic: true,
  tetradic: true,
  'protan-safe': true,
  'deutan-safe': true,
  'tritan-safe': true,
};
const PADDING: Record<PaddingMode, true> = { none: true, xs: true, sm: true, md: true, lg: true, xl: true };
const MARGIN: Record<MarginMode, true> = { none: true, xs: true, sm: true, md: true, lg: true, xl: true };
const RADIUS: Record<CornerRadiusMode, true> = { none: true, xs: true, sm: true, md: true, lg: true, xl: true };
const SHADOW: Record<ShadowMode, true> = { none: true, sm: true, md: true, lg: true };
const SURFACE_CONTRAST: Record<Size3, true> = { sm: true, md: true, lg: true };
// Every AIEventMap key, tsc-checked in both directions.
const EVENTS: Record<EventKey, true> = {
  'theme:changed': true, 'element:resized': true, 'element:intersected': true, 'element:mutated': true, 'viewport:resized': true,
  'popup:shown': true, 'popup:hidden': true, 'drawer:shown': true, 'drawer:hidden': true, 'modal:shown': true, 'modal:hidden': true,
  'alertdialog:shown': true, 'alertdialog:hidden': true, 'collapsible:opened': true, 'collapsible:closed': true,
  'form:submitted': true, 'form:validated': true, 'form:errored': true,
  'toast:shown': true, 'toast:updated': true, 'toast:added': true, 'toast:expired': true, 'toast:dismissed': true, 'toast:action_clicked': true,
  'clipboard:copied': true, 'clipboard:failed': true, 'error:boundary': true, 'tooltip:shown': true, 'tooltip:hidden': true,
  'hovercard:shown': true, 'hovercard:hidden': true, 'accordion:opened': true, 'accordion:closed': true,
  'tree:expanded': true, 'tree:collapsed': true, 'menu:opened': true, 'menu:closed': true, 'menu:item_selected': true,
  'commandpalette:open': true, 'commandpalette:shown': true, 'commandpalette:hidden': true, 'commandpalette:item_selected': true,
  'select:changed': true, 'combobox:changed': true, 'fileupload:changed': true, 'slider:changed': true, 'rangeslider:changed': true,
  'toggle:changed': true, 'rating:changed': true, 'datepicker:changed': true, 'calendar:changed': true, 'daterangepicker:changed': true,
  'rangecalendar:changed': true, 'alert:dismissed': true, 'timefield:changed': true, 'numberfield:changed': true,
  'checkboxgroup:changed': true, 'otpfield:changed': true, 'togglegroup:changed': true, 'progress:changed': true,
  'carousel:changed': true, 'tab:changed': true, 'filmstrip:changed': true, 'viewer:item_changed': true, 'viewer:shown': true,
  'viewer:hidden': true, 'stepper:changed': true, 'datatable:sorted': true, 'datatable:filtered': true, 'datatable:paginated': true,
  'datatable:selection_changed': true, 'pagination:changed': true, 'datatable:row_clicked': true, 'datatable:row_command': true,
  'datatable:density_changed': true, 'datatable:end_reached': true, 'datatable:exported': true, 'datatable:refresh': true,
  'datatable:load_error': true, 'datatable:columns_changed': true, 'datatable:row_edit_started': true, 'datatable:row_edit_saved': true,
  'datatable:row_edit_cancelled': true, 'log:cleared': true, 'route:navigate': true, 'auth:unauthorized': true, 'locale:changed': true,
  'layout:domain:created': true, 'splitter:split_changed': true, 'layout:corners:squared': true,
};

const keys = <T extends string>(r: Record<T, true>): T[] => Object.keys(r) as T[];

// Type-level: list element type === union, both directions.
expectTypeOf<keyof typeof HARMONY>().toEqualTypeOf<HarmonyMode>();
expectTypeOf<keyof typeof PADDING>().toEqualTypeOf<PaddingMode>();
expectTypeOf<keyof typeof MARGIN>().toEqualTypeOf<MarginMode>();
expectTypeOf<keyof typeof RADIUS>().toEqualTypeOf<CornerRadiusMode>();
expectTypeOf<keyof typeof SHADOW>().toEqualTypeOf<ShadowMode>();
expectTypeOf<keyof typeof EVENTS>().toEqualTypeOf<EventKey>();
// ThemeParameters.harmonyMode (the Theme Editor's and snapshot's carrier)
// accepts exactly the union.
expectTypeOf<NonNullable<ThemeParameters['harmonyMode']>>().toEqualTypeOf<HarmonyMode>();
// ThemeParameters.surfaceContrast is a size step, Size3 (#1253).
expectTypeOf<NonNullable<ThemeParameters['surfaceContrast']>>().toEqualTypeOf<Size3>();

const snapshotWith = (parameters: Record<string, unknown>) => ({ schemaVersion: 1, parameters });

describe('T46: runtime lists mirroring a union equal it (type-checked)', () => {
  it('themePersistence snapshot enum maps accept exactly the union members', () => {
    const cases: Array<[string, Record<string, true>]> = [
      ['harmonyMode', HARMONY],
      ['paddingMode', PADDING],
      ['marginMode', MARGIN],
      ['cornerRadiusMode', RADIUS],
      ['shadowMode', SHADOW],
      ['surfaceContrast', SURFACE_CONTRAST],
    ];
    for (const [field, list] of cases) {
      for (const member of Object.keys(list)) {
        expect(isThemeSnapshotLike(snapshotWith({ [field]: member })), `${field}=${member} must be accepted`).toBe(true);
      }
      expect(isThemeSnapshotLike(snapshotWith({ [field]: '__not-a-member__' })), `${field} must reject a non-member`).toBe(false);
    }
  });

  it('every AIEventMap channel is in the manifest and vice versa', () => {
    const fromManifest = (manifest as { eventBus: { channels: { name: string }[] } }).eventBus.channels.map(c => c.name).sort();
    expect(fromManifest).toEqual(keys(EVENTS).sort());
  });

  it('every registered slice fieldVars key is a key of that slice state', () => {
    ensureThemeSlicesRegistered();
    const slices = globalThemeSliceRegistry.getAll();
    expect(slices.length).toBeGreaterThan(0);
    for (const slice of slices) {
      if (!slice.fieldVars || typeof slice.defaultState !== 'object' || slice.defaultState === null) continue;
      const stateKeys = Object.keys(slice.defaultState as object);
      for (const k of Object.keys(slice.fieldVars)) {
        expect(stateKeys, `slice '${slice.id}' fieldVars key '${k}'`).toContain(k);
      }
    }
  });
});
