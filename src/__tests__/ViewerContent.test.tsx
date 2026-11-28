import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ViewerContent } from '../components/Viewer/ViewerContent';
import { aiBus } from '../eventBus/eventBus';
import { axe } from './testUtils/axe';

const items = [
  { id: 'a', src: '/a.jpg', alt: 'Photo A', caption: 'Caption A' },
  { id: 'b', src: '/b.jpg', alt: 'Photo B', caption: 'Caption B' },
  { id: 'c', src: '/c.jpg', alt: 'Photo C' },
];

describe('ViewerContent', () => {
  // The whole point of the content/shell split: this must work with no
  // Modal/overlay wrapper at all -- every test in this file renders it
  // standalone, not just this one, but this one names that explicitly.
  it('renders the active item standalone, with no host at all', async () => {
    render(<ViewerContent items={items} defaultActiveIndex={0} />);
    expect(screen.getByAltText('Photo A')).toHaveAttribute('src', '/a.jpg');
    expect(screen.getByText('Caption A')).toBeInTheDocument();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('keeps prev mounted but aria-disabled at the first item, and ignores clicks on it', () => {
    const onIndexChange = vi.fn();
    render(<ViewerContent items={items} defaultActiveIndex={0} onIndexChange={onIndexChange} />);
    expect(screen.getByLabelText('Previous item')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByLabelText('Next item')).toHaveAttribute('aria-disabled', 'false');
    fireEvent.click(screen.getByLabelText('Previous item'));
    expect(onIndexChange).not.toHaveBeenCalled();
  });

  it('keeps next mounted but aria-disabled at the last item', () => {
    render(<ViewerContent items={items} defaultActiveIndex={items.length - 1} />);
    expect(screen.getByLabelText('Previous item')).toHaveAttribute('aria-disabled', 'false');
    expect(screen.getByLabelText('Next item')).toHaveAttribute('aria-disabled', 'true');
  });

  it('regression: focus stays on Next after navigating onto the last item, and on Prev back at the first', () => {
    render(<ViewerContent items={items} defaultActiveIndex={1} />);
    const next = screen.getByLabelText('Next item');
    act(() => { next.focus(); });
    fireEvent.click(next);
    expect(screen.getByAltText('Photo C')).toBeInTheDocument();
    expect(screen.getByLabelText('Next item')).toBe(next);
    expect(next).toHaveFocus();
    expect(next).toHaveAttribute('aria-disabled', 'true');

    const prev = screen.getByLabelText('Previous item');
    act(() => { prev.focus(); });
    fireEvent.click(prev);
    fireEvent.click(prev);
    expect(screen.getByAltText('Photo A')).toBeInTheDocument();
    expect(prev).toHaveFocus();
    expect(prev).toHaveAttribute('aria-disabled', 'true');
  });

  it('announces the item position and label in a polite live region when the item changes', () => {
    render(<ViewerContent items={items} defaultActiveIndex={0} />);
    const region = screen.getByText('Item 1 of 3: Photo A').parentElement!;
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toHaveAttribute('aria-atomic', 'true');
    fireEvent.click(screen.getByLabelText('Next item'));
    expect(region).toHaveTextContent('Item 2 of 3: Photo B');
  });

  it('navigates via the next/prev buttons, calling onIndexChange and emitting viewer:item_changed', () => {
    const onIndexChange = vi.fn();
    const changedFn = vi.fn();
    const unsub = aiBus.on('viewer:item_changed', changedFn);

    render(<ViewerContent id="test-viewer" items={items} defaultActiveIndex={0} onIndexChange={onIndexChange} />);
    expect(changedFn).toHaveBeenCalledWith({ id: 'test-viewer', activeIndex: 0 });

    fireEvent.click(screen.getByLabelText('Next item'));
    expect(onIndexChange).toHaveBeenCalledWith(1);
    expect(changedFn).toHaveBeenCalledWith({ id: 'test-viewer', activeIndex: 1 });
    expect(screen.getByAltText('Photo B')).toBeInTheDocument();

    unsub();
  });

  it('navigates via ArrowLeft/ArrowRight keyboard shortcuts', () => {
    render(<ViewerContent items={items} defaultActiveIndex={0} />);

    fireEvent.keyDown(screen.getByLabelText('Zoom in'), { key: 'ArrowRight' });
    expect(screen.getByAltText('Photo B')).toBeInTheDocument();

    fireEvent.keyDown(screen.getByLabelText('Zoom in'), { key: 'ArrowLeft' });
    expect(screen.getByAltText('Photo A')).toBeInTheDocument();
  });

  describe('regression: shortcuts are scoped to the viewer, not the whole document (#852)', () => {
    // The listener used to sit on `document` and preventDefault() arrow/+/-/=
    // everywhere, so an inline viewer ate those keys in every text field on
    // the page.
    it('ignores keys typed in an input outside the viewer', () => {
      render(
        <>
          <input aria-label="Elsewhere" />
          <ViewerContent items={items} defaultActiveIndex={0} />
        </>,
      );
      const input = screen.getByLabelText('Elsewhere');

      expect(fireEvent.keyDown(input, { key: 'ArrowRight' })).toBe(true); // not default-prevented
      expect(fireEvent.keyDown(input, { key: '+' })).toBe(true);
      expect(screen.getByAltText('Photo A')).toBeInTheDocument();
      expect(screen.getByLabelText('Zoom in')).toHaveAttribute('aria-pressed', 'false');
    });

    it('leaves Ctrl/Cmd +/- (browser zoom) alone', () => {
      render(<ViewerContent items={items} defaultActiveIndex={0} />);
      const zoomButton = screen.getByLabelText('Zoom in');

      expect(fireEvent.keyDown(zoomButton, { key: '+', ctrlKey: true })).toBe(true);
      expect(fireEvent.keyDown(zoomButton, { key: '=', metaKey: true })).toBe(true);
      expect(zoomButton).toHaveAttribute('aria-pressed', 'false');

      fireEvent.keyDown(zoomButton, { key: '+' });
      expect(screen.getByLabelText('Zoom out')).toHaveAttribute('aria-pressed', 'true');
    });

    it('lets arrows pan while zoomed instead of navigating, and zooms out on - or _', () => {
      render(<ViewerContent items={items} defaultActiveIndex={0} />);
      const zoomButton = screen.getByLabelText('Zoom in');
      fireEvent.keyDown(zoomButton, { key: '=' });

      // jsdom has no scrollBy; the real panning is checked in e2e.
      const scrollBy = vi.fn();
      (zoomButton.parentElement as HTMLElement).scrollBy = scrollBy;
      fireEvent.keyDown(zoomButton, { key: 'ArrowRight' });
      expect(scrollBy).toHaveBeenCalledWith({ left: 40, top: 0 });
      expect(screen.getByAltText('Photo A')).toBeInTheDocument();

      fireEvent.keyDown(zoomButton, { key: '_' });
      expect(zoomButton).toHaveAttribute('aria-pressed', 'false');
      fireEvent.keyDown(zoomButton, { key: 'ArrowRight' });
      expect(screen.getByAltText('Photo B')).toBeInTheDocument();
    });
  });

  it('supports controlled activeIndex', () => {
    const { rerender } = render(<ViewerContent items={items} activeIndex={0} onIndexChange={() => {}} />);
    expect(screen.getByAltText('Photo A')).toBeInTheDocument();

    rerender(<ViewerContent items={items} activeIndex={2} onIndexChange={() => {}} />);
    expect(screen.getByAltText('Photo C')).toBeInTheDocument();
  });

  it('renders a close button only when onClose is provided', () => {
    const { rerender } = render(<ViewerContent items={items} />);
    expect(screen.queryByLabelText('Close viewer')).not.toBeInTheDocument();

    const onClose = vi.fn();
    rerender(<ViewerContent items={items} onClose={onClose} />);
    fireEvent.click(screen.getByLabelText('Close viewer'));
    expect(onClose).toHaveBeenCalled();
  });

  it('toggles zoom on image click', () => {
    render(<ViewerContent items={items} defaultActiveIndex={0} />);
    const img = screen.getByAltText('Photo A');
    const zoomButton = screen.getByLabelText('Zoom in');
    expect(zoomButton).toHaveStyle({ cursor: 'zoom-in' });

    fireEvent.click(img);
    expect(screen.getByLabelText('Zoom out')).toHaveStyle({ cursor: 'zoom-out' });

    fireEvent.click(img);
    expect(screen.getByLabelText('Zoom in')).toHaveStyle({ cursor: 'zoom-in' });
  });

  describe('regression: zoom toggle is keyboard-operable (mouse-only <img onClick> before this fix)', () => {
    // The zoom control used to be a plain <img onClick>, which isn't
    // natively focusable and has no keyboard-activation path at all -- Tab
    // could never reach it, and there was no ARIA state exposing whether it
    // was zoomed. Wrapping it in a real <button> gives Tab reachability,
    // Enter/Space activation, and aria-pressed for free -- asserted here
    // directly rather than assumed.
    it('exposes the zoom toggle as a real, keyboard-reachable button with aria-pressed state', () => {
      render(<ViewerContent items={items} defaultActiveIndex={0} />);
      const zoomButton = screen.getByLabelText('Zoom in');

      expect(zoomButton.tagName).toBe('BUTTON');
      expect(zoomButton.tabIndex).toBe(0); // native <button>s are focusable by default, no explicit tabIndex needed
      expect(zoomButton).toHaveAttribute('aria-pressed', 'false');

      fireEvent.click(zoomButton);

      expect(screen.getByLabelText('Zoom out')).toHaveAttribute('aria-pressed', 'true');
    });
  });
});
