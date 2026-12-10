/**
 * Issue #1242, step 0b ruling 6: `custom` is display only; choosing it does nothing.
 *
 * The real Select makes a disabled option unreachable from the DOM, so the editor's
 * value-change handler never receives 'custom' through it. This file replaces the
 * `ThemeEditorFieldRow` (the Select wrapper) with a stub that exposes its `onChange`, and
 * drives the handler with 'custom' directly: the factors must stay as they were.
 */
import { useEffect } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { ThemeEditor } from '../components/ThemeEditor/ThemeEditor';

vi.mock('../components/ThemeEditor/ThemeEditorFieldRow', () => ({
  FieldRow: ({ label, onChange }: { label: string; onChange: (v: string) => void }) => (
    <button type="button" data-testid={`row-${label}`} onClick={() => onChange((window as unknown as { __pick: string }).__pick)}>
      {label}
    </button>
  ),
}));

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as never;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

let live: ReturnType<typeof useTheme> | undefined;
const Probe = () => {
  const theme = useTheme();
  useEffect(() => {
    live = theme;
  });
  return null;
};

describe('Theme Editor: choosing custom is a no-op', () => {
  it('the handler given "custom" leaves factors that match no kit unchanged', () => {
    const start = { xs: 0.35, sm: 0.8, lg: 1.35, xl: 2.45 };
    render(
      <ThemeProvider initialParameters={{ stepFactors: start } as never}>
        <Probe />
        <ThemeEditor />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByText(/Density, Spacing & Elevation/));
    (window as unknown as { __pick: string }).__pick = 'custom';
    fireEvent.click(screen.getByTestId('row-Step Spread'));
    expect(live!.parameters.stepFactors).toEqual(start);
  });
});
