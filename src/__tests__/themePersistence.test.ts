import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { setTo } from '../theme/patchAlgebra';
import { captureThemeSnapshot, applyThemeSnapshot, isThemeSnapshotLike } from '../theme/themePersistence';

function renderTheme() {
  return renderHook(() => useTheme(), { wrapper: ThemeProvider });
}

describe('isThemeSnapshotLike', () => {
  it('accepts a minimal valid snapshot', () => {
    expect(isThemeSnapshotLike({ schemaVersion: 1 })).toBe(true);
  });

  it('accepts a snapshot with parameters and slice states', () => {
    expect(
      isThemeSnapshotLike({
        schemaVersion: 1,
        parameters: { baseColor: { h: 1, s: 2, v: 3 } },
        sliceStates: { table: { density: setTo({ step: 'sm' }) } },
      })
    ).toBe(true);
  });

  it('rejects non-objects', () => {
    expect(isThemeSnapshotLike(null)).toBe(false);
    expect(isThemeSnapshotLike(undefined)).toBe(false);
    expect(isThemeSnapshotLike('a string')).toBe(false);
    expect(isThemeSnapshotLike(42)).toBe(false);
  });

  it('rejects a missing or wrong schemaVersion', () => {
    expect(isThemeSnapshotLike({})).toBe(false);
    expect(isThemeSnapshotLike({ schemaVersion: 2 })).toBe(false);
    expect(isThemeSnapshotLike({ schemaVersion: '1' })).toBe(false);
  });

  it('rejects a known field that is present but not an object', () => {
    expect(isThemeSnapshotLike({ schemaVersion: 1, sliceStates: { table: 'not an object' } })).toBe(false);
    expect(isThemeSnapshotLike({ schemaVersion: 1, sliceStates: 'nope' })).toBe(false);
    expect(isThemeSnapshotLike({ schemaVersion: 1, parameters: 'nope' })).toBe(false);
  });
});

describe('captureThemeSnapshot / applyThemeSnapshot round trip', () => {
  it('captures the live theme state and re-applies it correctly after a reset', () => {
    const { result } = renderTheme();

    act(() => {
      result.current.setBaseColor({ h: 42, s: 60, v: 70 });
      result.current.setSliceState('table', { density: setTo({ step: 'sm' }) });
    });

    const snapshot = captureThemeSnapshot(result.current, 'My Theme');
    expect(snapshot.schemaVersion).toBe(1);
    expect(snapshot.name).toBe('My Theme');
    expect(snapshot.parameters?.baseColor).toEqual({ h: 42, s: 60, v: 70 });
    // A grouped slice persists as a patch: every group set to its live value.
    expect(snapshot.sliceStates?.table?.density).toEqual(setTo({ step: 'sm' }));

    act(() => {
      result.current.setBaseColor({ h: 0, s: 0, v: 0 });
      result.current.setSliceState('table', { density: setTo({ step: 'lg' }) });
    });
    expect(result.current.parameters.baseColor).toEqual({ h: 0, s: 0, v: 0 });

    act(() => {
      applyThemeSnapshot(result.current, snapshot);
    });

    expect(result.current.parameters.baseColor).toEqual({ h: 42, s: 60, v: 70 });
    expect(result.current.sliceStates.table.density).toEqual({ step: 'sm' });
  });

  it('a partial snapshot (e.g. a preset with only parameters) leaves other slice states untouched', () => {
    const { result } = renderTheme();

    act(() => {
      result.current.setSliceState('table', { density: setTo({ step: 'sm' }) });
    });

    act(() => {
      applyThemeSnapshot(result.current, {
        schemaVersion: 1,
        parameters: { baseColor: { h: 200, s: 50, v: 50 } },
      });
    });

    expect(result.current.parameters.baseColor).toEqual({ h: 200, s: 50, v: 50 });
    expect(result.current.sliceStates.table.density).toEqual({ step: 'sm' }); // untouched by the partial snapshot
  });

  it('a snapshot naming only one slice leaves every other slice untouched', () => {
    const { result } = renderTheme();

    act(() => {
      result.current.setSliceState('accordion', { frame: setTo({ variant: 'ghost' }) } as never);
    });

    act(() => {
      applyThemeSnapshot(result.current, {
        schemaVersion: 1,
        sliceStates: { table: { density: setTo({ step: 'sm' }) } },
      });
    });

    expect(result.current.sliceStates.table.density).toEqual({ step: 'sm' });
    expect((result.current.sliceStates.accordion as unknown as { frame: { variant: string } }).frame.variant).toBe('ghost'); // untouched, not named in the snapshot
  });

  it('applying an empty snapshot changes nothing', () => {
    const { result } = renderTheme();

    act(() => {
      result.current.setBaseColor({ h: 99, s: 40, v: 40 });
    });
    const before = result.current.parameters.baseColor;

    act(() => {
      applyThemeSnapshot(result.current, { schemaVersion: 1 });
    });

    expect(result.current.parameters.baseColor).toEqual(before);
  });
});
