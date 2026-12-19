import { describe, it, expect } from 'vitest';
import { scaleInitialValuesCSS } from '../theme/scale';
import { getCarouselVariables, defaultCarouselState } from '../components/Carousel/CarouselSlice';
import { getSliderVariables, defaultSliderState } from '../components/Form/SliderSlice';
import { getTabVariables, defaultTabState } from '../components/TabStrip/TabSlice';
import { getTooltipVariables, defaultTooltipState, type TooltipTheme, type TooltipSize } from '../components/Tooltip/TooltipSlice';
import { getScrollAreaVariables, defaultScrollAreaState } from '../components/ScrollArea/ScrollAreaSlice';
import { getStepperVariables, defaultStepperState } from '../components/Stepper/StepperSlice';

// Pinned-behaviour tests (#1215). They lock in current output for behaviour that no
// contract covers, produced by a mutation-driven gap-fill pass (phase 2B).
//
// A failure means current output changed. If the change was intended, update the pinned
// value in the same PR. No pre-verification step is needed (owner ruling on #1215).
//
// Every call into source happens inside an `it`; nothing is computed at module or describe scope.

const P = 'pinned behaviour: confirm the change was intended';
const bad = (v: unknown) => v as never;

describe('scale: CSS output shape', () => {
  it('scaleInitialValuesCSS emits one @property rule per scale variable, one per line', () => {
    const css = scaleInitialValuesCSS();
    const lines = css.split('\n');
    expect(lines, `${P} - one line per scale variable (13 scale + font-size + extent variables)`).toHaveLength(20);
    for (const l of lines) expect(l, `${P} - line shape`).toMatch(/^@property --ai-[a-z0-9-]+ \{.*\}$/);
  });
});

describe('scale fallback: an unknown stored value resolves like the field default', () => {
  it('carousel/slider/tab/tooltip/stepper never throw and equal the md output', () => {
    expect(
      // #1308 step 7 batch 5: Carousel is grouped (`arrow`, `dot`, `gap`, each a `{ step }`)
      getCarouselVariables({ ...defaultCarouselState, arrow: bad({ step: 'huge' }), dot: bad({ step: 7 }), gap: bad({ step: null }) }),
      `${P} - carousel fallback`,
    ).toEqual(getCarouselVariables(defaultCarouselState));
    expect(
      // #1308 step 7 batch 7: Slider is grouped (`thumb` is the sum `{ shape, size }`, `trackHeight` a `{ step }`)
      getSliderVariables({ ...defaultSliderState, thumb: bad({ shape: 'round', size: 'huge' }), trackHeight: bad({ step: {} }) }),
      `${P} - slider fallback`,
    ).toEqual(getSliderVariables(defaultSliderState));
    expect(getTabVariables({ ...defaultTabState, size: bad({ step: 'huge' }) }), `${P} - tab fallback`).toEqual(getTabVariables(defaultTabState));
    // #1308 step 7 batch 8: Tooltip is grouped (`size` is a `{ step }`)
    expect(getTooltipVariables({ ...defaultTooltipState, size: bad({ step: 'huge' }) }), `${P} - tooltip fallback`).toEqual(
      getTooltipVariables(defaultTooltipState),
    );
    expect(getStepperVariables({ ...defaultStepperState, size: bad({ step: 'huge' }) }), `${P} - stepper fallback`).toEqual(
      getStepperVariables(defaultStepperState),
    );
  });
});

describe('Carousel dot active colour', () => {
  // #1308 step 7 batch 5: grouped (`dotActive` is the choice group `{ subtheme }`); the literal colour fallbacks go, the names stay
  const color = (s: string) =>
    getCarouselVariables({ ...defaultCarouselState, dotActive: bad({ subtheme: s }) })['--ai-carousel-dot-active-color'].replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');
  it('maps each subtheme to its palette variable', () => {
    expect(color('primary'), `${P} - primary dot`).toBe('var(--ai-color-primary)');
    expect(color('secondary'), `${P} - secondary dot`).toBe('var(--ai-color-secondary)');
    expect(color('success'), `${P} - success dot`).toBe('var(--ai-color-success)');
    expect(color('info'), `${P} - info dot`).toBe('var(--ai-color-info)');
  });
  it('unknown subtheme falls back to primary', () => {
    expect(color('bogus'), `${P} - unknown subtheme dot`).toBe('var(--ai-color-primary)');
  });
});

