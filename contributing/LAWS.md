# Register of laws

The register `TEST_FIRST.md` asks for. Each entry is a law the code must obey and its source outside the code. Coverage says whether a test checks the law:
- **law**: a test checks it generally (property test, exhaustive sweep, or a loop over every real instance).
- **example**: only hand-picked examples.
- **none**: no test checks it.

A law covered by **example** or **none** is a backlog item: when it gets an issue, put the number in the Backlog column. When a test author adds a law test, they update Coverage in the same PR. A source of "the code does this" doesn't count; those are listed under [Narration only](#narration-only-not-laws) and are not encoded as laws.

First compiled 2026-12-04 from four read-only scans, one per area. Coverage was verified by reading the tests, and the claims that changed a ranking were spot-checked. Tier 1 entries (the most valuable gaps) carry a backlog issue.

## Theme and color (`src/theme`)

| ID | Object | Law | Source outside the code | Coverage | Backlog |
|---|---|---|---|---|---|
| T01 | `hsv.ts` `hsvToRGB01` | Standard HSV→RGB. Channels are in [0,1], max(rgb)=V, max−min=V·S | HSV definition (Smith 1978); CSS Color 4 §7 | law (`hsvConversions.law.property.test.ts`, via `getHSVLuminance`; the function is not exported) | #1076 |
| T02 | `hexToHSV` | hex→HSV→RGB returns the original 8-bit triple; grey gives s=0; `#abc` ≡ `#aabbcc` | CSS Color 4 hex notation; HSV definition | law (`hsvConversions.law.property.test.ts`, all 2^24 hex values) | #1076 |
| T03 | `hsvToCSS` | The emitted `hsl()` is the same color as the HSV, within rounding (L=V(1−S/2)) | CSS Color 4 `hsl()`; HSV/HSL identity | law (`hsvConversions.law.property.test.ts`) | #1076 |
| T04 | `getHSVLuminance` | WCAG relative-luminance formula and weights; Y(black)=0, Y(white)=1 | WCAG 2.1 "relative luminance" | law for range [0,1]; example for the formula | |
| T05 | `getHSVLuminance` | Y never falls as V rises (fixed h,s), and at V=100 never rises as S rises. `ensureWCAGContrast`'s bisection depends on this | Follows from the WCAG formula (each channel linear in V, gamma monotone) | law (`luminance.law.property.test.ts`; exact monotonicity held, dense sweep plus fixed-seed properties, no tolerance needed) | #1077 |
| T06 | `getHSVContrastRatio` | In [1,21]; symmetric; ratio(c,c)=1 | WCAG 2.1 "contrast ratio" | law for range; example for symmetry and identity | |
| T07 | `normalizeHSV` | h∈[0,360), s,v∈[0,100], never NaN for finite input | CSS Color 4 hue is an angle | law (`hsv.property.test.ts`) | |
| T08 | `normalizeHSV` | Idempotent; h and h+360k normalize alike | Idempotence; angle periodicity | law (`hsvAlgebra.law.property.test.ts`) | |
| T09 | `shiftHue` | shift(a)∘shift(b)=shift(a+b) mod 360; shift(0)=id; s,v unchanged | Circle group action | law (`hsvAlgebra.law.property.test.ts`) | |
| T10 | `adjustSaturation`/`adjustValue`/`applyDarkenLighten` | Clamped to [0,100]; factor 1 is identity; monotone in factor; h unchanged | Range bound; monotonicity | law (`hsvAlgebra.law.property.test.ts`), non-negative factors only | |
| T11 | `ensureWCAGContrast` | Result reaches `minRatio` (realistic background, matching direction) | WCAG 2.1 SC 1.4.3, 1.4.11 | law | |
| T12 | `ensureWCAGContrast` | When the target can't be met, the result is the true extreme in the requested direction | Monotonicity (T05); bisection correctness | law | |
| T13 | `ensureWCAGContrast` | An already-compliant color comes back unchanged; hue is always preserved | Fixed point | law for fixed point; none for hue | |
| T14 | `pickReadableTextColor` | For every background, ≥4.5:1 (worst case ≈4.58 at Y≈0.179), and the better of black/white | WCAG 1.4.3 | law (exhaustive over all 2^24 sRGB colors, `readableTextColor.law.test.ts`) | #1078 |
| T15 | `quantizeToCSS` | Idempotent; stays in range | Idempotence of rounding; CSS Color 4 | law (`renderedContrast.property.test.ts`) | |
| T16 | `ensureRenderedWCAGContrast` | Rendered ratio (after CSS + 8-bit rounding) ≥ min; the array-of-backgrounds overload holds for every background | WCAG 1.4.3 on rendered pixels | law for one background; none for the array overload | |
| T17 | `mixHSVInSRGB` | 100% = a, 0% = b; linear in gamma-encoded channels | CSS Color 5 `color-mix()` in srgb | law for endpoints only | |
| T18 | `generateHarmonyPalette` | Text roles ≥4.5:1 on `bgContainer` and on a 12% tint over `bgSurface`, both modes, every harmony | WCAG 1.4.3 | law (base s≥20, v≥30 only) | |
| T19 | `generateMonochromaticSubTheme` | Subtheme text ≥4.5:1 on surface, bg, container and hover tint | WCAG 1.4.3 | law | |
| T20 | `generateMonochromaticSubTheme` | `main` ≥3:1 against `bgSurface`; `onMain` ≥4.5:1 on `main` (promised in JSDoc) | WCAG 1.4.11, 1.4.3 | law (`subthemeContrast.property.test.ts`, rendered colors, both modes, every harmony, arbitrary anchors and the palette's semantic subthemes). Its first run found light-mode `success`/`warning` `onMain` at 4.47–4.499:1; fixed in #1079 | #1079 |
| T21 | `generateHarmonyPalette` | Hue geometry per harmony (triadic ±120, tetradic 90/180/270, split-complementary 180±spread) | Classical color-wheel convention (weak source) | example (analogous, triadic) | |
| T22 | `CHART_SERIES_*` | 8 distinct slots; adjacent pairs OKLab ΔE×100 ≥8 under protan/deutan/tritan simulation and ≥15 normally, both modes | OKLab (Ottosson 2020); Machado 2009 CVD model; the dataviz color-formula method the claim was taken from (its validator passes toolcrib's hexes: CVD 9.1/8.4, normal 19.6/19.3; light tritan 5.8 was reported, fixed and gated by #1128) | law (`chartPalette.law.test.ts`: OKLab and Machado 2009 written in the test; measured light/dark normal 21.76/19.27, protan 9.12/8.36, deutan 9.23/9.45, tritan 10.47/8.65, all gated; #1128 re-stepped light slot 5 from #e87ba4 to #ee6393) | #1099, #1128 |
| T23 | `zIndex.ts` `Z_INDEX` | Strict total order BASE<…<TOAST, integers | CSS `z-index` is an integer; layering design | example (whole chain enumerated) | |
| T24 | `zIndexStack.tsx` | Concurrent registrations in a tier get distinct depths; the lowest free depth is reused | Allocator invariant (model-based) | example (6 scenarios) | |
| T25 | `animation.tsx` | fast ≤ normal ≤ slow for every preset and speed; each ≥ its floor | Monotonicity | example | |
| T26 | `animation.tsx` | `reducedMotion: 'always'` or preset `none` gives every duration 0s and transform `none` | WCAG 2.3.3; Media Queries 5 `prefers-reduced-motion` | example | |
| T27 | `slice.ts` `getSparseVariables` | Result is a subset of the full output with equal values; empty partial gives {}; every `fieldVars` entry names a variable the slice emits | Subset consistency; CSS Variables 1 shadowing | example | |
| T28 | registered slices `getCSSVariables` | No throw and no undefined value on corrupted state | Total function | law (`sliceCorruptedState.test`, every slice) | |
| T29 | `viewport.ts` | Insets are finite rem ≥0 for any input; unknown mode falls back to `auto` | Range bound | none | |
| T30 | `themePersistence.ts` `isThemeSnapshotLike` | True only when the snapshot passes the full zod schema (every named leaf typed, enums checked, nested objects complete, arrays exact length, no `-0`/non-finite numbers); `applyThemeSnapshot` validates first, throws naming the path, and changes nothing | Type-guard soundness | law (`themeSnapshot.schema.law.property.test.tsx`); holds (fix #1125) | #1125 |
| T31 | `readThemeSnapshotFromFile` | Always settles; rejects only with the documented errors; never resolves unvalidated | Totality; RFC 8259 | law (`themeSnapshot.schema.law.property.test.tsx`); holds (fix #1125) | |
| T32 | snapshot capture/apply, download/read | export→import is the identity; apply(capture(s))=s; applying {} changes nothing | Round-trip | law (`themeSnapshot.law.property.test.tsx`; JSON-safe domain only: undefined, NaN, ±Infinity, -0 and responsive mode configs are outside what a file can carry and are not generated) | #1080 |
| T33 | `serverThemeCSS.ts` sanitizer | No output declaration has a name outside `^--[\w-]+$` or a value containing `< > { } ;` | CSS Syntax 3; HTML `<style>` raw-text end tag | law (`serverThemeCSS.law.property.test.ts`: hostile strings in every parameter and slice-state leaf, plus a consumer slice). The name/value rule applies to `rootVariablesCSS`; every output field is checked for `<`, `</style` and brace balance. CSS escapes (`\3c `) are out of scope | #1081 |
| T34 | `responsive.ts` | `:root` first, then `@media (min-width)` blocks ascending; no empty block; breakpoints strictly increasing | CSS Cascade 4; Media Queries 4 | law | `responsive.law.property.test.ts`: cascade evaluator at bp-1/bp/bp+1, tier resolution per family, provider path (#1126); e2e `responsive-breakpoints.spec.ts` for the demo lg tier |
| T35 | `animation.tsx` easings | cubic-bezier x control points in [0,1] | CSS Easing Functions 1 | none | |
| T36 | `interactionStyles.ts` | The focus ring is visible and ≥3:1 against adjacent colors | WCAG 2.4.7, 1.4.11 | none (tests are string matches) | |
| T38 | `generateHarmonyPalette` CVD modes (`protan-safe`, `deutan-safe`, `tritan-safe`) | In each CVD mode, light and dark, every `palette.subThemes` `main` plus the four role colors are pairwise OKLab dE*100 >= 8 under that mode's Machado 2009 simulation; every subtheme text >= 4.5:1 (on bg, bgSurface, bgContainer), `main` >= 3:1 on bgSurface, onMain >= 4.5:1 on `main`, as rendered; the five original modes are unchanged (pinned literals); unknown mode falls back to `defaultParameters.harmonyMode` | **Owner ruling 2026-12-04** (#1130, incl. all-subthemes amendment); Machado, Oliveira & Fernandes 2009; Ottosson 2020 OKLab; WCAG 2.1 SC 1.4.3/1.4.11 | law, **holds** (fix #1130; `cvdHarmony.law.property.test.ts`; the mains get S/V floors and per-mode hue nudges, roles are searched under the simulation, per owner ruling 2026-12-05) | #1130 |
| T37 | `generateHarmonyPalette`, `computeServerThemeCSS` | A `harmonyMode` outside the union never throws; output equals that for `defaultParameters.harmonyMode` | **Owner ruling 2026-12-04**, for this parameter only: not a general fall-back-on-bad-input rule. The owner dislikes hard-coded defaults, so the fallback names the existing `defaultParameters` instead of a new literal | law (`harmonyModeFallback.law.property.test.ts`) | #1098 |
| T47 | Surface level texts (`--ai-color-on-surface-N`, `--ai-color-on-surface-N-muted`) | Readability: for every base hue, both modes and every `surfaceContrast`, both texts are >= 4.5:1 on their own level, as rendered | WCAG 2.x SC 1.4.3 | law (`surfaceLevels.law.property.test.ts`) | #1253 |
| T48 | Surface level backgrounds (`--ai-color-surface-0` to `-3`) | Order: the emitted level colors get strictly darker with depth in light mode and strictly lighter in dark mode | **Owner ruling** (#1252) | law (`surfaceLevels.law.property.test.ts`) | #1253 |
| T49 | Surface level backgrounds | Distinct: for every base hue and both modes, adjacent levels differ in OKLab dE*100 by at least 1.5 (`sm`), 2.5 (`md`), 4 (`lg`) on the emitted colors | Ottosson 2020 OKLab; the floors are **unsourced** | law (`surfaceLevels.law.property.test.ts`) | #1253 |
| T50 | Contrast domains (`contrastDomains.ts`), text roles | Every text role (`text`, `text-muted`, `link`, `link-visited`, `placeholder`, `primary-readable`, `secondary-readable`, `<status>-text`) clears 4.5:1 on its domain's background and on its highlight (`--ai-color-hover-bg`), as painted, in the 11 neutral and the 8 filled domains | WCAG 2.2 SC 1.4.3; owner rulings (#1252) | law (`contrastDomains.text.law.test.ts`, 1776 themes x 19 domains, painted 8-bit channels) | #1262 |
| T51 | Contrast domains, borders | `input-border` and `focus-ring` clear 3:1 on the background and on the highlight of every neutral domain | WCAG 2.2 SC 1.4.11; owner rulings (#1252) | law (`contrastDomains.neutral.law.test.ts`, whole grid) | #1262 |
| T52 | Contrast domains, `selected` | `--ai-color-selected` and `--ai-color-{secondary,accent,quaternary}-selected` are one value each, theme-wide and equal in every neutral domain, and clear 3:1 on every neutral background and highlight | WCAG 2.2 SC 1.4.11; owner ruling (#1262 step 0b) | law (`contrastDomains.neutral.law.test.ts`, whole grid) | #1262 |
| T53 | Contrast domains, filled domains | In a filled domain the text contrast on the highlight is at least its contrast on the fill: the highlight mixes away from the text | WCAG 2.2 SC 1.4.3; owner ruling (#1252) | law (`contrastDomains.text.law.test.ts`, whole grid) | #1262 |
| T54 | Contrast domains, direction | Text direction is a function of the background's unrounded luminance alone: strictly below Y* = sqrt(1.05 x 0.05) - 0.05 the text lightens, at or above it darkens, whatever the theme mode | WCAG 2.2 relative luminance (Y* is where black and white text contrast equally); owner ruling (#1262 step 2) | law (`contrastDomains.direction.law.test.ts`, every 8-bit gray, both modes; real themes in `contrastDomains.text.law.test.ts`) | #1262 |
| T55 | Contrast domains, emission | Server and client emit identical domain text. Every declaration is a `--*` custom property, `color` or `color-scheme`; no value contains `< > { } ;`; the text has no `<`, balanced braces and no `@property`; it depends only on normalized palette numbers, never raw parameters | CSS Syntax 3; HTML `<style>` raw-text end tag; owner ruling (#1262 step 0b), matching T33's root/other split | law (`contrastDomains.emission.law.test.ts`, whole grid and a fixed-seed property; the delivery tests in `contrastDomains.delivery.test.tsx` check the provider tag) | #1262 |
| T56 | Contrast domains, custom properties | No declared custom property's name appears inside its own rule's values: a custom property defined from itself is a cycle and computes to nothing | CSS Custom Properties Level 1 (cycles are invalid at computed-value time); verified in Chromium and WebKit | law (`contrastDomains.emission.law.test.ts`, whole grid, with a seeded cycle shape) | #1262 |
| T57 | Root tokens (`paletteToCSSVariables`, `computeServerThemeCSS().rootVariablesCSS`) | Every root key that existed before #1262 keeps its exact value. The nine added tokens (`link`, `link-visited`, `placeholder`, `input-border`, `hover-bg`, `selected`, `{secondary,accent,quaternary}-selected`) carry the `page` domain's values, except `link` and `link-visited`, which equal `primary-readable` and `secondary-readable` | **Owner ruling** (#1252: no existing root value changes); oracle `fixtures/rootTokensPre1262.json`, a narrow fixture generated from `main` at 3dde2be | law (`rootTokensPreserved.law.test.ts`, 1776 themes against the fixture; `contrastDomains.root.law.test.ts` for the nine tokens) | #1262 |
| T58 | Contrast domains, seeds | Each role is solved from its named seed (text and muted text, readable colors, border, focus ring, status text) | Owner ruling (#1262 step 2): the thresholds are laws, the starting colors are not | none (T50-T52 prove only the thresholds, so a different seed that still clears them passes) | #1262 (gap) |
| R1 | Theme variable names (#1255) | **Retired by #1262.** The rename isomorphism against a frozen oracle of `main` at 3357709 held only until the first change that intentionally altered emitted values, and #1262 is that change. Its tests and oracle are gone. What remains is the post-conditions: no old name is emitted or referenced, every new name is emitted, `--ai-color-{role}-text` is absent and `--ai-color-{s}-text` is present. T27, T33, T36, T46, T47 and T48 are preserved | **Owner ruling** (#1252) | post-conditions only (`tokenRename.law.test.ts`); the isomorphism is retired | #1255, #1262 |

## Sizing scale (`src/theme/scale.ts`, slices)

| ID | Object | Law | Source outside the code | Coverage | Backlog |
|---|---|---|---|---|---|
| Z01 | `*SliceState` enum fields (`src/components/**`, `src/theme/**`) | Every enum field is on a ladder (its literal set equals `Size5` or `Size3`, alone or plus `'none'`, `'hairline'` or both) or is listed in the `NOT_ON_A_LADDER` register with a category and reason. A register entry whose field is gone, or is now on a ladder, fails | **Owner ruling** (#1202 plan, #1221): one vocabulary for every sizer; kinds, passthroughs and color roles are declared, not implied | law (`scaleLadderScan.law.test.ts`, compiler walk over every exported `*SliceState`) | #1221 |
| Z02 | Literal `rem` in `*Slice.tsx` and `src/theme/**` (not `scale.ts`) | No new literal `rem` (including `0rem`, negatives, template strings, `var()` fallbacks) outside an exact-count allowlist entry with a category and reason; a stale entry fails. The counts only go down | **Owner ruling** (#1202): `scale.ts` is the only place numbers are authored; a hairline is an implementation-defined width, not a size | law (`scaleLadderScan.law.test.ts`, AST walk with seeded counter-examples) | #1221, #1222 |
| Z03 | Scale core, spacing, control, intensity, radius/border, modes | Each resolved size is unit x `--ai-scale` x step x factor; steps are monotonic, `none` is a bare `0`, `md` is the identity, an unknown step resolves to `md`, and `--ai-scale` rescales every sizer proportionally | **Owner ruling** (#1202 plan: the unified Size5/Size3 scale) | law (`scale*.law.test.ts`, `scale*.law.property.test.ts`) | #1202 |
| Z04 | `hairline` sentinel; `0.0625rem` in `src/components/**` | `hairline` resolves to the keyword `thin`, is never multiplied and never an operand of `calc()`. Every `0.0625rem` in components is on an exact-count allowlist, so a new one fails; that none of the listed uses is a border or outline width is recorded in each entry's reason, not tested | **Owner ruling** (#1228); **CSS** Backgrounds and Borders 3 §4.3 (`thin` is a keyword) | law (`scaleHairline.law.test.ts`, `scaleLadderScan.law.test.ts`) | #1228 |
| Z05 | Font ladder (`FONT_RATIOS`, `fontSizeVariables`), Text sizes | `--ai-font-size-<step>` is master x ratio in px; the ratios are authored once; `--ai-scale` does not scale fonts; a Text size is its font step times the Text scale factor, applied once | **Owner ruling** (#1238) | law (`scaleFontSize.law.test.ts`, `scaleTextFollowsMaster.law.test.tsx`, `scaleLadderScan.law.test.ts`) | #1238 |
| Z06 | Extent domain (`resolveExtent`, `extentCSS`) | An extent is `min(100vw or 100vh, unit x scale x step)` on its own axis; the stylesheet, not JavaScript, picks the breakpoint tier; viewport-unit literals in slices and `src/theme/**` are an exact-count allowlist | **Owner ruling** (#1240) | law (`extent.law.test.ts`, `extentLawE.law.test.ts`) | #1240 |
| Z07 | Step kits, `normalizeStepFactors`, `scaleVariables` | Factor bands are disjoint, `md` is 1, and normalization is total, idempotent and strictly increasing; with each named kit and one probe kit, value(step) = value(`md`) x factor(step) (hairline, font size and the extent cap exempt) | **Owner ruling** (#1242) | law (`scaleSpread.tables.law.test.ts`, `scaleSpread.normalize.law.property.test.ts`, `scaleSpread.emission.law.test.ts`) | #1242 |
| Z08 | `getAvatarVariables` | `round: true` gives `50%` for every radius; otherwise the radius ladder, independent of the global corner-radius mode | **Owner ruling** (#1244) | law (`avatarRound.law.test.ts`, `avatarRound.law.property.test.ts`) | #1244 |
| Z09 | Reads of the radius, padding, margin and shadow tokens in `src/**` | No statically named read carries a fallback, and each one names a token the four emit functions return | **Owner ruling** (#1246: `ThemeProvider` is required) | law (`scaleFallback.scan.law.test.ts`, `scaleFallback.emitted.law.test.ts`) | #1246 |

## Event bus, observer, Form, Toast

| ID | Object | Law | Source outside the code | Coverage | Backlog |
|---|---|---|---|---|---|
| E01 | `eventBus.ts` `on`/`off`/`onAny` | After `unsub()` the callback never fires again; subscribe+unsubscribe leaves the bus as it was; others unaffected | Inverse; observer pattern | example | |
| E02 | `emit` | A throwing listener never blocks other listeners; `emit` never throws | DOM EventTarget (exceptions reported, not propagated) | example (sticky replay path only) | |
| E03 | `emit` | Listeners run in subscription order; typed before `onAny` | ECMAScript `Set` order; EventTarget registration order | none | |
| E04 | sticky events | A new subscriber gets the last payload per id; `clearSticky(id)` removes one, `clearSticky()` all; absent key is a no-op | Map laws | example (one id) | |
| E05 | `observerManager.ts` `observe` | The remove function is idempotent and removes only its own registration | Inverse; idempotence | example | |
| E06 | `mergeMutationOptions` | Commutative, associative, idempotent; covers every input; implied options (`attributeFilter`→`attributes`, etc.) | DOM `MutationObserverInit`; union laws | example | |
| E07 | observer registrations | One event per change at the shortest debounce; removing one never stops the others; records go to the nearest covering ancestor | DOM MutationObserver `subtree` | example | |
| E08 | `useAIEvent`/`useAnyAIEvent` | Subscribe on mount, unsubscribe on unmount; the latest callback runs without resubscribing | React docs (effect cleanup) | none | |
| E09 | `FormContext.tsx` `handleSubmit` | `onSubmit`/`form:submitted` receive exactly `safeParse(values).data` | Zod `safeParse`; owner ruling (contributing/components.md "`<Form>`'s `onSubmit`…") | example (one schema shape) | |
| E10 | `parseValues` | `onSubmit` fires iff `safeParse` succeeds; a path-less refine blocks submit; first issue per path wins | Zod `ZodError.issues`; ruling #897 | example; none for first-issue-wins | |
| E11 | `resetForm` | Values, display and errors return to initial; touched {} and `isSubmitting` false | HTML `form.reset()`; owner ruling (Form contract) | law per control for value/display/error; example otherwise; model-based over type/blur/reset/submit sequences (`formModel.law.property.test.tsx`) | |
| E12 | `registerField` | Never overwrites a defined value; untouched fields submit their typed empty value; `initialValues` win | Owner ruling (Form contract) | law per control | |
| E13 | `handleSubmit` | A submit in the mount tick sees every registered field | Owner ruling (Form contract) | law per control | |
| E14 | `setFieldValue` + controls | An `initialValue` renders and submits like the same value entered by hand | Owner ruling (Form contract) | law per control | |
| E15 | touched | Submit touches every field; an error shows only once touched | HTML forms | example; model-based over type/blur/reset/submit sequences (`formModel.law.property.test.tsx`) | |
| E16 | `useFieldInvalid`/`useFieldDescribedBy` | Invalid control is `aria-invalid` and described by its error; consumer `describedby` kept first | WAI-ARIA 1.2 | law per control | |
| E17 | `FormField` | Every control is named by its label | HTML label; accname | law per control | |
| E18 | `Fieldset` | Everything under a disabled fieldset is disabled | HTML `fieldset[disabled]` | law per control | |
| E19 | `validateField` | Returns true iff the named field has no error | Zod issue paths | example (invalid case only) | |
| E20 | `setFieldValue` | Exactly one `form:validated` per edit, also under StrictMode | React docs (pure updaters) | example (exactly-once unverified) | |
| E21 | `ToastContext` | Toasts stack first-in, first-out regardless of priority | Queue law; documented contract | example | |
| E22 | `Toast.tsx` `--stack-offset` | offset(i)=i·(H+G); removing k shifts later ones by one slot; bottom anchor reverses sign | Prefix sum | example | |
| E23 | toast lifecycle | Each `toast:added` gets exactly one `toast:dismissed` with the right reason; `updateToast` on a missing id is a no-op | WAI-ARIA live regions | example; none for missing id | |
| E24 | `deriveSticky`/`timeoutFor` | sticky ⇔ sticky ∨ duration=0 ∨ urgent; `loading` forces timeout 0 | Truth table (exhaustive is cheap) | example (partial) | |
| E25 | `ToastAnnouncer` | low/medium → polite, high/urgent → assertive; regions exist before any toast | WAI-ARIA `aria-live` | example | |
| E26 | `showToastPromise` | Returns the same promise; rejection still reaches the caller; one toast updated in place | Promise semantics | example | |
| E27 | `getObserverManager` | Importing constructs nothing; the first call does | Tree-shaking; ruling #1033 | example | |

## Component logic (`src/components`)

Date math (Calendar, DatePicker, TimeField) and NumberField/Slider clamping are delegated to `@internationalized/date`, React Aria and Base UI, so there's no in-repo law to register.

| ID | Object | Law | Source outside the code | Coverage | Backlog |
|---|---|---|---|---|---|
| C01 | `DataTable/tableQuery.ts` `sortRows` | Output is a permutation of the input; equal rows keep input order; input not mutated | ECMA-262 §23.1.3.30 (stable sort) | law (`tableSort.law.property.test.ts`) | #1082 |
| C02 | `compareValues` | Consistent comparator: anticommutative, reflexive, transitive across number/string/null/NaN; absent values last both ways | ECMA-262 SortCompare | law (`tableSort.law.property.test.ts`). Finding: desc put NaN before a present string; fixed in this PR | #1082 |
| C03 | `compareValues` | desc(a,b)=asc(b,a) for present values | Dual order | law (`tableSort.law.property.test.ts`) | #1082 |
| C04 | `filterRows` | Order-preserving subsequence; longer query ⊆ shorter; blank query is the identity | Filter monotonicity | example | |
| C05 | `dataSource.ts` `getRows` | `totalCount`=|filtered|; pages concatenate to the sorted-filtered list, no loss or duplicate | Partition | law (`tablePagination.law.property.test.ts`) | #1083 |
| C06 | `exportRows`/`getAllKeys` | Same length and order as `getRows` concatenated | Projection consistency | example | |
| C07 | `shared/usePagination.ts` | totalPages=max(1,⌈N/size⌉); current page always in [1,totalPages]; shrink-then-grow doesn't restore a stale page | Clamp | law (`pagination.law.property.test.ts`; found `page`/`defaultPage` <= 0 unclamped and `goToPage(NaN)` = NaN, fixed: NaN clamps to 1; integer law now holds. Fix: floor then clamp, #1127; stale-page law in `paginationStale.law.property.test.ts`: a clamped `defaultPage` must not revive when the total grows; holds, fix #1129) | #1084 |
| C08 | `Pagination.tsx` `buildPageTokens` | Pages strictly increase from 1 to N; current page present; one ellipsis per gap; ≤7 tokens | Ordered covering | example (function not exported) | |
| C09 | `useTableSelection.ts` toggle | Toggle twice is the identity; single mode gives {k}; survives page changes | Set algebra; WAI-ARIA APG multi-select | example | |
| C10 | `handleRowSelectClick` | Shift-range is symmetric, contains both ends, leaves other pages' keys alone; Ctrl/Meta toggles; plain click replaces | WAI-ARIA APG Listbox multi-select | law (`tableSelection.law.property.test.tsx`; holds. Observed, not asserted: a Shift-click keeps the anchor) | #1085 |
| C11 | select-all state | all ⇔ page ⊆ selected (non-empty); some ⇔ overlap ∧ ¬all; exclusive and exhaustive | HTML checkbox indeterminate; APG Checkbox (mixed) | example | |
| C12 | `Splitter.tsx` `commitSplit` | Split in [min,100−min] for any input incl. NaN, ±Infinity and bus events; panels sum to 100; clamp idempotent | APG Window Splitter; clamp | law (`splitterClamp.law.property.test.tsx`; found unclamped `initialSplit`, NaN via bus and 0x0-rect drags, fixed: NaN is ignored, `initialSplit` NaN uses its documented default) | #1086 |
| C13 | Splitter keyboard | Arrows move along the axis; Home→min, End→max; `aria-valuenow` is the rounded split (Enter is optional in APG) | APG Window Splitter | law (`splitterTiling.law.property.test.tsx`; generated key/bus/drag sequences, nested levels, Home/End, axis arrows, rounded `aria-valuenow`; also covers tiling as the sequence-level half of C28) | #1140 |
| C14 | `useTableColumnResize.ts` | Width ≥ minWidth after any drag or key sequence | APG Window Splitter (separator) | example | |
| C15 | Carousel dots | Index wraps mod n with loop, saturates without; Home/End | APG Tabs; modular arithmetic | example | |
| C16 | `Chart/useRovingFocus.ts` | Focus never leaves [0,count); Up/Down step by columns; exactly one `tabIndex=0` | APG Grid; roving tabindex | none | |
| C17 | Tree, Filmstrip, Stepper roving focus | Ends saturate; Home/End; disabled skipped; type-ahead cycles; Tree Right/Left per APG | APG Tree View, Tabs | example | |
| C18 | `useTableKeyboardNav.ts` | Arrows saturate; Home/End; focus clamped when rows/columns shrink | APG Grid | example (Ctrl+Home/End unverified) | |
| C19 | `Stepper.tsx` `goTo` | Index clamped; nothing past the reachable prefix; disabled never a target | Clamp; prefix | example; model-based for clamp, prefix and disabled (`stepperModel.law.property.test.tsx`); clamp defect fixed in #1142 | |
| C20 | `Meter.tsx` | Value clamped to [min,max]; low ≤ high; region distance 0/1/2 | HTML §4.10.14 `<meter>` | law (`meter.law.test.tsx`, exhaustive grid, 12,348 cases; found the optimum point was not clamped into [min,max], fixed) | #1087 |
| C21 | Progress, VuMeter, Rating | Clamped, idempotent, monotone; star fractions sum to min(value,n) | HTML `<progress>`; clamp | example / unverified | |
| C22 | `blockCache.ts`, virtualization window | Blocks cover exactly the window's rows; evictions never drop a kept block; window ⊆ [0,total] | Interval cover | example | |
| C23 | `csvExport.ts` `columnsToCsv` | An RFC 4180 parser returns the original cells (except the formula guard); CRLF line ends | RFC 4180 §2; OWASP CSV injection | example (quoting, CRLF, formula guard #951); none for round-trip | |
| C24 | Combobox | Filtered options keep order; active index in range after the list shrinks | APG Combobox | example | |
| C25 | `useClipboard` | A later copy supersedes an earlier one; the reset timer is always cleared | Clipboard API; race-freedom | example | |
| C26 | FileUpload limits | accepted ∪ rejected = input, disjoint; accepted ≤ remaining slots | File API | unverified | |
| C27 | OTPField | Completion fires iff the length is reached | — | unverified | |

## Tooling (`cli/`, `mcp/`, `scripts/`, `eslint-rules/`)

| ID | Object | Law | Source outside the code | Coverage | Backlog |
|---|---|---|---|---|---|
| X01 | `cli/src/lib/patches.js` `joinPatchPath` | No `\`, no leading `./`, no empty segments; idempotent | git diff headers; owner ruling (contributing/distribution.md "Distribution & path handling") | example | |
| X02 | `buildPatch` | Applying the patch to a gives b; reversing gives a; deletion and new-file cases | git unified diff / `git apply` | law (`cli/test/patchRoundTrip.law.test.js`: ~415 seeded pairs through real `git apply` / `-R`; pairs equal after line-ending normalization are excluded and checked to give null) | #1088 |
| X03 | `normalize` | Idempotent; equal after normalizing means no patch | Idempotence; CRLF ruling | example | |
| X04 | `fences.js` | extract(upsert(…)) returns what was written; upsert idempotent; bytes outside the fence untouched; ids and styles isolated | Owner ruling ("Managed fence blocks") | example | |
| X05 | `fences.js` | A fence is found the same after `\n`→`\r\n`; upsert doesn't duplicate it | CRLF ruling | example | |
| X06 | `fences.js` `escapeRegExp` | Any id round-trips and never matches another id | Escaping soundness | example | |
| X07 | `project.js` `readTextIfExists` | Returns the file as on disk, BOM included | BOM ruling | example (real `git apply` regression) | |
| X08 | `readJsonIfExists`, `release.js` `stripBOM` | Same result with or without a leading BOM | RFC 8259 §8.1; BOM ruling | none (`project.js`); example (`release.js`) | |
| X09 | `scripts/lib/zipPack.js` | Every stored entry name has no `\` and equals the relative path with `/` | ZIP APPNOTE 4.4.17; zip ruling | law (`scripts/lib/zipPack.law.test.js`: parses both header kinds' raw bytes; runs the PowerShell/.NET path on Windows and `zip -r` on Linux CI). Directory entries ending in `/` are allowed (APPNOTE 4.3.7) | #1089 |
| X10 | `cli/src/lib/zip.js` `assertSafeZipEntries` | Rejects iff absolute, drive-lettered, NUL, a `..` segment (either separator), or a symlink | ZIP APPNOTE 4.3.12, 4.4.15, 4.4.17; POSIX paths | law (`cli/test/zipSlipLaw.test.js`: seeded generation + exhaustive to length 4). "Drive-lettered" means `^[A-Za-z]:` at the start (so `C:foo` too); a mid-path `C:` segment is accepted (an invalid NTFS name, not traversal) | #1090 |
| X11 | `version.js` `SEMVER_RE` | Accepts exactly the semver.org grammar | semver.org §2 | example. **Owner ruling 2026-12-04:** keep the current regex (accepts leading zeros, rejects `+build`) for now; a test may pin that behavior as ruled | |
| X12 | `deps.js` | Compatible iff ranges intersect; symmetric | node-semver `intersects` | example | |
| X13 | `graphEngine.js` | n ∈ affected(f) iff an input of n matches f; every output maps back to its node; path normalization idempotent | Inverse relation | example | |
| X14 | `build-graph.json` | Every generator has a node; every pattern resolves; every input has a reason | Owner ruling ("scripts/build-engine.js") | law (exhaustive over the repo) | |
| X15 | generators `--check` | Generate-then-check is a fixed point; `llms.txt` follows llmstxt.org structure | Fixed point; llmstxt.org | law (real repo); none for llms.txt format | |
| X16 | `generatedPaths.js` | Kept + removed = input sections; idempotent; `diff --git` inside a hunk isn't a header | git diff format | example | |
| X17 | `mcp/src/lib/schemaFingerprint.js` | Deterministic; unchanged by reordering or content growth; changes on a structural change | Invariance | example; none for reordering | |
| X18 | `compatibility.js` | No warning iff known; unknown falls back to the newest parser; never throws | Total function | example | |
| X19 | `manifestIndex.js` | Categories sorted and unique; results bounded by `limit` and sorted by score | Ordering | example | |
| X20 | `coreDoc.js` | The sections concatenate back to the document | Partition | none | |
| X21 | `manifestSplit.js` `splitByCategory` | The `$defs` set is exactly the closure of defs named as a type identifier in a `type` field, starting from the category's components (props, slot props) and continuing through included defs. The manifest has no `$ref`s; components name defs inside TS type strings | Reachability; owner ruling 2026-12-04 (fix it) | law (`manifestSplit.law.test.js`). **Finding:** it matched definition names as words anywhere in the JSON, descriptions included, so it over-included; fixed in this PR | #1100 |
| X22 | `lineMerge.js` | merge(b,o,o)=o, merge(b,b,t)=t, merge(b,o,b)=o; JS engine ≡ `git merge-file` | diff3 / `git merge-file` | law (differential, fixture table) | |
| X23 | `PendingChanges.writeAll`, `patchFallback.js` | Every resolved target stays inside the root | POSIX path semantics | example; none for `writeAll`'s guard | |
| X24 | `lintConfig.js` | Wiring twice equals wiring once; consumer severity kept; `RULE_NAMES` = the rule files | RFC 8259; owner ruling | law for names; example for idempotence | |
| X25 | `securityAdvisories.js` | Dismissed or unshipped alerts yield nothing; `fixedIn` is the earliest release at or after `fixed_at`; sorted by alert number | Owner ruling ("security-advisories.json") | example | |
| X26 | `auditSegments.js` | `isoWeekNumber` is the ISO 8601 week; segments rotate mod 13; categories partition the manifest | ISO 8601 | example (one date); law for the partition | |
| X27 | `toon.js` | Parsing the output gives back the rows; delimiters quoted | TOON spec | none (no reader) | |
| X28 | `exportFormat.js` `yamlScalar` | A rendered scalar round-trips through a YAML 1.2 parser | YAML 1.2 | example | |
| X29 | `designRefs.js` | Each reference scheme resolves only against its stated source (`law:` data rows of `LAWS.md`, `file:` the tracked list and a real declaration, `kit:` a `KITS.md` slug, and so on) | `design/README.md` scheme table; owner rulings on issue #1258 | example (`scripts/lib/designRefs.test.js`) | |
| X30 | `designRefs.js` | Design document numbers and numbered section numbers run 1..n with no gaps | `design/README.md`; owner ruling on issue #1258 | example (`scripts/lib/designRefs.test.js`) | |
| X31 | `designRefs.js` | No design doc contains a denylisted temporal word or phrase, or a `YYYY-MM-DD` date, outside code | `design/README.md` (present tense); owner ruling C2 on issue #1258 | example (`scripts/lib/designRefs.test.js`) | |
| X32 | `designRefs.js` | `issue:` and `pr:` take positive integers, and online the item exists | `design/README.md`; owner ruling on issue #1258 | example (`scripts/lib/designRefs.test.js`, stub lookup) | |
| X33 | `designRefs.js` | A letter section ID appears at most once per design doc | `design/README.md`; owner ruling on issue #1258 | example (`scripts/lib/designRefs.test.js`) | |

## Proposed laws from mathematical structures (added 2026-12-05)

Candidates from asking "which known structure does this code belong to". Each has a source outside the code, none is tested yet, and each gets a Backlog issue only when it is picked up. IDs continue each area's sequence (T38 is the color-blind harmony law, #1130). The **Tier** column ranks them for implementation: **1** = stateful or search code where this register has already found real defects, or where only examples exist today; **2** = worth doing, lower defect odds or needs an owner ruling first; **3** = cheap guard on the test oracle, or already mostly covered.

| ID | Structure | Object | Law | Source outside the code | Tier |
|---|---|---|---|---|---|
| E28 | Finite state machine, bisimulation | Form (`handleSubmit`, touched, reset), Stepper `goTo`, Splitter keyboard | A small reference model of the machine; for every generated event sequence the component's observable state equals the model's after each step | Model-based testing; the model is written from the E-/C-rows' laws, not from the component | 1 |
| C28 | Partition and tiling | Splitter panels, nested Splitters | Panel sizes sum to 100, no gaps, no overlap, each ≥ its min, for any drag/keyboard/bus sequence | Interval partition; C12 already found a real defect here | 1 |
| T40 | Fixed point and contraction | `ensureRenderedWCAGContrast`, `ensureWCAGContrast` | Re-applying the function to its own result returns the same color (the result passes its own gate), and the search terminates for any input | Fixed-point law; T13 and T16 state the compliant-input case only; this function has had two real defects | 1 |
| T39 | Metric space | OKLab ΔE as used by T22/T38 oracles (`cvdOracle.ts`, `chartPalette.law.test.ts`) | ΔE ≥ 0, ΔE(a,a)=0, symmetric, triangle inequality | Euclidean metric in OKLab (Ottosson 2020); guards the oracle every color law rests on | 3 |
| T41 | Gamut closure | `hsvToCSS`, `paletteToCSSVariables`, every generated role/subtheme color | Every emitted color is a valid in-gamut sRGB value after each operation (no NaN, channels in [0,255] once rendered) | CSS Color 4 sRGB; extends T01/T07 to the whole palette | 2 |
| T42 | Metamorphic relation | typography slice, `generateHarmonyPalette` | Scaling the master font size scales every derived rem by the same factor; flipping light/dark preserves every role's contrast gate | Metamorphic testing: a relation between two runs, needs no oracle for either | 2 |
| T43 | Lipschitz continuity | `generateHarmonyPalette` in the base color | A small change in the base color gives a small change in every role, except at the documented discontinuities (black/white pick, contrast-gate engagement). **Needs an owner ruling on the bound and the discontinuity list** | Continuity of a composed map; catches unstable jumps | 2 |
| T44 | Projection (to verify first) | Machado CVD matrices in the oracle | Simulating twice ≈ simulating once, within a stated tolerance. **Not known to hold with clamping; check numerically before adopting as a law** | Machado 2009 | 3 |
| C29 | Cyclic group | Carousel wrap, ISO week (X26), hue wrap (T09) | One shared helper checks `(a+b) mod n` composition, identity and inverse for each | Cyclic group Z_n; C15, X26, T09 each cover part today | 3 |
| T45 | Group-action equivariance (a natural transformation) | `generateHarmonyPalette` under `shiftHue` of the base | Rotating the base hue by k rotates every role hue by k (same S and V); subtheme anchors, which are fixed hues, do not move | Equivariance of a map under the circle group (T09's action); the palette is meant to be a function of the base's hue relation only | 2 |
| C30 | Commuting diagram | `filterRows`, `sortRows`, `getRows` paging | filter-then-sort equals sort-then-filter; paging the result equals slicing the full result; `exportRows` of a page equals the projection of the same rows | A commuting square of order-preserving maps; today each of C01, C04, C05 is checked alone, never the composition | 1 |
| T46 | Type-level law (types as the oracle) | Every runtime list mirroring a union: `HarmonyMode` and its sets (`HARMONY_MODE_SET`, the snapshot enum maps), padding/margin/radius/shadow modes, `surfaceContrast` (`Size3`), slice `fieldVars` keys vs slice state keys, `AIEventMap` vs the manifest | The runtime list equals the union exactly, in both directions, checked by `tsc` (`expectTypeOf`/`satisfies` style, like `safeProps.test.ts`), so adding a union member without every mirror fails the build. #1130 adds three harmony modes to several mirrors | Type-level equality (a refinement of the union as the single source of truth); no runtime test can see a missing member | 1 |

Category and type theory (added after review): T45 (equivariance), C30 (commuting square) and T46 (type-level equality). Already covered or not worth a row: monoid/semilattice (E06), retraction `apply∘capture` (T32), Galois-connection style clamp/floor (C07), free theorems of generic table functions (permutation, C01), refinement types (the zod snapshot schema, T30; branded types would be a design change, not a law).

**Tier 1 for implementation, in order:** T46 (type-level mirrors: drift is imminent, #1130 adds three modes to several lists, and it is the cheapest), E28 (state machines: only examples exist today), T40 (the function with the most past defects), C28 (a partition law; the neighbouring C12 already found a defect), C30 (the composition of laws that are each checked alone). Tier 1 among the *existing* register stays the entries marked **none** or **example** that guard a function with a defect history; the cheapest pure wins there are T08, T09 and T10, which have no tests at all.

## Narration only (not laws)

These tests or comments state what the code does, with no outside source. Under `TEST_FIRST.md` they are flagged, not encoded. Keep the tests, but don't count them as law coverage.
- Event bus helper tests (`openModal`, `navigate`, …) and `eventBusTraffic.test.tsx`: "the helper emits the event the code says it emits".
- Form styling tests (`grid-template-rows` collapse, corner squaring, font tokens) and Toast CSS assertions (`pointerEvents`, transform bases, anchors).
- `interactionStyles`, `connectedPopoverStyles`, `animationKeyframes` tests: string matches on generated CSS.
- `subtheme.ts` `resolveSubtheme` naming and the `useSliceOverrides` precedence: design rules in docblocks.
- Tuning constants: harmony S/V multipliers, preset themes, easing curves, Splitter and column-resize step sizes, `SIBLING_COUNT`.
- Product decisions with no spec: the sort cycle (asc → desc → none), `isSubmitting` handling when `onSubmit` throws, the observer debounce rule.
- `build-graph.json` `reason` strings, fence banner text, fingerprint history comments, patch file numbering, MCP search-score comments.

## Open questions for the owner
None open. Settled 2026-12-04: X21 (fix it), T22 (test it, the claim had a source), and the unknown-`harmonyMode` crash (fall back, recorded as T37).

## Rulings recorded 2026-12-04
- **Snapshots (T30/T31):** zod-validated; `-0` is not a snapshot value (capture normalizes it to 0); apply validates first, throws naming the failing path, and changes nothing. Slice merge stays shallow, and snapshot validation rejects incomplete nested objects. Unknown slice ids and fields are accepted (#1125).
- **Responsive (T34):** a config must take effect exactly at its breakpoints, min-width inclusive (#1126).
- **Pagination (C07):** pages are integers: floor, then clamp; NaN goes to 1 (#1127). A clamped `defaultPage` must not revive later (#1129).
- **Tritan (T22):** gated at dE*100 >= 8 like protan/deutan (#1128).
- **Color-blind harmony modes (T35):** added as harmony modes; all four subtheme hues (error, success, warning, info) are nudged per mode out of the deficiency's blind spot, with text still gated by rendered WCAG (#1130).
