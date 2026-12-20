/**
 * #1308 step 8, batch 8a: the Theme Editor baseline. 8b and 8c rebuild the slice controls and must keep this file and its
 * fixture unchanged.
 *
 * Oracle: `fixtures/editorPre1308s8a.json`, the editor at e79e680 (see its generator). It goes through `<ThemeEditor>`
 * only, never `sliceEditorControls.tsx` (which 8c deletes). Per slice section and conditional state it pins: the section's
 * text in order, every control's type, label, help text, option labels and order, slider bounds and value text, and the
 * `setSliceState` calls of each interaction (every option, a switch or checkbox click, the slider keys). The outline pins
 * which sections exist and their order. The `useTheme` wrapper below only feeds a state in and records the calls out.
 *
 * Not covered: the hand-written global controls (palette, density, harmony), which are not slice controls (ruling D4).
 */
import { describe, it, expect, vi } from 'vitest';
import baseline from './fixtures/editorPre1308s8a.json';
import { captureCase, captureOutline, casesOf, sectionIds, type Harness } from './testUtils/slicesBatch8a';

const harness = vi.hoisted(() => ({ state: {}, log: [] }) as Harness);
vi.mock('../theme/themeContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../theme/themeContext')>();
  return {
    ...actual,
    useTheme: () => {
      const theme = actual.useTheme();
      return { ...theme, sliceStates: { ...theme.sliceStates, ...harness.state }, setSliceState: (id: string, patch: unknown) => void harness.log.push({ id, patch }) };
    },
  };
});

const sections = baseline.sections as unknown as Record<string, Record<string, unknown>>;
const cases = Object.entries(sections).flatMap(([id, byName]) => Object.keys(byName).map((name) => ({ id, name })));

describe('the Theme Editor baseline', () => {
  it('has the same sections, in the same order', () => {
    const outline = captureOutline();
    expect(outline).toEqual(baseline.outline);
    expect(sectionIds(outline).sort()).toEqual(Object.keys(sections).sort());
  });

  it('the fixture holds every conditional state', () => {
    expect(cases.length).toBeGreaterThan(Object.keys(sections).length);
    for (const [id, byName] of Object.entries(sections)) expect(Object.keys(byName), id).toEqual(casesOf(id).map(([name]) => name));
  });

  it.each(cases)('$id, $name: the same controls and the same emitted patches', { timeout: 60_000 }, async ({ id, name }) => {
    const overrides = casesOf(id).find(([n]) => n === name)![1];
    expect(await captureCase(harness, id, overrides)).toEqual(sections[id][name]);
  });
});