describe('Slider thumb shape / detents', () => {
  // #1308 step 7 batch 7: grouped (`thumb` is the sum `{ shape, size }`, `detents` the choice `{ mode }`); the literal colour fallbacks
  // go, so every value is compared with its `var()` fallbacks stripped (names and values are the pinned contract)
  const noFb = (v: string) => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');
  const vars = (shape: 'round' | 'cap') => getSliderVariables({ ...defaultSliderState, thumb: bad({ shape, size: 'md' }) });
  it('round thumb: 50% radius and flat surface face on both orientations', () => {
    const round = vars('round');
    expect(round['--ai-slider-thumb-radius'], `${P} - round radius`).toBe('50%');
    expect(noFb(round['--ai-slider-thumb-face']), `${P} - round face`).toBe('var(--ai-color-surface)');
    expect(noFb(round['--ai-slider-thumb-face-vertical']), `${P} - round vertical face`).toBe('var(--ai-color-surface)');
  });
  it('cap thumb: small radius token', () => {
    expect(vars('cap')['--ai-slider-thumb-radius'], `${P} - cap radius`).toBe('var(--ai-radius-sm)');
  });
  it('cap face: primary centre line plus a light-to-dark body gradient, per orientation', () => {
    const cap = vars('cap');
    const body = (dir: string) =>
      `linear-gradient(${dir}, color-mix(in srgb, var(--ai-color-surface) 80%, var(--ai-color-text)) 0%, var(--ai-color-surface) 45%, var(--ai-color-surface-container) 100%)`;
    expect(noFb(cap['--ai-slider-thumb-face']), `${P} - cap face`).toBe(
      'linear-gradient(180deg, var(--ai-color-primary) 0 100%) center / calc(var(--ai-unit-thickness) * var(--ai-scale) * var(--ai-scale-md) * 1) 100% no-repeat, ' + body('180deg'),
    );
    expect(noFb(cap['--ai-slider-thumb-face-vertical']), `${P} - cap vertical face`).toBe(
      'linear-gradient(90deg, var(--ai-color-primary) 0 100%) center / 100% calc(var(--ai-unit-thickness) * var(--ai-scale) * var(--ai-scale-md) * 1) no-repeat, ' + body('90deg'),
    );
  });
  it('detents: tick colour when on, transparent when off', () => {
    expect(noFb(getSliderVariables({ ...defaultSliderState, detents: bad({ mode: 'on' }) })['--ai-slider-detents']), `${P} - detents on`).toBe(
      'color-mix(in srgb, var(--ai-color-text-muted) 75%, transparent)',
    );
    expect(getSliderVariables({ ...defaultSliderState, detents: bad({ mode: 'off' }) })['--ai-slider-detents'], `${P} - detents off`).toBe('transparent');
  });
});

