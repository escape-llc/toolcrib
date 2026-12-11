#!/usr/bin/env node
/**
 * Renders ai-docs/templates/CORE.md.hbs into ai-docs/CORE.md, using the
 * same source-derived data as scripts/generate-manifest.js (via
 * scripts/lib/extract.js) — so the two documents can't independently drift
 * from source, or from each other, the way CORE.md's hand-written
 * Component Reference / Theme Slices / Event Bus tables previously could
 * (confirmed: CORE.md was missing 9 of 32 real event channels and 4 of 20
 * real components before this generator existed).
 *
 * What's generated vs. authored:
 *  - Component Reference tables: fully generated from
 *    extract.js's generateComponents() (name/slots/props/description),
 *    grouped by the required `@manifestCategory` tag. Deliberately uniform
 *    columns across all five categories (Component/Slots/Props/
 *    Description) rather than the old hand-written per-category column
 *    sets (e.g. Overlays' old "Bus Events" column) — the manifest has no
 *    structured "which events does component X emit" field to render
 *    that from without inventing a second authored mapping; the
 *    trade-off is intentional, not an oversight.
 *  - Z-Index table: Tier/Value generated from zIndexScale; "Used By" is
 *    authored in Z_INDEX_USAGE below (mirrors MANUAL_IMPORT_OVERRIDES'
 *    pattern in extract.js) — generation fails outright if a tier is
 *    missing an entry, so the *structure* can't silently drift even
 *    though the *prose* is still hand-written.
 *  - Event Bus table: name/payload generated from eventBus.channels;
 *    a handful of channels get an authored extra note (EVENT_NOTES
 *    below), same pattern as Z_INDEX_USAGE.
 *  - Anti-Patterns table ("anti-patterns" section): a handful of rows with
 *    no single owning component (a structural convention, or a small set
 *    of components sharing one combined message with no natural
 *    per-component split) are authored in STATIC_ANTI_PATTERNS below; the
 *    rest are generated from any component carrying BOTH
 *    `@manifestAntiPatternAvoid` and `@manifestAntiPatternInstead` —
 *    closes the same "shipped with a @manifest tag but no corresponding
 *    doc row" gap the Component Reference/Event Bus tables were built to
 *    close (see AGENTS.md).
 *  - Theme Slices sentence: generated from themeSystem.slices.
 *  - Everything else (Root Setup, Core Principles, "layout-auto"/
 *    "theme-system"/"theme-slices" prose, code samples): static template
 *    content — no source-of-truth to derive it from, so it's authored
 *    directly in the .hbs file, not templated. (Section *numbers* like
 *    "§3" above are deliberately never hand-typed anywhere, including in
 *    this comment — see CORE_SECTIONS/`sectionNum` below for why, and
 *    reference a section by its CORE_SECTIONS key instead.)
 *
 * Also renders ai-docs/templates/examples/*.md.hbs into ai-docs/examples/
 * — narrative walkthroughs of the toolkit's bespoke, no-training-data-prior
 * mechanisms (overrides+StyleDomain composition, event bus sticky replay,
 * the z-index scale, Splitter's imperative bus command). The prose is
 * hand-authored (no source-of-truth to derive a "why" from), but each
 * template interpolates the specific facts it quotes (a prop's type, an
 * event's payload, a Z_INDEX value) from the same extract.js data as
 * everything above, so a renamed prop/event/tier fails `--check` instead
 * of silently leaving the example stale.
 *
 * Also renders llms.txt and llms-full.txt at the repo root (alongside
 * README.md/LICENSE, not under ai-docs/ — matches the llms.txt spec's
 * site-root expectation; there's no hosted docs site to nest under).
 * These are a different audience than everything else this file renders:
 * ai-docs/ is aimed at an AI that has *already* vendored toolcrib into a
 * consumer app and needs usage guidance; llms.txt is aimed at an LLM
 * encountering the toolcrib project itself for the first time (a search, a
 * GitHub browse, an agent doing research) — pre-adoption discovery, not
 * post-adoption reference. llms.txt itself follows the llmstxt.org spec
 * (H1, one blockquote summary, H2-sectioned link lists, a specially-named
 * `## Optional` section for droppable-when-context-is-limited links) via
 * ai-docs/templates/llms-txt.hbs, with a handful of source-derived facts
 * (component count, category list, event channel count) interpolated in so
 * the summary can't silently drift the way README.md's own hand-typed
 * component count already could (a separate, pre-existing risk this
 * doesn't fix). llms-full.txt has no template at all — it's the
 * community-convention "everything inlined in one file" companion (not
 * part of the formal spec), built by pure concatenation of already-
 * generated/authored content (README.md + this run's own CORE.md render +
 * NEW_APP.md + REFACTOR_APP.md) rather than authoring prose a third time.
 *
 * Usage:
 *   node scripts/generate-docs.js            # check mode (default) — exits 1 on drift
 *   node scripts/generate-docs.js --check     # same, explicit
 *   node scripts/generate-docs.js --write     # regenerate ai-docs/CORE.md + ai-docs/examples/*.md in full
 */
