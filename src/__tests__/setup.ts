// The vitest-specific subpath, not the bare '@testing-library/jest-dom' --
// required as of the vitest 5 upgrade (issue tending to Dependabot PRs
// #225/#441): vitest 5 removed the separately-installable `@vitest/expect`
// package this repo's own type augmentations previously targeted (see
// testUtils/axe.ts's matching comment), and jest-dom's plain entry point
// only ever augmented Jest's global `jest.Matchers` namespace, never
// vitest's -- this subpath is jest-dom's own documented vitest integration,
// registering the same matchers via `expect.extend` AND providing the
// correct `declare module 'vitest'` type augmentation in one import.
import '@testing-library/jest-dom/vitest';
import * as axeMatchers from 'vitest-axe/matchers';
import { beforeEach, afterEach, expect } from 'vitest';

// Registers vitest-axe's toHaveNoViolations() matcher centrally, same
// treatment as @testing-library/jest-dom's own matchers above -- every
// component test file's own axe(document.body) assertion (see
// testUtils/axe.ts) relies on this being registered once here, not
// per-file.
expect.extend(axeMatchers);

// jsdom has no layout engine, so it never implements scrollIntoView.
// The Select listbox calls it on mount (to scroll the selected item
// into view) and throws without this — not a corner case, but the thing
// that silently made every Select-based control's dropdown unopenable in
// tests, which is why no test anywhere in this suite previously exercised
// picking an option from a <Select> (FieldRow, plain Select, Combobox's
// underlying list, etc.). Centralized here rather than per-file since it's
// an environment gap, not a component-specific concern.
if (typeof window !== 'undefined' && !window.HTMLElement.prototype.scrollIntoView) {
  window.HTMLElement.prototype.scrollIntoView = () => {};
}

// jsdom also ships no ResizeObserver, IntersectionObserver or matchMedia. Same environment-gap treatment as scrollIntoView
// above: install inert defaults once here, guarded so a real implementation
// (or a test's own vi.stubGlobal / assignment, which replaces the global
// outright) always wins. A test that needs the API ABSENT (fallback path)
// must delete it in its own scope and restore it afterwards.
if (typeof window !== 'undefined') {
  const g = globalThis as unknown as Record<string, unknown>;
  if (!window.ResizeObserver) {
    class ResizeObserverDefault {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    window.ResizeObserver = ResizeObserverDefault as unknown as typeof ResizeObserver;
    g.ResizeObserver = ResizeObserverDefault;
  }
  if (!window.IntersectionObserver) {
    class IntersectionObserverDefault {
      root = null;
      rootMargin = '';
      thresholds: number[] = [];
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    }
    window.IntersectionObserver = IntersectionObserverDefault as unknown as typeof IntersectionObserver;
    g.IntersectionObserver = IntersectionObserverDefault;
  }
  if (!window.matchMedia) {
    window.matchMedia = ((media: string) => ({
      matches: false,
      media,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() {
        return false;
      },
    })) as unknown as typeof window.matchMedia;
  }
  // Element.getAnimations is deliberately NOT defaulted here: with it present, Base UI
  // overlays wait on animation promises that never settle in jsdom (full suite fails),
  // so the few tests that need it stub it in their own scope.
}

// Fail any test that produces unexpected console.error/console.warn output
// instead of letting it print quietly alongside a green checkmark. This is
// the `act()`-warning class from AGENTS.md's own "act() warnings are not
// noise" section, generalized: that section documents 5 real bugs found
// only because someone happened to scroll a CI log looking for exactly
// this, not because anything failed the build. A real console.error/warn
// during a test is either (a) a genuine bug the component is reporting, or
// (b) an expected one a test deliberately triggers — case (b) already has
// an established, sanctioned pattern throughout this suite: scope a
// `vi.spyOn(console, 'error').mockImplementation(() => {})` around just the
// call(s) that produce it, then `mockRestore()`. That pattern composes
// correctly with the wrapper below: a test's own vi.spyOn call replaces
// `console.error`'s current implementation (which is this wrapper) for its
// own scope, so anything it deliberately suppresses never reaches
// `unexpectedConsoleOutput` at all — only console output NO test claimed
// responsibility for trips this gate. A plain reassignment here (not
// vi.spyOn) is deliberate: layering our own vi.spyOn on top of a test's own
// vi.spyOn on the same method is a real footgun (nested mock/restore
// ordering), which a one-time reassignment at module load avoids entirely.
const originalConsoleError = console.error.bind(console);
const originalConsoleWarn = console.warn.bind(console);
let unexpectedConsoleOutput: string[] = [];

console.error = (...args: unknown[]) => {
  unexpectedConsoleOutput.push(`console.error: ${args.map(String).join(' ')}`);
  originalConsoleError(...args);
};
console.warn = (...args: unknown[]) => {
  unexpectedConsoleOutput.push(`console.warn: ${args.map(String).join(' ')}`);
  originalConsoleWarn(...args);
};

beforeEach(() => {
  unexpectedConsoleOutput = [];
});

afterEach(() => {
  const output = unexpectedConsoleOutput;
  unexpectedConsoleOutput = [];
  if (output.length > 0) {
    throw new Error(
      `Test produced ${output.length} unexpected console.error/warn call(s) — either fix the ` +
        `underlying issue, or if this output is genuinely expected, scope a ` +
        `vi.spyOn(console, 'error'/'warn').mockImplementation(() => {}) (with mockRestore() after) ` +
        `around just the call(s) that produce it, per AGENTS.md's "act() warnings are not noise" ` +
        `section.\n\n${output.join('\n')}`
    );
  }
});
