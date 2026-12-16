import { describe, it, expect, vi } from 'vitest';
import { setTo } from '../theme/patchAlgebra';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { HoverCard } from '../components/HoverCard/HoverCard';
import { AspectRatio } from '../components/Layout/AspectRatio';
import { Toolbar } from '../components/Toolbar/Toolbar';
import { aiBus } from '../eventBus/eventBus';
import { axe } from './testUtils/axe';
import { scaleVariables } from '../theme/scale';
import { evalCss } from './testUtils/cssCalc';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as any;
  (globalThis as any).ResizeObserver = ResizeObserverMock as any;
}

describe('HoverCard Component', () => {
  it('opens on hover and closes when the pointer leaves, emitting hovercard:shown/hidden', async () => {
    const shownFn = vi.fn();
    const hiddenFn = vi.fn();
    const unsubShown = aiBus.on('hovercard:shown', shownFn);
    const unsubHidden = aiBus.on('hovercard:hidden', hiddenFn);

    render(
      <HoverCard id="test-hovercard" content={<span>Rich preview content</span>} openDelay={0} closeDelay={0}>
        <a href="#profile">@jane</a>
      </HoverCard>
    );
    // Closed-state scan: HoverCard's content is Portal-rendered, so this is
    // real DOM the closed-state markup genuinely doesn't include yet --
    // distinct from, and no substitute for, the open-state scan below.
    expect(await axe(document.body)).toHaveNoViolations();

    // Base UI's hover handling listens to mouse events, not pointer events.
    const trigger = screen.getByText('@jane');
    fireEvent.mouseEnter(trigger);
    fireEvent.mouseMove(trigger);
    await waitFor(() => expect(screen.getByText('Rich preview content')).toBeInTheDocument());
    expect(shownFn).toHaveBeenCalledWith({ id: 'test-hovercard' });
    expect(await axe(document.body)).toHaveNoViolations();

    fireEvent.mouseLeave(trigger);
    await waitFor(() => expect(screen.queryByText('Rich preview content')).not.toBeInTheDocument());
    expect(hiddenFn).toHaveBeenCalledWith({ id: 'test-hovercard' });

    unsubShown();
    unsubHidden();
  });

  it('applies overrides (the shadow and border groups) as scoped CSS custom properties on the content', async () => {
    render(
      <HoverCard
        content={<span>Preview</span>}
        openDelay={0}
        closeDelay={0}
        overrides={{ shadow: setTo({ step: 'lg' }), border: setTo({ step: 'none' }) }}
      >
        <a href="#profile">@jane</a>
      </HoverCard>
    );

    fireEvent.mouseEnter(screen.getByText('@jane'));
    fireEvent.mouseMove(screen.getByText('@jane'));
    await waitFor(() => expect(screen.getByText('Preview')).toBeInTheDocument());
    const content = document.querySelector('.ai-hovercard-content') as HTMLElement;

    expect(content.style.getPropertyValue('--ai-hovercard-shadow')).not.toBe('');
    expect(content.style.getPropertyValue('--ai-hovercard-border')).toBe('none');
  });
});

describe('AspectRatio Component', () => {
  it('renders its child content', () => {
    render(
      <AspectRatio ratio={16 / 9}>
        <img src="thumb.png" alt="A thumbnail" />
      </AspectRatio>
    );
    expect(screen.getByAltText('A thumbnail')).toBeInTheDocument();
  });

  // The `ratio` prop is the entire point of this component — worth
  // confirming it actually changes the rendered box, not just that
  // *a* box with *some* ratio renders (the padding-bottom-percentage
  // technique AspectRatio uses is easy to get right for one ratio and wrong for
  // a different one without either failing the "renders" assertion alone).
  it('produces a different padding-bottom percentage for different ratios', () => {
    const { container: square } = render(
      <AspectRatio ratio={1}>
        <img src="a.png" alt="square" />
      </AspectRatio>
    );
    const { container: wide } = render(
      <AspectRatio ratio={16 / 9}>
        <img src="b.png" alt="wide" />
      </AspectRatio>
    );
    // The outer box carries the ratio as padding-bottom.
    const squareWrapper = square.firstElementChild as HTMLElement;
    const wideWrapper = wide.firstElementChild as HTMLElement;

    expect(squareWrapper.style.paddingBottom).toBe('100%');
    expect(wideWrapper.style.paddingBottom).toBe('56.25%');
  });
});

describe('Toolbar roving-focus upgrade', () => {
  it('exposes an accessible toolbar landmark role', () => {
    render(
      <Toolbar>
        <Toolbar.Left>
          <span>Title</span>
        </Toolbar.Left>
      </Toolbar>
    );
    expect(screen.getByRole('toolbar')).toBeInTheDocument();
  });

  it('still renders arbitrary (non-Toolbar.Button) children unaffected', () => {
    render(
      <Toolbar>
        <Toolbar.Left>
          <span>Title Text</span>
        </Toolbar.Left>
        <Toolbar.Right>
          <button>Plain Action</button>
        </Toolbar.Right>
      </Toolbar>
    );
    expect(screen.getByText('Title Text')).toBeInTheDocument();
    expect(screen.getByText('Plain Action')).toBeInTheDocument();
  });

  it('registers Toolbar.Button items with the roving-focus group, unlike a plain button', () => {
    // Roving tabindex (#702, Base UI): once the group settles, the one
    // Toolbar.Button is the group's single tab stop (tabindex 0), while a
    // plain button inside the toolbar keeps its own native tab order and
    // gets no tabindex from the group at all.
    render(
      <Toolbar>
        <Toolbar.Left>
          <Toolbar.Button>Roving</Toolbar.Button>
          <button>Plain</button>
        </Toolbar.Left>
      </Toolbar>
    );

    expect(screen.getByText('Roving')).toHaveAttribute('tabindex', '0');
    expect(screen.getByText('Plain')).not.toHaveAttribute('tabindex');
  });

  it('applies a slotGap override as a scoped CSS custom property on the root', () => {
    render(
      <Toolbar overrides={{ slotGap: setTo({ step: 'lg' }) }}>
        <Toolbar.Left>
          <span>Title</span>
        </Toolbar.Left>
      </Toolbar>
    );
    // lg is 1.5x the md slot gap (0.5rem = 8px) on the ladder (#1208).
    expect(evalCss(screen.getByRole('toolbar').style.getPropertyValue('--ai-toolbar-slot-gap'), scaleVariables()) * 16).toBeCloseTo(12, 9);
  });

  // Toolbar.Button is composed via Base UI's render prop (Toolbar.Button
  // rendering toolcrib's own <Button>) — a real place a prop like `disabled`
  // could get lost in transit without ever surfacing as a type error, since
  // both layers separately accept a `disabled` prop of the same name.
  it('forwards disabled through to the real button and blocks its onClick', () => {
    const onClick = vi.fn();
    render(
      <Toolbar>
        <Toolbar.Left>
          <Toolbar.Button disabled onClick={onClick}>
            Action
          </Toolbar.Button>
        </Toolbar.Left>
      </Toolbar>
    );
    const button = screen.getByText('Action').closest('button') as HTMLButtonElement;
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});