import fs from 'node:fs';
import path from 'node:path';
import Handlebars from 'handlebars';
import {
  ROOT,
  generateZIndexScale,
  generateThemeSlices,
  generateEventChannels,
  generateComponents,
  generateSupportedHarmonies,
  generateThemeParametersFields,
  VALID_CATEGORIES,
  CATEGORY_SLUGS,
} from './lib/extract.js';
import { toToon } from './lib/toon.js';
import { GUARANTEES } from './lib/manifestContracts.js';
import { renderDetect, validateAntiPatternComponents } from './lib/auditDetect.js';
import lintPlugin from '../eslint-rules/index.js';

// Vendored lint rule names, which a `lint:<rule>` detect must name (#1178).
const LINT_RULE_NAMES = Object.keys(lintPlugin.rules);

const TEMPLATE_PATH = path.join(ROOT, 'ai-docs', 'templates', 'CORE.md.hbs');
const CORE_MD_PATH = path.join(ROOT, 'ai-docs', 'CORE.md');
const EXAMPLES_TEMPLATE_DIR = path.join(ROOT, 'ai-docs', 'templates', 'examples');
const EXAMPLES_OUTPUT_DIR = path.join(ROOT, 'ai-docs', 'examples');

const CORE_TOPICS_OUTPUT_DIR = path.join(ROOT, 'ai-docs', 'core');
const BLOCKS_TEMPLATE_DIR = path.join(ROOT, 'ai-docs', 'templates', 'blocks');
const BLOCKS_OUTPUT_DIR = path.join(ROOT, 'ai-docs', 'blocks');
// blocks/core.md sits in every session's context, so it is held to a budget
// like the llms files; the other two are one-line pointers.
const CORE_BLOCK_SIZE_BUDGET_BYTES = 6 * 1024;
const BLOCK_TEMPLATES = [
  { file: 'core.md.hbs', sizeBudgetBytes: CORE_BLOCK_SIZE_BUDGET_BYTES },
  { file: 'new-app.md.hbs' },
  { file: 'refactor-app.md.hbs' },
];

const LLMS_TXT_TEMPLATE_PATH = path.join(ROOT, 'ai-docs', 'templates', 'llms-txt.hbs');
const LLMS_TXT_PATH = path.join(ROOT, 'llms.txt');
const LLMS_FULL_TXT_PATH = path.join(ROOT, 'llms-full.txt');

// Size budgets, added following Ark UI's "check llms.txt response sizes"
// CI step -- the entire
// point of these two files (see this file's header comment above) is
// being fetched under an agent's context-budget constraint, and nothing
// before this caught silent growth past a sane size as more components/
// docs ship over time. Set with real headroom above the size at the time
// this was added (~2.8KB / ~75KB) -- a growth alarm, not a diet; a
// genuine size regression should still fail loudly rather than pass
// silently just because the budget was set too loose to ever matter.
const LLMS_TXT_SIZE_BUDGET_BYTES = 8 * 1024; // llms.txt is deliberately a short index+links per the llmstxt.org spec, not full content
const LLMS_FULL_TXT_SIZE_BUDGET_BYTES = 200 * 1024; // the "everything inlined" companion, naturally larger but still bounded
const README_PATH = path.join(ROOT, 'README.md');
const NEW_APP_PATH = path.join(ROOT, 'ai-docs', 'NEW_APP.md');
const REFACTOR_APP_PATH = path.join(ROOT, 'ai-docs', 'REFACTOR_APP.md');
const AUDIT_APP_TEMPLATE_PATH = path.join(ROOT, 'ai-docs', 'templates', 'AUDIT_APP.md.hbs');
const AUDIT_APP_PATH = path.join(ROOT, 'ai-docs', 'AUDIT_APP.md');

// CORE.md's own `## N. Title` numbering and internal `§N` cross-references
// are both driven by this ordered key list, via the `sectionNum` helper
// registered in main() below -- not hand-typed in the template. Inserting,
// removing, or reordering a section is now a one-line change here; every
// heading and cross-reference inside CORE.md.hbs (and the example templates
// that also cite one, e.g. `(§{{sectionNum "anti-patterns"}})`) recomputes
// on the next `--write` instead of needing a hand-renumbering pass.
//
// Deliberately scoped to *inside* CORE.md.hbs only -- a real, repo-wide
// grep (not a guess) found ~9 other files (source comments, other ai-docs/
// pages, a CI workflow) that also cite "CORE.md §N" in hand-written prose
// outside this generation pipeline entirely; a Handlebars helper can't
// reach those. Those were converted to name-based references instead
// (`CORE.md's "Anti-Patterns" section`, not `CORE.md §3`) rather than
// pulling more files into this template pipeline just to keep one citation
// each in sync -- a name never goes stale when a section moves, so it's a
// one-time fix rather than a recurring one, and it doesn't force a React
// component or a GitHub Actions workflow to become a rendered doc.
const CORE_SECTIONS = [
  'root-setup',
  'recommended-packages',
  'core-principles',
  'anti-patterns',
  'component-reference',
  'layout-auto',
  'z-index',
  'theme-system',
  'theme-slices',
  'overrides-style-domains',
  'event-bus',
];
const SECTION_NUMBER_BY_KEY = Object.fromEntries(CORE_SECTIONS.map((key, i) => [key, i + 1]));

