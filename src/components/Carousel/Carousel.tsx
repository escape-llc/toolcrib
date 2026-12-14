'use client';

import React, { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import { aiBus } from '../../eventBus/eventBus';
import { useAIEvent } from '../../eventBus/useAIEvent';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { cornerRadius, paintBg } from '../../theme/ruleReads';
import { factorQuery } from '../../theme/factors';
import { useTargetDocument } from '../../theme/targetDocumentContext';
import { useStableId } from '../shared/useStableId';
import { VisuallyHidden } from '../Layout/VisuallyHidden';
import { useSliceOverrides } from '../../theme/useSliceOverrides';
import { type SubthemeName } from '../../theme/subtheme';
import { CarouselThemeSlice, type CarouselSliceState } from './CarouselSlice';
import { useLocaleStrings } from '../Locale/LocaleContext';
import { useSurfaceContainer, frameStyle } from '../../theme/SurfaceContext';

/** Data shape for each slide in a `<Carousel>`. */
export interface CarouselSlideItem {
  /** Unique identifier for this slide. */
  id: string;
  /** Slide content — any renderable element (an image, a card, arbitrary markup). */
  content: ReactNode;
}

/**
 * Props for the `<Carousel>` swipeable slide viewport.
 *
 * Wraps `embla-carousel-react`'s `useEmblaCarousel` hook — Embla owns the
 * drag/swipe/loop physics, this component owns the slide markup and theming.
 */
export interface CarouselProps extends DataAttributes {
  /** Unique identifier for event bus targeting. Auto-generated if omitted. */
  id?: string;
  /** Array of slides to render. */
  slides: CarouselSlideItem[];
  /**
   * Whether the carousel wraps from the last slide back to the first (and
   * vice versa) instead of stopping at the ends.
   * @default false
   */
  loop?: boolean;
  /** When provided, automatically advances to the next slide every `delayMs`. Omit for no autoplay. */
  autoplay?: { delayMs: number };
  /** Change callback fired whenever the active slide changes, from drag, arrow click, dot click, or autoplay. */
  onSlideChange?: (index: number) => void;
  /** Per-instance overrides for arrow size, dot size/colour, and slide gap. */
  overrides?: Partial<CarouselSliceState> & { subtheme?: SubthemeName };
}

/**
 * @manifest Swipeable slide carousel with drag/loop physics via embla-carousel-react, plus themed nav arrows and dot indicators
 * @manifestCategory Data Display
 * @manifestAntiPatternAvoid Hand-roll swipe/drag physics, loop index math, or a `setInterval`-only slideshow for a slide viewport
 * @manifestAntiPatternInstead Use `<Carousel>` — `embla-carousel-react` owns the drag/swipe/loop math; nav arrows and dot indicators are already themed and wired to it
 * @manifestAntiPatternDetect Grep for `setInterval` or `onTouchStart`/`onPointerDown` driving a `translateX` or slide index; also `slideIndex`, `currentSlide`; read each match
 */
export const Carousel: React.FC<CarouselProps> = ({
  id: propId,
  slides,
  loop = false,
  autoplay,
  onSlideChange,
  overrides,
  ...rest
}) => {
  const id = useStableId(propId, 'carousel');
  const strings = useLocaleStrings().carousel;
  const { vars } = useSliceOverrides(CarouselThemeSlice, overrides);
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop });
  // Each slide is a frame one level down (siblings, so each takes depth + 1); the carousel itself draws no line.
  const surface = useSurfaceContainer({ drawsBorder: false });

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);
  const [scrollSnaps, setScrollSnaps] = useState<number[]>([]);

  const previousIndexRef = useRef<number | undefined>(undefined);
  const dotRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    const nextIndex = emblaApi.selectedScrollSnap();
    setSelectedIndex(nextIndex);
    setCanScrollPrev(emblaApi.canScrollPrev());
    setCanScrollNext(emblaApi.canScrollNext());
    if (nextIndex !== previousIndexRef.current) {
      // The initial selection is reported on the bus only: the callback is
      // for changes, not for the mount.
      if (previousIndexRef.current !== undefined) onSlideChange?.(nextIndex);
      aiBus.emit('carousel:changed', { id, activeIndex: nextIndex, previousIndex: previousIndexRef.current });
      previousIndexRef.current = nextIndex;
    }
  }, [emblaApi, id, onSlideChange]);

  useEffect(() => {
    if (!emblaApi) return;
    // Resize can change how many snap points exist (e.g. a responsive
    // slidesToScroll) -- reInit fires after Embla recalculates, so the dot
    // list and canScroll flags stay correct instead of desyncing from
    // what's actually visible.
    const onReInit = () => {
      setScrollSnaps(emblaApi.scrollSnapList());
      onSelect();
    };
    // Legitimate "read an external system's current state once, then
    // subscribe for future changes" pattern (React's own docs explicitly
    // sanction this shape) -- emblaApi is Embla's own instance, not
    // something React renders, so its initial snap-list/selection can only
    // be read once this effect actually runs, not during render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setScrollSnaps(emblaApi.scrollSnapList());
    onSelect();
    emblaApi.on('select', onSelect);
    emblaApi.on('reInit', onReInit);
    return () => {
      emblaApi.off('select', onSelect);
      emblaApi.off('reInit', onReInit);
    };
  }, [emblaApi, onSelect]);

  // Autoplay pauses while the pointer is over the carousel or focus is inside
  // it (WCAG 2.2.2: moving content needs a way to stop), and never runs for a
  // user for whom the theme's motion is off. The theme emits `--ai-motion-on`
  // (1, or 0 in the reduced-motion zero form), so this reads the computed
  // value instead of asking the OS itself. It is re-read whenever that value
  // can change (a theme commit, the OS setting) and whenever the pause or
  // stop state changes. Both the value and the OS setting are those of the
  // provider's `targetDocument` (an iframe, a popup) when it has one.
  const targetDocument = useTargetDocument();
  const [autoplayPaused, setAutoplayPaused] = useState(false);
  // `undefined` until the preference has been read (the server render and the
  // client's first commit): nothing rotates on an unread preference, but the
  // rotation control is there.
  const [reducedMotion, setReducedMotion] = useState<boolean | undefined>(undefined);
  // The rotation control (APG) is an explicit user choice that hover and focus
  // never override: once stopped, rotation stays stopped until started again.
  const [userStopped, setUserStopped] = useState(false);
  const readMotion = useCallback(() => {
    if (typeof document === 'undefined') return;
    const doc = targetDocument ?? document;
    const view = doc.defaultView ?? window;
    const motionOn = view.getComputedStyle(doc.documentElement).getPropertyValue('--ai-motion-on').trim();
    setReducedMotion(motionOn === '0');
  }, [targetDocument]);
  // Emitted by ThemeProvider after a theme commit, when the root sheet already
  // holds the new value.
  useAIEvent('theme:changed', readMotion);
  useEffect(() => {
    // Reads an external system's current value (the computed style).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    readMotion();
    // The OS reduced-motion setting changes the root sheet's `--ai-motion-on`
    // without any theme commit, so re-read when it flips.
    const view = targetDocument?.defaultView ?? window;
    if (typeof view.matchMedia !== 'function') return;
    const mql = view.matchMedia(factorQuery('R', 'reduce'));
    mql.addEventListener('change', readMotion);
    return () => mql.removeEventListener('change', readMotion);
  }, [readMotion, targetDocument, autoplay, autoplayPaused, userStopped]);
  const autoplayRunning = !!autoplay && !userStopped && !autoplayPaused && reducedMotion === false;

  useEffect(() => {
    if (!emblaApi || !autoplay || !autoplayRunning) return;
    const interval = setInterval(() => emblaApi.scrollNext(), autoplay.delayMs);
    return () => clearInterval(interval);
  }, [emblaApi, autoplay, autoplayRunning]);

  // Hand-rolled roving tabindex + arrow-key nav for the dot tablist: unlike
  // TabStrip/Stepper (real tab primitives), the dots drive Embla's own
  // scroll-snap position rather than a tabs `value`/panel pairing,
  // so there's no primitive to inherit this from — the WAI-ARIA APG Tablist
  // pattern (one Tab stop, Left/Right/Home/End moves + activates) has to be
  // implemented directly, same as Tree's hand-rolled keydown handling.
  const onDotKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
      const lastIndex = scrollSnaps.length - 1;
      let nextIndex: number | undefined;
      switch (event.key) {
        case 'ArrowRight':
          nextIndex = index < lastIndex ? index + 1 : loop ? 0 : index;
          break;
        case 'ArrowLeft':
          nextIndex = index > 0 ? index - 1 : loop ? lastIndex : index;
          break;
        case 'Home':
          nextIndex = 0;
          break;
        case 'End':
          nextIndex = lastIndex;
          break;
        default:
          return;
      }
      event.preventDefault();
      if (nextIndex === index) return;
      emblaApi?.scrollTo(nextIndex);
      dotRefs.current[nextIndex]?.focus();
    },
    [emblaApi, loop, scrollSnaps.length]
  );

  // Tabs and slides pair 1:1 only when Embla reports one snap point per slide.
  const paired = scrollSnaps.length > 1 && scrollSnaps.length === slides.length;
  const tabId = (index: number) => `${id}-tab-${index}`;
  const panelId = (index: number) => `${id}-slide-${index}`;

  return (
    <div
      {...pickDataAttributes(rest)}
      style={{ position: 'relative', width: '100%', ...vars }}
      onMouseEnter={() => setAutoplayPaused(true)}
      onMouseLeave={() => setAutoplayPaused(false)}
      onFocus={() => setAutoplayPaused(true)}
      onBlur={e => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAutoplayPaused(false);
      }}
    >
      {/* APG rotation control: first in reading and Tab order. Nothing rotates
          under reduced motion, so there is nothing to stop and it is omitted. */}
      {autoplay && !reducedMotion && (
        <button
          type="button"
          onClick={() => setUserStopped(stopped => !stopped)}
          aria-label={userStopped ? strings.startRotation : strings.stopRotation}
          className="ai-btn ai-focus-ring"
          style={{
            position: 'absolute',
            top: '0.75rem',
            left: '0.75rem',
            zIndex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 'var(--ai-carousel-arrow-size)',
            height: 'var(--ai-carousel-arrow-size)',
            ...cornerRadius('50%'),
            background: paintBg('var(--ai-color-surface, #ffffff)'),
            border: 'thin solid var(--ai-color-border, #d1d5db)',
            color: 'var(--ai-color-text, #111827)',
            cursor: 'pointer',
            boxShadow: 'var(--ai-shadow-sm)',
            ['--ai-btn-bg' as string]: 'var(--ai-color-surface, #ffffff)',
          }}
        >
          <span aria-hidden="true">{userStopped ? '▶' : '⏸'}</span>
        </button>
      )}
      {/* Autoplay/drag/dot-click all change the visible slide with no
          corresponding focus move -- this is the only announcement a
          screen-reader user gets that anything changed at all. While
          autoplay is rotating on its own it is switched off (APG): a
          polite announcement every few seconds would talk over the user. */}
      <div aria-live={autoplayRunning ? 'off' : 'polite'} aria-atomic="true">
        <VisuallyHidden>{strings.currentSlide(selectedIndex + 1, slides.length)}</VisuallyHidden>
      </div>
      <div ref={emblaRef} style={{ overflow: 'hidden', width: '100%' }}>
        <div style={{ display: 'flex', gap: 'var(--ai-carousel-slide-gap)' }}>
          {surface.wrap(slides.map((slide, slideIndex) => {
            const offscreen = slideIndex !== selectedIndex;
            return (
              <div
                key={slide.id}
                // Off-screen slides stay mounted for Embla, but their
                // links and buttons must not be Tab stops or announced.
                // `inert` is set as a DOM property: the JSX attribute's
                // type differs between React 18 and 19.
                ref={el => {
                  if (el) (el as HTMLElement & { inert: boolean }).inert = offscreen;
                }}
                aria-hidden={offscreen ? true : undefined}
                // The WAI-ARIA carousel pattern: with slide-picker tabs, each
                // slide is the tabpanel its tab controls. Only when there is
                // one tab per slide (a multi-slide-per-view layout has fewer
                // snap points than slides, so the pairing would not be 1:1).
                {...(paired
                  ? {
                      role: 'tabpanel',
                      id: panelId(slideIndex),
                      'aria-roledescription': 'slide',
                      'aria-labelledby': tabId(slideIndex),
                    }
                  : {
                      // Not 1:1 with the tabs: still a slide, just not a tabpanel.
                      role: 'group',
                      'aria-roledescription': 'slide',
                      'aria-label': strings.currentSlide(slideIndex + 1, slides.length),
                    })}
                {...surface.attrs}
                style={{ flex: '0 0 100%', minWidth: 0, ...frameStyle(surface) }}
              >
                {slide.content}
              </div>
            );
          }))}
        </div>
      </div>

      <button
          type="button"
          aria-disabled={canScrollPrev ? undefined : true}
          onClick={() => { if (canScrollPrev) emblaApi?.scrollPrev(); }}
          aria-label={strings.previousSlide}
          className="ai-btn"
          style={{
            position: 'absolute',
            top: '50%',
            left: '0.75rem',
            transform: 'translateY(-50%)',
            zIndex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 'var(--ai-carousel-arrow-size)',
            height: 'var(--ai-carousel-arrow-size)',
            ...cornerRadius('50%'),
            background: paintBg('var(--ai-color-surface, #ffffff)'),
            border: 'thin solid var(--ai-color-border, #d1d5db)',
            color: 'var(--ai-color-text, #111827)',
            cursor: canScrollPrev ? 'pointer' : 'not-allowed',
            opacity: canScrollPrev ? 1 : 0.4,
            boxShadow: 'var(--ai-shadow-sm)',
            ['--ai-btn-bg' as string]: 'var(--ai-color-surface, #ffffff)',
          }}
        >
          ◀
        </button>

      <button
          type="button"
          aria-disabled={canScrollNext ? undefined : true}
          onClick={() => { if (canScrollNext) emblaApi?.scrollNext(); }}
          aria-label={strings.nextSlide}
          className="ai-btn"
          style={{
            position: 'absolute',
            top: '50%',
            right: '0.75rem',
            transform: 'translateY(-50%)',
            zIndex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 'var(--ai-carousel-arrow-size)',
            height: 'var(--ai-carousel-arrow-size)',
            ...cornerRadius('50%'),
            background: paintBg('var(--ai-color-surface, #ffffff)'),
            border: 'thin solid var(--ai-color-border, #d1d5db)',
            color: 'var(--ai-color-text, #111827)',
            cursor: canScrollNext ? 'pointer' : 'not-allowed',
            opacity: canScrollNext ? 1 : 0.4,
            boxShadow: 'var(--ai-shadow-sm)',
            ['--ai-btn-bg' as string]: 'var(--ai-color-surface, #ffffff)',
          }}
        >
          ▶
        </button>

      {scrollSnaps.length > 1 && (
        <div
          role="tablist"
          aria-label={strings.slidesTablist}
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: '0.5rem',
            marginTop: '0.75rem',
          }}
        >
          {scrollSnaps.map((_, index) => (
            <button
              key={index}
              ref={el => {
                dotRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              id={tabId(index)}
              {...(paired ? { 'aria-controls': panelId(index) } : {})}
              tabIndex={index === selectedIndex ? 0 : -1}
              aria-selected={index === selectedIndex}
              aria-label={strings.goToSlide(index + 1)}
              onClick={() => emblaApi?.scrollTo(index)}
              onKeyDown={event => onDotKeyDown(event, index)}
              className="ai-btn ai-focus-ring"
              style={{
                width: 'var(--ai-carousel-dot-size)',
                height: 'var(--ai-carousel-dot-size)',
                padding: 0,
                ...cornerRadius('50%'),
                border: 'none',
                background: paintBg(
                  index === selectedIndex
                    ? 'var(--ai-carousel-dot-active-color, var(--ai-color-primary, #3b82f6))'
                    : 'var(--ai-color-border, #d1d5db)'
                ),
                cursor: 'pointer',
                ['--ai-btn-bg' as string]:
                  index === selectedIndex
                    ? 'var(--ai-carousel-dot-active-color, var(--ai-color-primary, #3b82f6))'
                    : 'var(--ai-color-border, #d1d5db)',
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
};
