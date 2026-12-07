import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Filmstrip } from '../components/Filmstrip/Filmstrip';
import { aiBus } from '../eventBus/eventBus';
import { LocaleProvider } from '../components/Locale/LocaleContext';
import { axe } from './testUtils/axe';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as any;
  (globalThis as any).ResizeObserver = ResizeObserverMock as any;
}

describe('Filmstrip', () => {
  const items = [
    { id: 'p1', content: <span>Photo 1</span>, label: 'Photo 1' },
    { id: 'p2', content: <span>Photo 2</span>, label: 'Photo 2' },
    { id: 'p3', content: <span>Photo 3</span>, label: 'Photo 3' },
  ];

  it('renders every item and marks the active one via aria-selected (controlled mode)', async () => {
    const handleChange = vi.fn();
    render(<Filmstrip id="demo" items={items} activeId="p1" onChange={handleChange} />);

    expect(screen.getByText('Photo 1')).toBeInTheDocument();
    expect(screen.getByText('Photo 2')).toBeInTheDocument();
    expect(screen.getByText('Photo 3')).toBeInTheDocument();
    expect(screen.getByLabelText('Photo 1')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Photo 2')).toHaveAttribute('aria-selected', 'false');
    expect(await axe(document.body)).toHaveNoViolations();

    fireEvent.click(screen.getByLabelText('Photo 2'));
    expect(handleChange).toHaveBeenCalledWith('p2');
  });

  it('names the listbox per instance, falling back to the Locale string (#1039)', () => {
    render(
      <>
        <Filmstrip id="named" items={items} aria-label="Trip photos" />
        <LocaleProvider strings={{ filmstrip: { label: 'Bande' } }}>
          <Filmstrip id="localized" items={items} />
        </LocaleProvider>
        <Filmstrip id="default" items={items} />
      </>
    );
    expect(screen.getByRole('listbox', { name: 'Trip photos' })).toBeInTheDocument();
    expect(screen.getByRole('listbox', { name: 'Bande' })).toBeInTheDocument();
    expect(screen.getByRole('listbox', { name: 'Filmstrip' })).toBeInTheDocument();
  });

  it('aria-labelledby names the listbox and wins over aria-label (#1039)', () => {
    render(
      <>
        <h2 id="strip-heading">Holiday</h2>
        <Filmstrip id="labelled" items={items} aria-label="ignored" aria-labelledby="strip-heading" />
      </>
    );
    expect(screen.getByRole('listbox', { name: 'Holiday' })).toBeInTheDocument();
  });

  // The scroll buttons render only when the strip overflows, and jsdom
  // reports 0 for every layout size, so overflow is faked on the prototype
  // before render (the first measurement runs in an effect on mount), the
  // same way Breadcrumb.test.tsx does.
  it('names the scroll buttons from the Locale strings (#1039)', () => {
    const scrollWidth = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(1000);
    const clientWidth = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
    const scrollLeft = vi.spyOn(Element.prototype, 'scrollLeft', 'get').mockReturnValue(50);
    try {
      render(
        <LocaleProvider strings={{ filmstrip: { scrollLeft: 'Vers la gauche', scrollRight: 'Vers la droite' } }}>
          <Filmstrip id="scrolling" items={items} />
        </LocaleProvider>
      );
      expect(screen.getByRole('button', { name: 'Vers la gauche' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Vers la droite' })).toBeInTheDocument();
    } finally {
      scrollWidth.mockRestore();
      clientWidth.mockRestore();
      scrollLeft.mockRestore();
    }
  });

  it('manages its own active item when uncontrolled', () => {
    render(<Filmstrip id="uncontrolled-demo" items={items} defaultActiveId="p1" />);

    expect(screen.getByLabelText('Photo 1')).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(screen.getByLabelText('Photo 3'));
    expect(screen.getByLabelText('Photo 3')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Photo 1')).toHaveAttribute('aria-selected', 'false');
  });

  it('does not select a disabled item', () => {
    const disabledItems = [
      { id: 'p1', content: <span>Photo 1</span>, label: 'Photo 1' },
      { id: 'p2', content: <span>Photo 2</span>, label: 'Photo 2', disabled: true },
    ];
    render(<Filmstrip id="disabled-demo" items={disabledItems} defaultActiveId="p1" />);

    fireEvent.click(screen.getByLabelText('Photo 2'));
    expect(screen.getByLabelText('Photo 1')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Photo 2')).toHaveAttribute('aria-selected', 'false');
  });

  it('gives only the active item tabIndex 0 (roving tabindex, per the WAI-ARIA APG Listbox pattern) — the rest are -1, not individually Tab-stoppable', () => {
    render(<Filmstrip id="roving-demo" items={items} activeId="p2" onChange={vi.fn()} />);
    expect(screen.getByLabelText('Photo 1')).toHaveAttribute('tabindex', '-1');
    expect(screen.getByLabelText('Photo 2')).toHaveAttribute('tabindex', '0');
    expect(screen.getByLabelText('Photo 3')).toHaveAttribute('tabindex', '-1');
  });

  it('falls back to the first enabled item for tabIndex 0 when activeId doesn\'t match any current item, so the strip is never entirely untabbable', () => {
    render(<Filmstrip id="fallback-demo" items={items} activeId="does-not-exist" onChange={vi.fn()} />);
    expect(screen.getByLabelText('Photo 1')).toHaveAttribute('tabindex', '0');
  });

  it('keeps the strip tabbable when the active item is disabled, and declares a horizontal listbox', () => {
    const withDisabled = items.map(it => (it.id === 'p2' ? { ...it, disabled: true } : it));
    render(<Filmstrip id="disabled-active" items={withDisabled} activeId="p2" onChange={vi.fn()} />);
    expect(screen.getByLabelText('Photo 2')).toHaveAttribute('tabindex', '-1');
    expect(screen.getByLabelText('Photo 1')).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('listbox')).toHaveAttribute('aria-orientation', 'horizontal');
  });

  it('ArrowRight/ArrowLeft move both the selection and real DOM focus to the adjacent item, skipping disabled ones', () => {
    const disabledItems = [
      { id: 'p1', content: <span>Photo 1</span>, label: 'Photo 1' },
      { id: 'p2', content: <span>Photo 2</span>, label: 'Photo 2', disabled: true },
      { id: 'p3', content: <span>Photo 3</span>, label: 'Photo 3' },
    ];
    const handleChange = vi.fn();
    render(<Filmstrip id="arrow-demo" items={disabledItems} activeId="p1" onChange={handleChange} />);

    fireEvent.keyDown(screen.getByLabelText('Photo 1'), { key: 'ArrowRight' });
    // Skips the disabled p2, lands on p3.
    expect(handleChange).toHaveBeenCalledWith('p3');
    expect(screen.getByLabelText('Photo 3')).toHaveFocus();

    fireEvent.keyDown(screen.getByLabelText('Photo 3'), { key: 'ArrowLeft' });
    expect(handleChange).toHaveBeenCalledWith('p1');
    expect(screen.getByLabelText('Photo 1')).toHaveFocus();
  });

  it('Home/End jump to the first/last enabled item', () => {
    const handleChange = vi.fn();
    render(<Filmstrip id="homeend-demo" items={items} activeId="p2" onChange={handleChange} />);

    fireEvent.keyDown(screen.getByLabelText('Photo 2'), { key: 'End' });
    expect(handleChange).toHaveBeenCalledWith('p3');

    fireEvent.keyDown(screen.getByLabelText('Photo 3'), { key: 'Home' });
    expect(handleChange).toHaveBeenCalledWith('p1');
  });

  // #1159. Oracle: the issue's ruling 2 and the WAI-ARIA APG on keeping a
  // focused control focusable. The strip's scroll state comes from layout, so
  // it is faked on the prototype (as the locale test above does) with a
  // mutable scroll position that scrollBy moves and announces with a real
  // `scroll` event.
  describe('scroll arrows keep keyboard focus at the strip ends (#1159)', () => {
    const MAX = 900; // scrollWidth 1000 - clientWidth 100
    let pos = 0;
    const spies: Array<{ mockRestore: () => void }> = [];
    let scrollBySpy: ReturnType<typeof vi.fn>;

    const setPos = (value: number, el?: Element) => {
      pos = Math.max(0, Math.min(MAX, value));
      (el ?? document.querySelector('[role="listbox"]'))?.dispatchEvent(new Event('scroll'));
    };

    beforeEach(() => {
      pos = 0;
      spies.push(vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(1000));
      spies.push(vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100));
      spies.push(vi.spyOn(Element.prototype, 'scrollLeft', 'get').mockImplementation(() => pos));
      scrollBySpy = vi.fn(function (this: Element, opts: { left: number }) {
        setPos(pos + opts.left, this);
      });
      (Element.prototype as any).scrollBy = scrollBySpy;
    });

    afterEach(() => {
      spies.splice(0).forEach(s => s.mockRestore());
      delete (Element.prototype as any).scrollBy;
    });

    const renderStrip = () =>
      render(
        <LocaleProvider strings={{ filmstrip: { scrollLeft: 'Vers la gauche', scrollRight: 'Vers la droite' } }}>
          <Filmstrip id="pager-focus" items={items} />
        </LocaleProvider>
      );
    const rightArrow = () => screen.getByRole('button', { name: 'Vers la droite' });
    const leftArrow = () => screen.getByRole('button', { name: 'Vers la gauche' });

    it('a mid-strip arrow has no aria-disabled', () => {
      renderStrip();
      expect(rightArrow()).not.toHaveAttribute('aria-disabled');
      expect(screen.queryByRole('button', { name: 'Vers la gauche' })).not.toBeInTheDocument();
      act(() => setPos(300));
      expect(leftArrow()).not.toHaveAttribute('aria-disabled');
      expect(rightArrow()).not.toHaveAttribute('aria-disabled');
    });

    it('the right arrow that holds focus stays mounted, aria-disabled and focused at the end', async () => {
      renderStrip();
      const right = rightArrow();
      act(() => { right.focus(); });
      for (let i = 0; i < 5; i++) await userEvent.keyboard('{Enter}');

      expect(pos).toBe(MAX);
      expect(rightArrow()).toBe(right);
      expect(right).toHaveAttribute('aria-disabled', 'true');
      expect(right).not.toHaveAttribute('disabled');
      expect(right).toHaveFocus();
      expect(document.activeElement).not.toBe(document.body);

      const calls = scrollBySpy.mock.calls.length;
      fireEvent.click(right);
      await userEvent.keyboard('{Enter}');
      await userEvent.keyboard(' ');
      expect(scrollBySpy.mock.calls.length).toBe(calls);
      expect(right).toHaveFocus();
    });

    it('the right arrow unmounts once focus has moved elsewhere', async () => {
      renderStrip();
      const right = rightArrow();
      act(() => { right.focus(); });
      for (let i = 0; i < 5; i++) await userEvent.keyboard('{Enter}');
      expect(right).toHaveAttribute('aria-disabled', 'true');

      act(() => { screen.getByLabelText('Photo 1').focus(); });
      expect(screen.queryByRole('button', { name: 'Vers la droite' })).not.toBeInTheDocument();
    });

    it('the left arrow that holds focus stays mounted, aria-disabled and focused at the start, then unmounts after focus leaves', async () => {
      renderStrip();
      act(() => setPos(MAX));
      const left = leftArrow();
      act(() => { left.focus(); });
      for (let i = 0; i < 5; i++) await userEvent.keyboard('{Enter}');

      expect(pos).toBe(0);
      expect(leftArrow()).toBe(left);
      expect(left).toHaveAttribute('aria-disabled', 'true');
      expect(left).not.toHaveAttribute('disabled');
      expect(left).toHaveFocus();

      const calls = scrollBySpy.mock.calls.length;
      fireEvent.click(left);
      await userEvent.keyboard('{Enter}');
      expect(scrollBySpy.mock.calls.length).toBe(calls);

      act(() => { screen.getByLabelText('Photo 1').focus(); });
      expect(screen.queryByRole('button', { name: 'Vers la gauche' })).not.toBeInTheDocument();
    });

    it('an arrow that never had focus is not rendered when it cannot scroll', () => {
      renderStrip();
      expect(screen.queryByRole('button', { name: 'Vers la gauche' })).not.toBeInTheDocument();
      act(() => setPos(MAX));
      expect(screen.queryByRole('button', { name: 'Vers la droite' })).not.toBeInTheDocument();
      expect(leftArrow()).toBeInTheDocument();
    });
  });

  it('emits filmstrip:changed on mount and on every change, mirroring tab:changed\'s shape', () => {
    const changedFn = vi.fn();
    const unsub = aiBus.on('filmstrip:changed', changedFn);

    render(<Filmstrip id="events-demo" items={items} defaultActiveId="p1" />);
    expect(changedFn).toHaveBeenCalledWith({ id: 'events-demo', activeId: 'p1', previousId: undefined });

    fireEvent.click(screen.getByLabelText('Photo 2'));
    expect(changedFn).toHaveBeenCalledWith({ id: 'events-demo', activeId: 'p2', previousId: 'p1' });

    unsub();
  });
});