// Authored "Used By" text per Z_INDEX tier — the tier/value columns are
// generated, this prose isn't. Missing an entry here for a real tier is a
// hard generation error (see assembleZIndexRows), not a silent gap.
const Z_INDEX_USAGE = {
  BASE: 'Cards, Grids, Stacks, Accordion',
  STICKY: 'DataTable headers, sticky Toolbars',
  SPLITTER: 'Splitter resize handles',
  DRAWER: 'Drawer panels, Theme Editor',
  MODAL: 'Modal dialogs',
  DROPDOWN: 'Select dropdowns, Popup, DropdownMenu',
  TOOLTIP: 'Tooltip overlays',
  TOAST: 'Toast notifications',
};

// Authored extra context for a handful of event channels whose meaning
// isn't fully captured by name + payload type alone. Optional — most
// channels have none.
const EVENT_NOTES = {
  'tab:changed':
    '`id` is the `<TabStrip id>` group identifier; sticky (see above), so a `<TabStrip.Panel>` mounted after this fires still gets the current value replayed to it',
  'error:boundary':
    'emitted by `<AIErrorBoundary>` (used internally by `<Modal>`/`<Drawer>`) whenever a child throws during render',
  'route:navigate':
    'a one-shot imperative navigation command, deliberately not sticky; forwarded to a real router via `<RouterAdapterProvider>`/`useRouterBridge()` — see the router-integration example',
};

// Authored rows for anti-patterns with no single owning component — a
// structural convention (ToolcribProvider deliberately has no @manifest
// tag, matching ThemeProvider/ToastProvider's own carve-out, so it can't
// be scanned), a genuine cross-cutting principle owned by no one
// component (z-index/px-vs-rem/color-variables/prop-drilling/style-
// className), or a set of components sharing one combined message with
// no natural per-component split (Modal/Drawer/Popup all equally "manage
// overlay state, portal correctly, use Z_INDEX" — three near-duplicate
// generated rows would be a regression from the one coherent row below,
// not an improvement). Concatenated with the generated, component-derived
// rows in assembleAntiPatternRows() below into one uniform list — mirrors
// Z_INDEX_USAGE/EVENT_NOTES' own "authored prose merged into a row object
// before the template runs" pattern; nowhere in this codebase does a
// Handlebars table mix raw static Markdown rows with a separate {{#each}}
// block for the same table.
const STATIC_ANTI_PATTERNS = [
  {
    avoid: 'Manually wire `<ThemeProvider>` + `<ToastProvider>` + `<ToastContainer>` at the app root',
    detect: "Grep for `<ThemeProvider`, `<ToastProvider` and `<ToastContainer` in app entry files; each should be replaced by one `<ToolcribProvider>`",
    instead: `Use \`<ToolcribProvider>\` — composes all three in the correct order, so there's no separate \`<ToastContainer>\` to forget (see §${SECTION_NUMBER_BY_KEY['root-setup']})`,
  },
  {
    avoid: 'Manually manage overlay open/close with `useState`, create custom popup/modal/drawer components, or use `position: fixed` with manual z-index',
    detect: "Grep for `position: fixed` and for `isOpen`/`setIsOpen` state paired with a backdrop `<div>`; raw `<dialog>` is covered by lint rule `prefer-toolcrib-component`; read each match",
    instead: 'Let `<Modal>`, `<Drawer>`, `<Popup>` manage state internally (or use `aiBus.openModal(id)`) — they portal correctly, handle focus traps/backdrop/light dismiss, and already use the `Z_INDEX` scale',
  },
  {
    avoid: 'Hardcode `z-index` values',
    detect: "lint:no-unexplained-zindex",
    instead: "Use the `Z_INDEX` scale: `import { Z_INDEX } from '#toolcrib'`",
  },
  {
    avoid: 'Use `px` units for spacing, borders, radii',
    detect: "lint:no-literal-style-values",
    instead: 'Use `rem` values. Only `--ai-font-size-base` is in `px`',
  },
  {
    avoid: 'Hardcode colour values (hex, rgb)',
    detect: "lint:no-literal-style-values",
    instead: 'Use CSS variables: `var(--ai-color-primary)`, `var(--ai-color-error)`',
  },
  {
    avoid: 'Prop-drill callbacks through component trees',
    detect: "Read components that receive an `on*` callback only to pass it down unchanged to a child more than one level deep; grep for the same callback name appearing in three or more nested prop lists",
    instead: 'Use `aiBus.emit()` / `useAIEvent()` for cross-tree communication',
  },
  {
    avoid: 'Pass `style={{...}}` or `className="..."` to a toolcrib component',
    detect: "Run the type-check (`tsc --noEmit`): toolcrib components take no `style` or `className`, so each use is a type error. Lint rule `no-style-props-on-components` covers your own components offering those props, and `no-literal-style-values` covers literal values in a raw element's `style`",
    instead:
      `Use that component's \`overrides\` prop (§${SECTION_NUMBER_BY_KEY['overrides-style-domains']}) if it has theme-controlled axes; if what you need genuinely isn't one of them, a plain \`<div>\` is still fine — \`<Block>\` is the same escape hatch with theme-aware background/padding/radius/border defaults`,
  },
  {
    avoid: 'Create your own `ResizeObserver`, `MutationObserver` or `IntersectionObserver`, or a `resize` listener',
    detect: 'lint:no-raw-observer',
    instead:
      'Use the hooks: `useAdaptiveSize` (element size), `useMutationObserver`, `useInView` (visibility, with `rootMargin`/`threshold`), `useViewportSize` (window size). For a layout that depends on the viewport, use a CSS media or container query first',
  },
];

