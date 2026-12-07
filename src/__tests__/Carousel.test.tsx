import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { Carousel } from '../components/Carousel/Carousel';
import userEvent from '@testing-library/user-event';
import { aiBus } from '../eventBus/eventBus';
import { axe } from './testUtils/axe';

// embla-carousel's real behavior (drag physics, loop index math, snap-point
// computation from measured slide widths) fundamentally depends on real
// layout -- jsdom reports 0 for every width/height, so the library can't
// produce meaningful snap points or scroll state here at all (confirmed
// directly: even a 3-slide, non-looping carousel collapsed to a single
// scroll snap under real jsdom measurement). That's exactly why the doc's
// own acceptance criterion for this component points at the e2e harness
// for drag/swipe/loop/resize correctness, not unit tests.
//
// What unit tests *can* verify, and should: that this wrapper calls the
// right embla API methods in response to the right UI interactions, wires
// its select/reInit subscriptions correctly, and emits the right toolcrib
// events -- i.e. this component's own logic, independent of embla's real
// measurement engine. Mocking the hook with a small controllable fake
// isolates exactly that.
const mocks = vi.hoisted(() => {
  const state = {
    selectedIndex: 0,
    canScrollPrev: false,
    canScrollNext: true,
    scrollSnaps: [0, 1, 2],
  };
  const listeners: Record<string, Array<() => void>> = {};
  const emit = (evt: string) => (listeners[evt] || []).forEach(cb => cb());

  const scrollTo = vi.fn((index: number) => {
    state.selectedIndex = index;
    state.canScrollPrev = index > 0;
    state.canScrollNext = index < state.scrollSnaps.length - 1;
    emit('select');
  });
  const scrollNext = vi.fn(() => scrollTo(Math.min(state.selectedIndex + 1, state.scrollSnaps.length - 1)));
  const scrollPrev = vi.fn(() => scrollTo(Math.max(state.selectedIndex - 1, 0)));

  const emblaApi = {
    selectedScrollSnap: () => state.selectedIndex,
    canScrollPrev: () => state.canScrollPrev,
    canScrollNext: () => state.canScrollNext,
    scrollSnapList: () => state.scrollSnaps,
    scrollNext,
    scrollPrev,
    scrollTo,
    on: (evt: string, cb: () => void) => {
      (listeners[evt] ||= []).push(cb);
    },
    off: (evt: string, cb: () => void) => {
      listeners[evt] = (listeners[evt] || []).filter(fn => fn !== cb);
    },
  };

  return { state, emblaApi, scrollTo, scrollNext, scrollPrev, emit };
});

vi.mock('embla-carousel-react', () => ({
  default: () => [() => {}, mocks.emblaApi],
}));

