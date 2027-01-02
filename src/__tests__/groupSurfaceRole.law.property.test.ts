/**
 * Spike #1307, trouble spot 5: a surface-dependent fill is a group over a finite set of surface ROLES, not a
 * color. `roleFillGroup` maps the slice's own option names into `SURFACE_ROLES`; the emission is a reference to a
 * surface token (or `transparent`), never a literal, so the theme (and the DOM fold that rebinds the surface under
 * a container) decides the color. The closed-term law over every grouped slice is in `closedTerm.law.property.test.ts`.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { roleFillGroup, surfaceFill, surfaceRoleTokens, SURFACE_ROLES, type SurfaceRole } from '../theme/groups/surfaceRoleGroup';
import { cardGrouped } from '../components/Card/CardSlice';
import { tableGrouped } from '../components/DataTable/DataTableSlice';
import { checkGroup, groupCfg } from './testUtils/groupLaws';

const fill = roleFillGroup({ var: '--x-fill', field: 'paint', options: { none: 'none', tone: 'container', raised: 'level-2' }, defaultOption: 'none' });

// A role outside the closed set is a type error.
export const badRole = () =>
  roleFillGroup({
    var: '--x-fill',
    field: 'paint',
    // @ts-expect-error 'blue' is not a surface role
    options: { none: 'none', tone: 'blue' },
    defaultOption: 'none',
  });
// The default must be one of the options.
export const badDefault = () =>
  // @ts-expect-error 'loud' is not an option
  roleFillGroup({ var: '--x-fill', field: 'paint', options: { none: 'none' }, defaultOption: 'loud' });

checkGroup('roleFillGroup', fill, fc.record({ paint: fc.constantFrom('none', 'tone', 'raised') }), fc.record({ paint: fc.constantFrom('toString', '__proto__', 'constructor', 'level-2', 'container') }));

const REFERENCE = /^(transparent|var\(--ai-color-surface(-container|-[0-3])?(, #[0-9a-f]{6})?\))$/;

describe('surface roles are a closed set that emits only surface references', () => {
  it('surfaceFill is total over the roles, and writes transparent or a surface token, never a literal color', () => {
    for (const role of SURFACE_ROLES) expect(surfaceFill(role), role).toMatch(REFERENCE);
    expect(surfaceFill('none')).toBe('transparent');
  });

  it('distinct roles are distinct fills (no two roles collapse into one)', () => {
    expect(new Set(SURFACE_ROLES.map(surfaceFill)).size).toBe(SURFACE_ROLES.length);
  });

  it('every token a role reads is one of the theme\'s surface tokens', () => {
    expect(surfaceRoleTokens().sort()).toEqual(
      ['--ai-color-surface', '--ai-color-surface-container', '--ai-color-surface-0', '--ai-color-surface-1', '--ai-color-surface-2', '--ai-color-surface-3'].sort(),
    );
  });

  it('a role group emits the role of its option, for every option', () => {
    const roles: Record<string, SurfaceRole> = { none: 'none', tone: 'container', raised: 'level-2' };
    for (const [option, role] of Object.entries(roles)) expect(fill.emit({ paint: option as 'none' })['--x-fill']).toBe(surfaceFill(role));
  });

  it('an option name that is an Object.prototype key is not an option', () => {
    expect(fill.normalize({ paint: 'toString' })).toEqual({ paint: 'none' });
    expect(fill.normalize({ paint: '__proto__' })).toEqual({ paint: 'none' });
  });
});

describe('the ported fills', () => {
  it('Card header: none is transparent, tone is the container surface', () => {
    expect(cardGrouped.emit(cardGrouped.defaultState)['--ai-card-header-bg']).toBe(surfaceFill('none'));
    expect(cardGrouped.emit({ ...cardGrouped.defaultState, headerPaint: { paint: 'tone' } })['--ai-card-header-bg']).toBe(surfaceFill('container'));
  });

  it('DataTable stripes: off is transparent, on is the container surface, and surface mode writes nothing for on', async () => {
    const on = { ...tableGrouped.defaultState, stripes: { on: true } };
    const off = { ...tableGrouped.defaultState, stripes: { on: false } };
    expect(tableGrouped.emit(on)['--ai-table-stripe-bg']).toBe(surfaceFill('container'));
    expect(tableGrouped.emit(off)['--ai-table-stripe-bg']).toBe(surfaceFill('none'));
    const surface = { separation: 'surface' } as never;
    await fc.assert(
      fc.property(fc.boolean(), (value) => {
        const v = tableGrouped.emit({ ...tableGrouped.defaultState, stripes: { on: value } }, surface)['--ai-table-stripe-bg'];
        expect(v).toBe(value ? null : surfaceFill('none'));
      }),
      groupCfg,
    );
  });
});