function assembleZIndexRows() {
  const scale = generateZIndexScale();
  return Object.entries(scale).map(([tier, value]) => {
    const usedBy = Z_INDEX_USAGE[tier];
    if (usedBy === undefined) {
      throw new Error(`generate-docs.js: Z_INDEX tier '${tier}' has no Z_INDEX_USAGE entry — add one.`);
    }
    return { tier, value, usedBy };
  });
}

function assembleEventChannelRows() {
  return generateEventChannels().map(({ name, payload }) => ({
    name,
    payload,
    note: EVENT_NOTES[name] ?? null,
  }));
}

function assembleAntiPatternRows() {
  const components = generateComponents();
  validateAntiPatternComponents(components, LINT_RULE_NAMES);
  const generated = components
    .filter((c) => c.antiPatternAvoid && c.antiPatternInstead)
    .map((c) => ({
      avoid: c.antiPatternAvoid,
      detect: renderDetect(c.antiPatternDetect, LINT_RULE_NAMES),
      instead: c.antiPatternInstead,
    }));
  // Static rows first (foundational/structural principles), generated
  // rows after in generateComponents()'s own deterministic (alphabetical
  // by component name) order — same ordering discipline as every other
  // generated list in this file.
  const statics = STATIC_ANTI_PATTERNS.map((r) => ({ ...r, detect: renderDetect(r.detect, LINT_RULE_NAMES) }));
  return [...statics, ...generated];
}

// -------------------------------------------------------------------------
// ai-docs/core/<slug>.md and ai-docs/blocks/*.md (#1001)
//
// The managed block `toolcrib init`/`merge` writes into a consumer's
// AGENTS.md is a small generated index (blocks/core.md), not the whole of
// CORE.md. CORE.md itself is split, at its own `## ` headings, into one topic
// file per section so the detail stays one read away.
// -------------------------------------------------------------------------

// Topic-file slug per CORE_SECTIONS key. Generation fails if the render's
// section count and this map disagree (see splitCoreSections).
const CORE_TOPIC_SLUGS = {
  'root-setup': 'root-setup',
  'recommended-packages': 'packages',
  'core-principles': 'principles',
  'anti-patterns': 'anti-patterns',
  'component-reference': 'components',
  'layout-auto': 'layout-auto',
  'z-index': 'z-index',
  'theme-system': 'theme-vars',
  'theme-slices': 'theme-slices',
  'overrides-style-domains': 'overrides',
  'event-bus': 'event-bus',
};

/** Split the rendered CORE.md at its `## ` headings into topic sections (the preamble is not one). */
function splitCoreSections(coreMdContent) {
  const sections = [];
  for (const line of coreMdContent.split('\n')) {
    if (line.startsWith('## ')) sections.push([line]);
    else if (sections.length > 0) sections[sections.length - 1].push(line);
  }
  if (sections.length !== CORE_SECTIONS.length) {
    throw new Error(
      `generate-docs.js: CORE.md renders ${sections.length} '## ' sections but CORE_SECTIONS lists ${CORE_SECTIONS.length} -- keep them in sync.`
    );
  }
  return sections.map((lines, i) => {
    const key = CORE_SECTIONS[i];
    const heading = lines[0];
    return {
      slug: CORE_TOPIC_SLUGS[key],
      // "## 4. ⛔ Anti-Patterns" -> "Anti-Patterns"
      title: heading.replace(/^##\s+\d+\.\s+[^\w`]*/, '').trim(),
      // Drop the trailing section divider; the file is just the section.
      content: lines.join('\n').replace(/\s*\n---\s*$/, '').trim() + '\n',
    };
  });
}

/**
 * An anti-pattern row's Avoid text cut to its first clause, backticks stripped.
 * A cut inside brackets ("(hex, rgb)") leaves them open, so the closers are
 * appended back rather than shown as a dangling "(hex".
 */
function firstClause(avoid) {
  const clause = avoid.split(/,| or |: /)[0].replace(/`/g, '').trim();
  const closers = { '(': ')', '{': '}', '[': ']' };
  const open = [];
  for (const ch of clause) {
    if (closers[ch]) open.push(closers[ch]);
    else if (open.length > 0 && ch === open[open.length - 1]) open.pop();
  }
  return clause + open.reverse().join('');
}

function assembleCoreBlockData(sections) {
  return {
    antiPatterns: assembleAntiPatternRows().map((r) => firstClause(r.avoid)),
    topics: sections.map(({ slug, title }) => ({ slug, title })),
    categorySlugs: VALID_CATEGORIES.map((c) => CATEGORY_SLUGS[c]).join('|'),
  };
}

function assembleComponentsByCategory() {
  const components = generateComponents();
  const rows = components.map((c) => ({
    name: c.name,
    slots: c.slots && c.slots.length > 0 ? c.slots.map((s) => `\`.${s}\``).join(', ') : '—',
    props: c.props && Object.keys(c.props).length > 0 ? Object.keys(c.props).map((p) => `\`${p}\``).join(', ') : '—',
    description: c.description,
    category: c.category,
  }));
  return VALID_CATEGORIES.map((category) => ({
    category,
    slug: CATEGORY_SLUGS[category],
    components: rows.filter((r) => r.category === category),
  }));
}