describe('Carousel', () => {
  beforeEach(() => {
    mocks.state.selectedIndex = 0;
    mocks.state.canScrollPrev = false;
    mocks.state.canScrollNext = true;
    mocks.state.scrollSnaps = [0, 1, 2];
    mocks.scrollTo.mockClear();
    mocks.scrollNext.mockClear();
    mocks.scrollPrev.mockClear();
  });

  const slides = [
    { id: 's1', content: <span>Slide 1</span> },
    { id: 's2', content: <span>Slide 2</span> },
    { id: 's3', content: <span>Slide 3</span> },
  ];

  it('renders every slide\'s content', async () => {
    render(<Carousel slides={slides} />);
    expect(screen.getByText('Slide 1')).toBeInTheDocument();
    expect(screen.getByText('Slide 2')).toBeInTheDocument();
    expect(screen.getByText('Slide 3')).toBeInTheDocument();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('renders one dot per scroll snap, with the current one marked active', async () => {
    render(<Carousel slides={slides} />);
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));
    expect(screen.getByLabelText('Go to slide 1')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Go to slide 2')).toHaveAttribute('aria-selected', 'false');
  });

  it('marks (rather than unmounts or disables) an arrow embla reports as unscrollable, so a focused arrow never vanishes or loses focus (#1159)', async () => {
    render(<Carousel slides={slides} />);
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));
    expect(screen.getByLabelText('Previous slide')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByLabelText('Previous slide')).not.toHaveAttribute('disabled');
    expect(screen.getByLabelText('Next slide')).not.toHaveAttribute('aria-disabled');
    expect(screen.getByLabelText('Next slide')).toBeEnabled();
  });

  // #1159: oracle is the issue's ruling 1 and WAI-ARIA APG (keep the control
  // focusable via aria-disabled instead of `disabled`).
  describe('limit arrows keep focus (#1159)', () => {
    it('activating an aria-disabled arrow does nothing', async () => {
      render(<Carousel slides={slides} />);
      await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));
      const prev = screen.getByLabelText('Previous slide');
      fireEvent.click(prev);
      act(() => { prev.focus(); });
      await userEvent.keyboard('{Enter}');
      await userEvent.keyboard(' ');
      expect(mocks.scrollPrev).not.toHaveBeenCalled();
      expect(mocks.scrollTo).not.toHaveBeenCalled();
      expect(prev).toHaveFocus();
    });

    it('Next keeps focus and becomes aria-disabled when a keyboard activation reaches the last slide', async () => {
      render(<Carousel slides={slides} />);
      await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));
      const next = screen.getByLabelText('Next slide');
      act(() => { next.focus(); });
      await userEvent.keyboard('{Enter}');
      await userEvent.keyboard('{Enter}');
      await waitFor(() => expect(screen.getByLabelText('Next slide')).toHaveAttribute('aria-disabled', 'true'));
      expect(screen.getByLabelText('Next slide')).toBe(next);
      expect(next).not.toHaveAttribute('disabled');
      expect(next).toHaveFocus();
      expect(document.activeElement).not.toBe(document.body);

      const callsAtLimit = mocks.scrollNext.mock.calls.length + mocks.scrollTo.mock.calls.length;
      await userEvent.keyboard('{Enter}');
      expect(mocks.scrollNext.mock.calls.length + mocks.scrollTo.mock.calls.length).toBe(callsAtLimit);
      expect(next).toHaveFocus();
    });

    it('Previous keeps focus and becomes aria-disabled when a keyboard activation returns to the first slide', async () => {
      mocks.state.selectedIndex = 2;
      mocks.state.canScrollPrev = true;
      mocks.state.canScrollNext = false;
      render(<Carousel slides={slides} />);
      await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));
      expect(screen.getByLabelText('Previous slide')).not.toHaveAttribute('aria-disabled');
      const prev = screen.getByLabelText('Previous slide');
      act(() => { prev.focus(); });
      await userEvent.keyboard('{Enter}');
      await userEvent.keyboard('{Enter}');
      await waitFor(() => expect(screen.getByLabelText('Previous slide')).toHaveAttribute('aria-disabled', 'true'));
      expect(screen.getByLabelText('Previous slide')).toBe(prev);
      expect(prev).not.toHaveAttribute('disabled');
      expect(prev).toHaveFocus();
    });
  });

  it('takes off-screen slides out of the Tab order and the accessibility tree', async () => {
    render(<Carousel slides={slides} />);
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));
    const slideEl = (text: string) => screen.getByText(text).parentElement as HTMLElement & { inert: boolean };
    expect(slideEl('Slide 1')).not.toHaveAttribute('aria-hidden');
    expect(slideEl('Slide 2')).toHaveAttribute('aria-hidden', 'true');
    expect(slideEl('Slide 2').inert).toBe(true);
    expect(slideEl('Slide 1').inert).toBe(false);
  });

  it('pairs every slide-picker tab with the slide (tabpanel) it controls, per the WAI-ARIA carousel pattern', async () => {
    render(<Carousel slides={slides} />);
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));
    const tabs = screen.getAllByRole('tab');
    tabs.forEach((tab, i) => {
      const panelId = tab.getAttribute('aria-controls');
      expect(panelId).toBeTruthy();
      const panel = document.getElementById(panelId!)!;
      expect(panel).toHaveAttribute('role', 'tabpanel');
      expect(panel).toHaveAttribute('aria-roledescription', 'slide');
      expect(panel).toHaveAttribute('aria-labelledby', tab.id);
      expect(panel).toHaveTextContent(`Slide ${i + 1}`);
    });
  });

  it('keeps slide semantics (group + slide) when tabs and slides are not 1:1', async () => {
    mocks.state.scrollSnaps = [0, 1]; // two snap points for three slides
    try {
      render(<Carousel slides={slides} />);
      await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(2));
      screen.getAllByRole('tab').forEach(tab => expect(tab).not.toHaveAttribute('aria-controls'));
      const slide = screen.getByText('Slide 2').parentElement as HTMLElement;
      expect(slide).toHaveAttribute('role', 'group');
      expect(slide).toHaveAttribute('aria-roledescription', 'slide');
      expect(slide).toHaveAttribute('aria-label', 'Slide 2 of 3');
    } finally {
      mocks.state.scrollSnaps = [0, 1, 2];
    }
  });

  it('pauses autoplay while the pointer is over the carousel, and resumes on leave', async () => {
    vi.useFakeTimers();
    try {
      const { container } = render(<Carousel slides={slides} autoplay={{ delayMs: 1000 }} />);
      await vi.waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));
      const root = container.firstElementChild as HTMLElement;

      fireEvent.mouseEnter(root);
      act(() => { vi.advanceTimersByTime(3000); });
      expect(mocks.scrollNext).not.toHaveBeenCalled();

      fireEvent.mouseLeave(root);
      act(() => { vi.advanceTimersByTime(1000); });
      expect(mocks.scrollNext).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('announces slide changes politely, but not while autoplay is rotating by itself', async () => {
    const { container, rerender } = render(<Carousel slides={slides} />);
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));
    expect(container.querySelector('[aria-live]')).toHaveAttribute('aria-live', 'polite');
    rerender(<Carousel slides={slides} autoplay={{ delayMs: 1000 }} />);
    expect(container.querySelector('[aria-live]')).toHaveAttribute('aria-live', 'off');
  });

  describe('rotation control (WCAG 2.2.2)', () => {
    it('is absent without autoplay, and is the first Tab stop when autoplay is set', async () => {
      const { unmount } = render(<Carousel slides={slides} />);
      await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));
      expect(screen.queryByLabelText('Stop slide rotation')).toBeNull();
      unmount();

      const { container } = render(<Carousel slides={slides} autoplay={{ delayMs: 1000 }} />);
      await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));
      expect(container.querySelector('button')).toBe(screen.getByLabelText('Stop slide rotation'));
      expect(await axe(document.body)).toHaveNoViolations();
    });

    it('stops rotation for good: hover and focus changes do not restart it, and a second press starts it', async () => {
      vi.useFakeTimers();
      try {
        const { container } = render(<Carousel slides={slides} autoplay={{ delayMs: 1000 }} />);
        await vi.waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));
        const root = container.firstElementChild as HTMLElement;
        const control = screen.getByLabelText('Stop slide rotation');

        fireEvent.click(control);
        expect(screen.getByLabelText('Start slide rotation')).toBeInTheDocument();
        // Pointer leaves and focus leaves: the old pause-on-hover logic would resume here.
        fireEvent.mouseLeave(root);
        fireEvent.blur(control, { relatedTarget: document.body });
        act(() => { vi.advanceTimersByTime(5000); });
        expect(mocks.scrollNext).not.toHaveBeenCalled();
        expect(container.querySelector('[aria-live]')).toHaveAttribute('aria-live', 'polite');

        fireEvent.click(screen.getByLabelText('Start slide rotation'));
        fireEvent.mouseLeave(root);
        fireEvent.blur(screen.getByLabelText('Stop slide rotation'), { relatedTarget: document.body });
        act(() => { vi.advanceTimersByTime(1000); });
        expect(mocks.scrollNext).toHaveBeenCalledTimes(1);
        expect(container.querySelector('[aria-live]')).toHaveAttribute('aria-live', 'off');
      } finally {
        vi.useRealTimers();
      }
    });
  });

  it('clicking the next arrow calls embla\'s scrollNext', async () => {
    render(<Carousel slides={slides} />);
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));

    fireEvent.click(screen.getByLabelText('Next slide'));
    expect(mocks.scrollNext).toHaveBeenCalledTimes(1);
  });

  it('clicking a dot calls embla\'s scrollTo with that index', async () => {
    render(<Carousel slides={slides} />);
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));

    fireEvent.click(screen.getByLabelText('Go to slide 3'));
    expect(mocks.scrollTo).toHaveBeenCalledWith(2);
    // A "paging" control -- the post-navigation DOM (active dot moved,
    // both arrows now visible) is genuinely different from slide 1's.
    await waitFor(() => expect(screen.getByLabelText('Go to slide 3')).toHaveAttribute('aria-selected', 'true'));
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('reacts to embla\'s own "select" event: updates the active dot, calls onSlideChange, and emits carousel:changed', async () => {
    const onSlideChange = vi.fn();
    const changedFn = vi.fn();
    const unsub = aiBus.on('carousel:changed', changedFn);

    render(<Carousel id="test-carousel" slides={slides} onSlideChange={onSlideChange} />);
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));
    expect(changedFn).toHaveBeenCalledWith({ id: 'test-carousel', activeIndex: 0, previousIndex: undefined });

    fireEvent.click(screen.getByLabelText('Go to slide 2'));

    await waitFor(() => expect(screen.getByLabelText('Go to slide 2')).toHaveAttribute('aria-selected', 'true'));
    expect(onSlideChange).toHaveBeenCalledWith(1);
    expect(changedFn).toHaveBeenCalledWith({ id: 'test-carousel', activeIndex: 1, previousIndex: 0 });

    unsub();
  });

  it('advances automatically via embla\'s scrollNext when autoplay is set', async () => {
    vi.useFakeTimers();
    try {
      render(<Carousel slides={slides} autoplay={{ delayMs: 1000 }} />);
      await vi.waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));

      // The autoplay interval's callback calls the mocked scrollNext, which
      // synchronously emits 'select' -> Carousel's onSelect -> several real
      // setState calls — act() is what's needed around the fake-timer
      // advance itself, not just an await afterward, since nothing else
      // here is wrapping those updates.
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(mocks.scrollNext).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not autoplay when the prop is omitted', async () => {
    vi.useFakeTimers();
    try {
      render(<Carousel slides={slides} />);
      await vi.waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));

      vi.advanceTimersByTime(5000);
      expect(mocks.scrollNext).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('clicking the previous arrow calls embla\'s scrollPrev, once scrolled off the first slide', async () => {
    render(<Carousel slides={slides} />);
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));

    // "Previous slide" only renders once canScrollPrev is true -- scroll
    // forward first, same as the "prev hidden at the start" test above
    // confirms it's absent initially.
    fireEvent.click(screen.getByLabelText('Go to slide 2'));
    await waitFor(() => expect(screen.getByLabelText('Previous slide')).toBeInTheDocument());

    fireEvent.click(screen.getByLabelText('Previous slide'));
    expect(mocks.scrollPrev).toHaveBeenCalledTimes(1);
  });

  describe('dot tablist keyboard navigation (hand-rolled roving tabindex)', () => {
    it('ArrowRight moves to the next dot and moves focus to it', async () => {
      render(<Carousel slides={slides} />);
      await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));

      fireEvent.keyDown(screen.getByLabelText('Go to slide 1'), { key: 'ArrowRight' });
      expect(mocks.scrollTo).toHaveBeenCalledWith(1);
      await waitFor(() => expect(screen.getByLabelText('Go to slide 2')).toHaveFocus());
    });

    it('ArrowLeft is a no-op on the first dot when loop is false', async () => {
      render(<Carousel slides={slides} />);
      await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));

      fireEvent.keyDown(screen.getByLabelText('Go to slide 1'), { key: 'ArrowLeft' });
      expect(mocks.scrollTo).not.toHaveBeenCalled();
    });

    it('ArrowRight wraps to the first dot on the last dot when loop is true', async () => {
      render(<Carousel slides={slides} loop />);
      await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));

      fireEvent.keyDown(screen.getByLabelText('Go to slide 3'), { key: 'ArrowRight' });
      expect(mocks.scrollTo).toHaveBeenCalledWith(0);
    });

    it('ArrowLeft wraps to the last dot on the first dot when loop is true', async () => {
      render(<Carousel slides={slides} loop />);
      await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));

      fireEvent.keyDown(screen.getByLabelText('Go to slide 1'), { key: 'ArrowLeft' });
      expect(mocks.scrollTo).toHaveBeenCalledWith(2);
    });

    it('Home jumps to the first dot, End jumps to the last', async () => {
      render(<Carousel slides={slides} />);
      await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));

      fireEvent.keyDown(screen.getByLabelText('Go to slide 2'), { key: 'End' });
      expect(mocks.scrollTo).toHaveBeenLastCalledWith(2);

      fireEvent.keyDown(screen.getByLabelText('Go to slide 3'), { key: 'Home' });
      expect(mocks.scrollTo).toHaveBeenLastCalledWith(0);
    });

    it('an unhandled key does nothing', async () => {
      render(<Carousel slides={slides} />);
      await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));

      fireEvent.keyDown(screen.getByLabelText('Go to slide 1'), { key: 'a' });
      expect(mocks.scrollTo).not.toHaveBeenCalled();
    });
  });

  it('re-measures scroll snaps and re-selects on embla\'s "reInit" event (e.g. a resize)', async () => {
    render(<Carousel slides={slides} />);
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));

    // Simulates what a real resize-triggered Embla reInit reports: the
    // snap-point count itself changed (e.g. a responsive slidesToScroll).
    mocks.state.scrollSnaps = [0, 1];
    act(() => {
      mocks.emit('reInit');
    });

    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(2));
  });
});
