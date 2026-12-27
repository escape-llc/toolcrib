/**
 * LAWS.md T107 (`!important` only in the theme-swap rule and forced-colors rules; L-important) and T108 (variables set
 * by hover, group and pane rules do not reach descendants; L-noinherit).
 * #1308 step 2c, laws L-important and L-noinherit (contract v2, comment 7700418395; amendment A1, comment
 * 7700587908). The CSS read here is that of the rendered <style> elements, after every component in every
 * variant has been rendered and its overlays opened (`testUtils/everyComponent.tsx`).
 *
 * L-important. Toolkit CSS declares `!important` only in the theme-swap rule and in forced-colours rules; a
 * forced-colours rule is one under `@media (forced-colors: active)` (A1, misreading V1).
 * L-noinherit. Every custom property set by a hover, group or pane rule is registered
 * `@property { syntax: '*'; inherits: false }` (contract sections 1 and 2; CSS Properties and Values API). No
 * `initial-value`: it would replace the fallback the inline style supplies.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ToolcribProvider } from '../components/ToolcribProvider/ToolcribProvider';
import { CASES, CASE_COMPONENTS, openCase } from './testUtils/everyComponent';
import { toolkitSheetTexts, rulesOf, propertyRegistrations, isGroupOrPaneSelector } from './testUtils/toolkitSheets';
import type { CssRule } from './testUtils/documentStyles';

const texts = new Set<string>();
let rules: CssRule[] = [];

beforeAll(async () => {
  for (const c of CASES) {
    render(<ToolcribProvider>{c.ui()}</ToolcribProvider>);
    await openCase(c);
    for (const t of toolkitSheetTexts()) texts.add(t);
    cleanup();
  }
  rules = rulesOf(texts);
}, 180_000);

const FORCED = /^@media\s*\(\s*forced-colors\s*:\s*active\s*\)$/;
const importantRules = () => rules.filter((r) => r.declarations.some(([, v]) => /!\s*important/.test(v)));

describe('the catalogue and the sheets are real', () => {
  it('has a case for every component of the manifest', () => {
    const manifest = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'ai-docs', 'component-manifest.json'), 'utf8')) as {
      components: Array<{ name: string }>;
    };
    expect(manifest.components.length).toBeGreaterThan(90);
    expect(manifest.components.map((c) => c.name).filter((n) => !CASE_COMPONENTS.includes(n))).toEqual([]);
  });

  it('collected the provider sheets and the component sheets', () => {
    const selectors = rules.map((r) => r.selector).join('\n');
    for (const part of ['data-ai-theme-swap', '.toolcrib-group', 'data-ai-layout-slot', '.ai-btn', '.ai-focus-ring', '.ai-toast-root', '.ai-accordion-trigger']) {
      expect(selectors).toContain(part);
    }
  });
});

describe('L-important: !important only in the theme-swap rule and in forced-colours rules', () => {
  it('L-important: no other rule of any rendered sheet declares !important', () => {
    const offenders = importantRules()
      .filter((r) => !r.selector.includes('data-ai-theme-swap') && !r.context.some((c) => FORCED.test(c.trim())))
      .map((r) => `${r.context.join(' ')} ${r.selector.replace(/\s+/g, ' ')} { ${r.declarations.filter(([, v]) => v.includes('!')).map(([n]) => n).join(', ')} }`);
    expect([...new Set(offenders)]).toEqual([]);
  });

  it('L-important: the theme-swap rule itself still declares transition: none !important', () => {
    const swap = importantRules().filter((r) => r.selector.includes('data-ai-theme-swap'));
    expect(swap.length).toBeGreaterThan(0);
    expect(swap[0].declarations.some(([n, v]) => n === 'transition' && /^none\s*!\s*important$/.test(v))).toBe(true);
  });
});

/** The variables contract section 1 names. */
const CONTRACT_VARS = ['--ai-corner-tl', '--ai-corner-tr', '--ai-corner-br', '--ai-corner-bl', '--ai-paint-bg', '--ai-paint-color'];

describe('L-noinherit: variables set by hover, group and pane rules do not inherit', () => {
  const setByRules = () =>
    new Set(
      rules
        .filter((r) => /:hover/.test(r.selector) || isGroupOrPaneSelector(r.selector))
        .flatMap((r) => r.declarations.map(([n]) => n))
        .filter((n) => n.startsWith('--'))
    );

  it('L-noinherit: the corner and paint variables are set by hover, group and pane rules', () => {
    expect(CONTRACT_VARS.filter((v) => !setByRules().has(v))).toEqual([]);
  });

  it('L-noinherit: every custom property those rules set, and each contract variable, is registered syntax "*", inherits false, without initial-value', () => {
    const registered = propertyRegistrations(texts);
    expect(registered.size, 'the sheets hold @property rules').toBeGreaterThan(0);
    const bad = [...new Set([...CONTRACT_VARS, ...setByRules()])].filter((name) => {
      const p = registered.get(name);
      return !p || p.inherits !== 'false' || p.syntax !== '*' || p.initialValue !== undefined;
    });
    expect(bad).toEqual([]);
  });
});