/**
 * The verified guarantees, from the manifest's `guarantees`/`states` (declared
 * with @manifestGuarantees/@manifestStates) and the check list in
 * scripts/lib/manifestContracts.js, which formControlContract.test.tsx takes
 * its test titles from. Shared by CORE.md and llms.txt.
 */
function assembleGuaranteeFacts() {
  const components = generateComponents();
  const formContract = components.filter((c) => c.guarantees?.includes('form-contract')).map((c) => c.name);
  const withStates = components.filter((c) => c.states);
  return {
    formContractCount: formContract.length,
    formContractList: formContract.map((n) => `\`${n}\``).join(', '),
    formContractChecks: GUARANTEES['form-contract'].checks,
    formContractCheckCount: GUARANTEES['form-contract'].checks.length,
    formContractTest: GUARANTEES['form-contract'].enforcedBy,
    statesComponentCount: withStates.length,
  };
}

function assembleTemplateData() {
  return {
    ...assembleGuaranteeFacts(),
    componentsByCategory: assembleComponentsByCategory(),
    zIndexRows: assembleZIndexRows(),
    themeSliceIdList: generateThemeSlices()
      .map((s) => `\`${s.id}\``)
      .join(', '),
    eventChannelRows: assembleEventChannelRows(),
    eventChannelsToon: toToon(generateEventChannels()),
    antiPatternRows: assembleAntiPatternRows(),
  };
}

function assembleLlmsTxtData() {
  return {
    componentCount: generateComponents().length,
    categoryList: VALID_CATEGORIES.join(', '),
    eventChannelCount: generateEventChannels().length,
    ...assembleGuaranteeFacts(),
  };
}

// llms-full.txt has no template of its own -- pure concatenation of
// already-generated/authored content. Takes coreMdContent as a parameter
// (rather than re-rendering CORE.md.hbs itself) so there's exactly one
// render of CORE.md per run and both outputs are guaranteed to embed the
// identical content, not two independently-computed renders that could
// theoretically diverge.
// Labeled dividers, not a bare `---` -- CORE.md already uses bare `---` for
// its own internal section breaks, so an unlabeled one here would be
// ambiguous between "a new source document starts here" and "just another
// internal section break."
function llmsFullSection(sourceFile, content) {
  return `<!-- ===== ${sourceFile} ===== -->\n\n${content.trim()}`;
}

function assembleLlmsFullTxt(coreMdContent) {
  const readme = fs.readFileSync(README_PATH, 'utf-8');
  const newApp = fs.readFileSync(NEW_APP_PATH, 'utf-8');
  const refactorApp = fs.readFileSync(REFACTOR_APP_PATH, 'utf-8');
  return [
    llmsFullSection('README.md', readme),
    llmsFullSection('ai-docs/CORE.md', coreMdContent),
    llmsFullSection('ai-docs/NEW_APP.md', newApp),
    llmsFullSection('ai-docs/REFACTOR_APP.md', refactorApp),
    '',
  ].join('\n\n');
}

// -------------------------------------------------------------------------
// ai-docs/examples/ — one small, flat, named-field data object per
// template, mirroring assembleZIndexRows/assembleEventChannelRows/
// assembleComponentsByCategory's own shape above rather than passing raw
// arrays into the template and reaching for Handlebars' generic `lookup`
// helper. Each function pulls only the specific fact its example quotes.
// -------------------------------------------------------------------------

function assembleOverridesExampleFacts() {
  const components = generateComponents();
  const card = components.find((c) => c.name === 'Card');
  const progress = components.find((c) => c.name === 'Progress');
  return {
    cardOverridesType: card.props.overrides.type,
    progressSubthemeType: progress.props.subtheme.type,
  };
}

function assembleEventBusExampleFacts() {
  const tabChanged = generateEventChannels().find((c) => c.name === 'tab:changed');
  return {
    tabChangedPayload: tabChanged.payload,
  };
}

function assembleZIndexExampleFacts() {
  return {
    zIndexModalValue: generateZIndexScale().MODAL,
  };
}

function assembleSplitterExampleFacts() {
  const splitChanged = generateEventChannels().find((c) => c.name === 'splitter:split_changed');
  return {
    splitterSplitChangedPayload: splitChanged.payload,
  };
}

function assembleRouterExampleFacts() {
  const routeNavigate = generateEventChannels().find((c) => c.name === 'route:navigate');
  return {
    routeNavigatePayload: routeNavigate.payload,
  };
}