describe('Tab variants, subtheme, transition (out of the sizing-scale contract)', () => {
  // Grouped state (#1308 step 5); var() fallbacks are not part of the contract, so they are dropped.
  const v = ({ variant = 'pills', activeSubtheme = 'primary', panelTransition = 'fade' }: { variant?: string; activeSubtheme?: string; panelTransition?: string }) => {
    const active = { variant, subtheme: activeSubtheme, ...(variant === 'cards' ? { edge: { line: 'solid', width: 'hairline' } } : {}) };
    const vars = getTabVariables({ ...defaultTabState, active, panel: { transition: panelTransition } } as never);
    return Object.fromEntries(Object.entries(vars).map(([k, x]) => [k, String(x).replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)')]));
  };
  it('default (pills, primary, fade)', () => {
    const t = v({});
    expect(t['--ai-tab-border-radius'], `${P} - pills radius`).toBe('var(--ai-radius-md)');
    expect(t['--ai-tab-active-bg'], `${P} - pills active bg`).toBe('var(--ai-color-surface)');
    expect(t['--ai-tab-active-border'], `${P} - pills active border`).toBe('none');
    expect(t['--ai-tab-active-color'], `${P} - pills active colour`).toBe('var(--ai-color-primary-readable)');
    expect(t['--ai-tab-inactive-color'], `${P} - inactive colour`).toBe('var(--ai-color-text-muted)');
    expect(t['--ai-tab-panel-animation'], `${P} - default panel animation`).toBe('ai-fade-in var(--ai-duration-normal) var(--ai-easing)');
  });
  it('underline: square, transparent, border in the active hue', () => {
    const rule = 'calc(var(--ai-unit-thickness) * var(--ai-scale) * var(--ai-scale-md) * 1)';
    expect(v({ variant: 'underline' })['--ai-tab-border-radius'], `${P} - underline radius`).toBe('0');
    expect(v({ variant: 'underline' })['--ai-tab-active-bg'], `${P} - underline bg`).toBe('transparent');
    expect(v({ variant: 'underline' })['--ai-tab-active-border'], `${P} - underline primary border`).toBe(`${rule} solid var(--ai-color-primary)`);
    expect(v({ variant: 'underline', activeSubtheme: 'secondary' })['--ai-tab-active-border'], `${P} - underline secondary border`).toBe(`${rule} solid var(--ai-color-secondary)`);
    expect(v({ variant: 'underline', activeSubtheme: 'success' })['--ai-tab-active-border'], `${P} - underline success border`).toBe(`${rule} solid var(--ai-color-success)`);
    expect(v({ variant: 'underline', activeSubtheme: 'info' })['--ai-tab-active-border'], `${P} - underline info border`).toBe(`${rule} solid var(--ai-color-info)`);
  });
  it('cards: top-rounded, bordered surface', () => {
    const t = v({ variant: 'cards' });
    expect(t['--ai-tab-border-radius'], `${P} - cards radius`).toBe('var(--ai-radius-md) var(--ai-radius-md) 0 0');
    expect(t['--ai-tab-active-bg'], `${P} - cards bg`).toBe('var(--ai-color-surface)');
    expect(t['--ai-tab-active-border'], `${P} - cards border`).toBe('thin solid var(--ai-color-border)');
  });
  it('segment: small radius, surface, no border', () => {
    const t = v({ variant: 'segment' });
    expect(t['--ai-tab-border-radius'], `${P} - segment radius`).toBe('var(--ai-radius-sm)');
    expect(t['--ai-tab-active-bg'], `${P} - segment bg`).toBe('var(--ai-color-surface)');
    expect(t['--ai-tab-active-border'], `${P} - segment border`).toBe('none');
  });
  it('active text colour per subtheme', () => {
    expect(v({ activeSubtheme: 'secondary' })['--ai-tab-active-color'], `${P} - secondary text`).toBe('var(--ai-color-secondary-readable)');
    expect(v({ activeSubtheme: 'success' })['--ai-tab-active-color'], `${P} - success text`).toBe('var(--ai-color-success-text)');
    expect(v({ activeSubtheme: 'info' })['--ai-tab-active-color'], `${P} - info text`).toBe('var(--ai-color-info-text)');
    expect(v({ activeSubtheme: 'primary' })['--ai-tab-active-color'], `${P} - primary text`).toBe('var(--ai-color-primary-readable)');
  });
  it('panel transition: fade, scale-fade, none', () => {
    expect(v({ panelTransition: 'fade' })['--ai-tab-panel-animation'], `${P} - fade`).toMatch(/^ai-fade-in /);
    expect(v({ panelTransition: 'scale-fade' })['--ai-tab-panel-animation'], `${P} - scale-fade`).toBe(
      'ai-scale-in var(--ai-duration-normal) var(--ai-easing)',
    );
    expect(v({ panelTransition: 'none' })['--ai-tab-panel-animation'], `${P} - none`).toBe('none');
  });
});

describe('Tooltip theme and font size', () => {
  // #1308 step 7 batch 8: Tooltip is grouped (`theme` is the choice `{ theme }`, `size` a `{ step }`); the literal colour fallbacks go,
  // so every colour is compared with its `var()` fallbacks stripped (names and values are the pinned contract)
  const noFb = (s: string) => s.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');
  const v = (o: { theme?: TooltipTheme; size?: TooltipSize }) =>
    getTooltipVariables({
      ...defaultTooltipState,
      ...(o.theme ? { theme: { theme: o.theme } } : {}),
      ...(o.size ? { size: { step: o.size } } : {}),
    } as never);
  it('dark (default) is a fixed dark surface with white text', () => {
    expect(v({ theme: 'dark' })['--ai-tooltip-bg'], `${P} - dark bg`).toBe('#111827');
    expect(v({ theme: 'dark' })['--ai-tooltip-color'], `${P} - dark text`).toBe('#ffffff');
  });
  it('light uses the surface/primary-text tokens', () => {
    expect(noFb(v({ theme: 'light' })['--ai-tooltip-bg']), `${P} - light bg`).toBe('var(--ai-color-surface)');
    expect(noFb(v({ theme: 'light' })['--ai-tooltip-color']), `${P} - light text`).toBe('var(--ai-color-text)');
  });
  it('accent uses the accent role and its text colour', () => {
    expect(noFb(v({ theme: 'accent' })['--ai-tooltip-bg']), `${P} - accent bg`).toBe('var(--ai-color-accent)');
    expect(noFb(v({ theme: 'accent' })['--ai-tooltip-color']), `${P} - accent text`).toBe('var(--ai-color-on-accent)');
  });
  it('radius token and font sizes (sm smaller; md and lg share a face)', () => {
    expect(v({})['--ai-tooltip-border-radius'], `${P} - radius`).toBe('var(--ai-radius-sm)');
    expect(v({ size: 'sm' })['--ai-tooltip-font-size'], `${P} - sm font`).toBe('var(--ai-font-size-xs)');
    expect(v({ size: 'md' })['--ai-tooltip-font-size'], `${P} - md font`).toBe('var(--ai-font-size-sm)');
    expect(v({ size: 'lg' })['--ai-tooltip-font-size'], `${P} - lg font`).toBe('var(--ai-font-size-sm)');
  });
});

describe('Fade/transition maps resolve each key and fall back on unknown keys', () => {
  it('ScrollArea fade size per edgeFade', () => {
    // #1308 step 7 batch 5: ScrollArea is grouped (`fade` is a `{ step }`)
    const fade = (step: 'none' | 'sm' | 'md' | 'lg') => getScrollAreaVariables({ ...defaultScrollAreaState, fade: { step } })['--ai-scrollarea-fade-size'];
    const step = (s: string) => `calc(var(--ai-unit-blur) * var(--ai-scale) * var(--ai-scale-${s}) * 3)`;
    expect(fade('none'), `${P} - none`).toBe('0');
    expect(fade('sm'), `${P} - sm`).toBe(step('sm'));
    expect(fade('md'), `${P} - md`).toBe(step('md'));
    expect(fade('lg'), `${P} - lg`).toBe(step('lg'));
  });
  it("ScrollArea unknown edgeFade falls back to the field's default step without throwing", () => {
    expect(getScrollAreaVariables({ ...defaultScrollAreaState, fade: bad({ step: 'legacy' }) })['--ai-scrollarea-fade-size'], `${P} - unknown edgeFade`).toBe(
      'calc(var(--ai-unit-blur) * var(--ai-scale) * var(--ai-scale-md) * 3)',
    );
  });
  it('Stepper unknown stepTransition falls back to slide without throwing', () => {
    const slide = getStepperVariables({ ...defaultStepperState, transition: { enter: 'slide' } } as never);
    const odd = getStepperVariables({ ...defaultStepperState, transition: { enter: 'legacy' } } as never);
    expect(odd['--ai-stepper-enter-forward'], `${P} - enter forward`).toBe(slide['--ai-stepper-enter-forward']);
    expect(odd['--ai-stepper-enter-backward'], `${P} - enter backward`).toBe(slide['--ai-stepper-enter-backward']);
  });
});
