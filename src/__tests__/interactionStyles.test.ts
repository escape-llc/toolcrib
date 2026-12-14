import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { render } from '@testing-library/react';
import { ThemeProvider } from '../theme/themeContext';
import { resolveSize } from '../theme/scale';
import { getAnimationVariables } from '../theme/animation';
import { requireSheet } from './testUtils/documentStyles';

const STYLE_ID = 'toolcrib-interaction-styles';

// ThemeProvider renders this sheet (#1303), so it is read where it lands.
function renderedCSS(): string {
  render(createElement(ThemeProvider, null, createElement('div')));
  return requireSheet(document, STYLE_ID).textContent!;
}

describe('interactionStyles — shared .ai-btn/.ai-tab-trigger/.ai-focus-ring transition rule', () => {
  // Issue #411: the base rule's own `transition` used to be
  // `outline-color` ONLY -- a shorthand `!important` declaration, which
  // wins the whole transition-property/-duration/-timing-function set for
  // any element carrying one of these three classes (cascade never merges
  // two competing `transition` declarations across rules). That silently
  // discarded 14 real components' own inline transitions outright, not
  // just shortened them -- confirmed via direct code read, not assumed.
  // These assertions pin the fixed content directly: jsdom has no real CSS
  // parser/cascade engine (confirmed repeatedly elsewhere in this repo,
  // e.g. themeContext.test.tsx's own SSR notes), so this can only ever
  // check the injected CSS *text* is correct -- not that the cascade
  // actually resolves it a particular way in a real browser. See
  // e2e/interaction-transitions.spec.ts for the real-browser half of this
  // regression coverage.
  // Issue #1047: DateSegment discards inline `style`, so the segment's
  // padding, alignment and text colours live in this class, themed only.
  it('styles .ai-date-segment padding, alignment and placeholder colour from theme variables', () => {
    const css = renderedCSS();
    const base = css.match(/\.ai-date-segment\s*\{([^}]+)\}/)![1];
    expect(base).toContain('padding: 0 0.0625rem');
    expect(base).toContain('text-align: end');
    expect(base).toContain('color: var(--ai-color-text');
    const placeholder = css.match(/\.ai-date-segment\[data-placeholder\]\s*\{([^}]+)\}/)![1];
    expect(placeholder).toContain('color: var(--ai-color-text-muted');
  });

  it('extends transition-property beyond outline-color to the real visual properties components need', () => {
    const css = renderedCSS();

    // The base rule block (immediately after the :focus-visible/outline
    // longhand-form comment) -- isolate it so an unrelated `outline-color`
    // mention elsewhere in the file (e.g. the :focus-visible rule below
    // it) can't produce a false pass.
    const baseRuleMatch = css.match(/\.ai-btn,\s*\.ai-tab-trigger,\s*\.ai-focus-ring\s*\{([^}]+)\}/);
    expect(baseRuleMatch).not.toBeNull();
    const baseRule = baseRuleMatch![1];

    expect(baseRule).toContain('transition-property:');
    // #1308 A4: the colour/shadow/outline list comes from the theme's own
    // variable and is not hard-coded a second time as its fallback.
    expect(baseRule).toContain('var(--ai-theme-transition-properties)');
    const ambient = getAnimationVariables()['--ai-theme-transition-properties'].split(',').map((p) => p.trim());
    for (const property of ['background-color', 'border-color', 'color', 'box-shadow', 'outline-color']) {
      expect(ambient, property).toContain(property);
    }
    // Appended as fixed literals (issue #411's own reasoning: functional
    // requirements for THIS shared class specifically -- Combobox's
    // corner-squaring morph, :active's press-scale -- not general ambient
    // color theming a consumer might reasonably trim from
    // --ai-theme-transition-properties).
    expect(baseRule).toContain('border-radius');
    expect(baseRule).toContain('transform');
    // Still !important -- this is the ONE place that needs to win over a
    // component's own inline style (e.g. Collapsible/Checkbox/RadioGroup/
    // Rating's `all: 'unset'`), not spread onto every consumer individually.
    expect(baseRule).toMatch(/transition-property:[^;]+!important/);
    // #1308 A6: closed timing terms, the theme always emits these.
    expect(baseRule).toMatch(/transition-duration:\s*var\(--ai-duration-normal\)\s*!important/);
    expect(baseRule).toMatch(/transition-timing-function:\s*var\(--ai-easing\)\s*!important/);
  });

  it('does not regress the pre-existing outline/outline-offset declarations', () => {
    const css = renderedCSS();

    // #1232: the ring is the thickness md calc, with no provider-only variable.
    const ring = resolveSize('thickness', 'md');
    expect(css).toContain(`outline: ${ring} solid transparent !important;`);
    expect(css).toContain(`outline-offset: ${ring};`);
    expect(css).toMatch(/\.ai-btn:focus-visible,[\s\S]*?outline-color: var\(--ai-color-focus-ring, #3b82f6\) !important;/);
  });

  it('leaves the :active press-scale and .ai-menu-item hover rules untouched', () => {
    const css = renderedCSS();

    expect(css).toContain('transform: var(--ai-transform-active, scale(0.98));');
    expect(css).toContain('.ai-menu-item[data-highlighted]');
  });
});