function assembleWildcardExampleFacts() {
  const elementResized = generateEventChannels().find((c) => c.name === 'element:resized');
  return {
    elementResizedPayload: elementResized.payload,
  };
}

function assembleAuthExampleFacts() {
  const authUnauthorized = generateEventChannels().find((c) => c.name === 'auth:unauthorized');
  return {
    authUnauthorizedPayload: authUnauthorized.payload,
  };
}

// No source-derived facts to interpolate — every code sample in this one
// is hand-written and static (unlike the event-payload examples above).
function assembleSSRThemeExampleFacts() {
  return {};
}

// Same reasoning as assembleSSRThemeExampleFacts — LocaleProvider isn't a
// manifest component and carries no per-event fact worth interpolating.
function assembleLocaleExampleFacts() {
  return {};
}

// Hand-authored one-line description per real ThemeParameters field --
// assembleThemeParametersExampleFacts below asserts this set exactly
// matches generateThemeParametersFieldNames()'s real output, so a field
// renamed/added/removed in source fails generation outright instead of
// silently leaving the example stale (same "generation fails outright"
// discipline as Z_INDEX_USAGE/EVENT_NOTES above and
// validateCategories/validateNoForbiddenProps in generate-manifest.js).
const THEME_PARAMETER_DESCRIPTIONS = {
  baseColor: 'The one color everything else is generated from, as HSVColor ({ h, s, v }) -- not a hex string.',
  harmonyMode: 'Which fixed hue-relationship algorithm derives the secondary/accent hues from baseColor.',
  hueSpread: 'Degrees between generated hues for the modes that use a spread (analogous, split-complementary, tetradic) -- ignored by monochromatic/triadic, which use fixed relationships instead.',
  darkenLightenFactor: 'Global Value-channel multiplier applied across the generated palette -- 1.0 is neutral, >1 lightens, <1 darkens.',
  saturationFactor: 'Global Saturation-channel multiplier applied across the generated palette -- 1.0 is neutral.',
  paddingMode: "Internal container padding density: 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' (or a responsive per-breakpoint config).",
  marginMode: "Spacing between sibling elements: 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' (or a responsive per-breakpoint config).",
  cornerRadiusMode: "Corner rounding: 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' (or a responsive per-breakpoint config).",
  isDarkMode: 'Whether the generated palette targets a dark or light surface -- also gates which direction ensureWCAGContrast nudges text toward.',
  scale: 'Global size multiplier (--ai-scale, default 1) applied to every scale-resolved size; a missing, non-finite or non-positive value falls back to the default.',
  stepFactors: 'Per-step size factors { xs, sm, lg, xl } (md is always 1), each inside its band on a 0.05 grid; a missing or invalid factor falls back per step to the default kit (named kits: default, tight, wide, linear, min, max).',
  surfaceContrast: "How far apart the surface level backgrounds (--ai-color-surface-0 to -3) are: 'sm' | 'md' | 'lg'; a missing or invalid value falls back to the default (md). It does not follow scale or stepFactors.",
  separation: "How containers are told apart: 'border' (the default) draws a line around each; 'surface' drops the line and gives each nesting level a lighter or darker surface instead. Carried by React context, so portaled overlays follow it; a `<SurfaceProvider separation>` sets it for a region. A missing or invalid value falls back to the default.",
};

// Same assert-against-real-source discipline as THEME_PARAMETER_DESCRIPTIONS
// above -- when to reach for each HarmonyMode, keyed by its real value.
const HARMONY_MODE_DESCRIPTIONS = {
  monochromatic: 'One hue throughout, varied only by lightness/saturation. Fits a brief asking for something calm, minimal, or brand-disciplined ("just use our one brand color").',
  analogous: 'Hues near baseColor on the wheel, spread by hueSpread degrees. A safe general-purpose default (the bundled Tailwind preset uses it) -- cohesive without being flat.',
  'split-complementary': 'baseColor plus two hues near its opposite. Fits a brief wanting real contrast/energy without the harsher clash of a direct complementary pair.',
  triadic: 'Three hues evenly spaced around the wheel. Fits a brief explicitly asking for a "vibrant" or "playful" feel.',
  tetradic: 'Four hues, two complementary pairs. The richest/most saturated-feeling option -- fits a brief for something bold, rarely the right default.',
  'protan-safe': 'Roles and the four status colors are kept apart under red-blind (protanopia) vision, at the cost of nudged status hues and more saturated, brighter colors. Fits a brief that names color-blind users or accessibility-first status colors.',
  'deutan-safe': 'Same guarantee for green-blind (deuteranopia) vision, the most common deficiency. Same cost as protan-safe.',
  'tritan-safe': 'Same guarantee for blue-blind (tritanopia) vision. Same cost as protan-safe.',
};

function assertDescriptionsMatchRealValues(descriptions, realValues, sourceLabel) {
  const describedKeys = Object.keys(descriptions);
  const missing = realValues.filter((v) => !describedKeys.includes(v));
  const stale = describedKeys.filter((k) => !realValues.includes(k));
  if (missing.length > 0 || stale.length > 0) {
    throw new Error(
      `${sourceLabel} is out of sync with its real source values -- ` +
        `${missing.length > 0 ? `missing: ${missing.join(', ')}. ` : ''}${stale.length > 0 ? `stale (no longer real): ${stale.join(', ')}.` : ''}`
    );
  }
}

function assembleThemeParametersExampleFacts() {
  const realFields = generateThemeParametersFields();
  assertDescriptionsMatchRealValues(
    THEME_PARAMETER_DESCRIPTIONS,
    realFields.map((f) => f.name),
    'THEME_PARAMETER_DESCRIPTIONS (theme/harmonies.ts ThemeParameters)'
  );

  const realHarmonies = generateSupportedHarmonies();
  assertDescriptionsMatchRealValues(HARMONY_MODE_DESCRIPTIONS, realHarmonies, 'HARMONY_MODE_DESCRIPTIONS (theme/harmonies.ts HarmonyMode)');

  return {
    themeParameterFields: realFields.map((f) => ({
      name: f.name,
      optionalMarker: f.optional ? '?' : '',
      type: f.type,
      description: THEME_PARAMETER_DESCRIPTIONS[f.name],
    })),
    harmonyModes: realHarmonies.map((name) => ({ name, description: HARMONY_MODE_DESCRIPTIONS[name] })),
    themeSliceCount: generateThemeSlices().length,
  };
}

// file: under ai-docs/templates/examples/, rendered to the same basename
// (minus .hbs) under ai-docs/examples/. data: this template's own small
// assembler from above — never the shared assembleTemplateData(), since
// each example only needs a couple of specific facts, not everything
// CORE.md renders.
const EXAMPLE_TEMPLATES = [
  { file: 'overrides-and-style-domains.md.hbs', data: assembleOverridesExampleFacts },
  { file: 'event-bus-sticky-replay.md.hbs', data: assembleEventBusExampleFacts },
  { file: 'z-index-scale.md.hbs', data: assembleZIndexExampleFacts },
  { file: 'splitter-bus-command.md.hbs', data: assembleSplitterExampleFacts },
  { file: 'router-integration.md.hbs', data: assembleRouterExampleFacts },
  { file: 'wildcard-event-monitoring.md.hbs', data: assembleWildcardExampleFacts },
  { file: 'auth-unauthorized.md.hbs', data: assembleAuthExampleFacts },
  { file: 'ssr-theme-injection.md.hbs', data: assembleSSRThemeExampleFacts },
  { file: 'locale-provider.md.hbs', data: assembleLocaleExampleFacts },
  { file: 'theme-parameters-from-brief.md.hbs', data: assembleThemeParametersExampleFacts },
  // Hand-written and static -- no source-derived facts to interpolate.
  { file: 'datatable-odata.md.hbs', data: () => ({}) },
];

function renderTemplate(templatePath, data) {
  const templateSource = fs.readFileSync(templatePath, 'utf-8');
  const template = Handlebars.compile(templateSource, { noEscape: true });
  return template(data);
}

function main() {
  Handlebars.registerHelper('json', (data) => new Handlebars.SafeString(JSON.stringify(data, null, 2)));
  Handlebars.registerHelper('toon', (rows) => new Handlebars.SafeString(toToon(rows)));
  // `{{sectionNum "anti-patterns"}}` -- both CORE.md.hbs's own `## N.`
  // headings and its internal `§N` cross-references resolve through this
  // one shared lookup (see CORE_SECTIONS above), and so can any example
  // template registered below, since helpers are global to this Handlebars
  // instance regardless of which template.compile() call is rendering.
  // Throws on an unknown key rather than silently rendering "undefined" --
  // a typo'd key should fail generation loudly, the same bar
  // assembleZIndexRows/EVENT_NOTES already hold themselves to for a missing
  // authored entry.
  Handlebars.registerHelper('sectionNum', (key) => {
    const n = SECTION_NUMBER_BY_KEY[key];
    if (n === undefined) {
      throw new Error(`sectionNum: unknown CORE.md section key "${key}" -- add it to CORE_SECTIONS in scripts/generate-docs.js.`);
    }
    return n;
  });

  const mode = process.argv.includes('--write') ? 'write' : 'check';

  const coreMdContent = renderTemplate(TEMPLATE_PATH, assembleTemplateData());

  const coreSections = splitCoreSections(coreMdContent);
  const blockData = assembleCoreBlockData(coreSections);

  const targets = [
    { filePath: CORE_MD_PATH, content: coreMdContent, label: 'ai-docs/CORE.md' },
    ...coreSections.map(({ slug, content }) => ({
      filePath: path.join(CORE_TOPICS_OUTPUT_DIR, `${slug}.md`),
      content,
      label: `ai-docs/core/${slug}.md`,
    })),
    ...BLOCK_TEMPLATES.map(({ file, sizeBudgetBytes }) => ({
      filePath: path.join(BLOCKS_OUTPUT_DIR, file.replace(/\.hbs$/, '')),
      content: renderTemplate(path.join(BLOCKS_TEMPLATE_DIR, file), blockData),
      label: `ai-docs/blocks/${file.replace(/\.hbs$/, '')}`,
      sizeBudgetBytes,
    })),
    {
      filePath: AUDIT_APP_PATH,
      content: renderTemplate(AUDIT_APP_TEMPLATE_PATH, { antiPatternRows: assembleAntiPatternRows() }),
      label: 'ai-docs/AUDIT_APP.md',
    },
    {
      filePath: LLMS_TXT_PATH,
      content: renderTemplate(LLMS_TXT_TEMPLATE_PATH, assembleLlmsTxtData()),
      label: 'llms.txt',
      sizeBudgetBytes: LLMS_TXT_SIZE_BUDGET_BYTES,
    },
    {
      filePath: LLMS_FULL_TXT_PATH,
      content: assembleLlmsFullTxt(coreMdContent),
      label: 'llms-full.txt',
      sizeBudgetBytes: LLMS_FULL_TXT_SIZE_BUDGET_BYTES,
    },
    ...EXAMPLE_TEMPLATES.map(({ file, data }) => {
      const outputName = file.replace(/\.hbs$/, '');
      return {
        filePath: path.join(EXAMPLES_OUTPUT_DIR, outputName),
        // HTML comment, not visible in GitHub's rendered markdown preview
        // or a normal reading pass -- only in raw source, exactly the
        // audience that could otherwise mistake this for the file to
        // hand-edit (found live: nothing previously distinguished this
        // generated copy from a hand-authored doc by looking at it).
        // Deliberately NOT added to CORE.md/llms.txt/llms-full.txt --
        // those get pasted verbatim into a CONSUMER's own system prompt
        // (Cursor rules, CLAUDE.md, etc.), where "run npm run
        // generate-docs" would be actively wrong advice, since scripts/
        // is never vendored to a consumer's project at all. These
        // examples are on-demand reference reads (linked from CORE.md's
        // own anti-pattern table), read in THIS repo's own context, so
        // the banner only ever reaches someone who could act on it.
        content: `<!-- Generated from ai-docs/templates/examples/${file} via \`npm run generate-docs\` -- do not hand-edit; edit the .hbs template and regenerate instead. -->\n\n${renderTemplate(path.join(EXAMPLES_TEMPLATE_DIR, file), data())}`,
        label: `ai-docs/examples/${outputName}`,
      };
    }),
  ];

  // Only targets carrying a sizeBudgetBytes (llms.txt/llms-full.txt) are
  // checked -- everything else (CORE.md, the examples) has no size
  // budget of its own, by design; see the constants' own comment above
  // for why these two specifically need one.
  const oversized = targets
    .filter((t) => t.sizeBudgetBytes !== undefined)
    .map((t) => ({ label: t.label, actualBytes: Buffer.byteLength(t.content, 'utf-8'), budgetBytes: t.sizeBudgetBytes }))
    .filter((t) => t.actualBytes > t.budgetBytes);

  if (mode === 'write') {
    for (const dir of [EXAMPLES_OUTPUT_DIR, CORE_TOPICS_OUTPUT_DIR, BLOCKS_OUTPUT_DIR]) fs.mkdirSync(dir, { recursive: true });
    for (const target of targets) {
      fs.writeFileSync(target.filePath, target.content);
    }
    console.log(`Wrote ${targets.length} doc file(s): ai-docs/CORE.md + llms.txt + llms-full.txt + ${EXAMPLE_TEMPLATES.length} example(s) under ai-docs/examples/ + ${coreSections.length} topic(s) under ai-docs/core/ + ${BLOCK_TEMPLATES.length} block(s) under ai-docs/blocks/.`);
    // Warned, not failed -- --write's job is to write; --check (below) is
    // the real CI gate on size the same way it already is on drift.
    for (const t of oversized) {
      console.warn(`Warning: ${t.label} is ${t.actualBytes} bytes, over its ${t.budgetBytes}-byte budget.`);
    }
    return;
  }

  const drifted = [];
  for (const target of targets) {
    if (!fs.existsSync(target.filePath)) {
      drifted.push(`${target.label} (missing)`);
      continue;
    }
    const current = fs.readFileSync(target.filePath, 'utf-8');
    if (current !== target.content) drifted.push(target.label);
  }

  if (oversized.length > 0) {
    console.error(
      `Size budget exceeded for ${oversized.length} file(s):\n` +
        oversized.map((t) => `  ${t.label}: ${t.actualBytes} bytes (budget: ${t.budgetBytes} bytes)`).join('\n')
    );
    console.error(
      `The whole point of these two files is being fetched under an agent's context-budget constraint -- ` +
        `review what grew before raising the budget, don't just raise it.`
    );
    process.exitCode = 1;
  }

  if (drifted.length === 0) {
    if (oversized.length === 0) {
      console.log('ai-docs/CORE.md, ai-docs/core/, ai-docs/blocks/, llms.txt, llms-full.txt, and ai-docs/examples/ all match the templates + source exactly.');
    }
    return;
  }

  console.error(`Doc drift detected in ${drifted.length} file(s):\n  ${drifted.join('\n  ')}`);
  console.error(`Run 'node scripts/generate-docs.js --write' to regenerate, then review the diff.`);
  process.exitCode = 1;
}

main();
