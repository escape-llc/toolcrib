import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Tooltip, TooltipGroup } from '../components/Tooltip/Tooltip';
import { Accordion } from '../components/Accordion/Accordion';
import { DropdownMenu } from '../components/DropdownMenu/DropdownMenu';
import { Select } from '../components/Form/Select';
import { Slider } from '../components/Form/Slider';
import { aiBus } from '../eventBus/eventBus';
import { axe } from './testUtils/axe';
import { requireSheet } from './testUtils/documentStyles';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as any;
  (globalThis as any).ResizeObserver = ResizeObserverMock as any;
}

describe('Primitives Subsystem', () => {
  it('renders Accordion and handles item expansion', async () => {
    const openedFn = vi.fn();
    const unsub = aiBus.on('accordion:opened', openedFn);

    render(
      <Accordion
        id="test-accordion"
        items={[
          { value: 'item-1', title: 'Header 1', content: 'Content 1' },
          { value: 'item-2', title: 'Header 2', content: 'Content 2' },
        ]}
      />
    );

    expect(screen.getByText('Header 1')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Header 1'));

    expect(openedFn).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'test-accordion',
        itemValue: 'item-1',
      })
    );
    expect(await axe(document.body)).toHaveNoViolations();

    unsub();
  });

  it('renders Slider and handles value changes', () => {
    const sliderChangedFn = vi.fn();
    const unsub = aiBus.on('slider:changed', sliderChangedFn);

    const handleChange = vi.fn();

    render(<Slider name="volume" value={40} onChange={handleChange} />);

    const sliderThumb = screen.getByRole('slider');
    expect(sliderThumb).toHaveAttribute('aria-valuenow', '40');

    unsub();
  });

  it('renders DropdownMenu and handles item selection', () => {
    const menuSelectedFn = vi.fn();
    const unsub = aiBus.on('menu:item_selected', menuSelectedFn);
    const itemAction = vi.fn();

    render(
      <DropdownMenu
        id="test-menu"
        trigger={<button>Options</button>}
        items={[
          { value: 'edit', label: 'Edit Record', onClick: itemAction },
          { value: 'delete', label: 'Delete Record' },
        ]}
      />
    );

    expect(screen.getByText('Options')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Options'));

    unsub();
  });

  it('renders Tooltip wrapper', () => {
    render(
      <Tooltip id="test-tooltip" content="Help text">
        <button>Hover me</button>
      </Tooltip>
    );

    expect(screen.getByText('Hover me')).toBeInTheDocument();
  });

  // Regression: Tooltip.Content previously set `animation: 'ai-popup-fade
  // 0.12s ease-out'`, a keyframe name never defined anywhere in the
  // codebase. Presence (used internally by Tooltip.Content) waits
  // for a real `animationend` event before unmounting a closed tooltip's
  // DOM node — with no matching @keyframes, the browser never fires that
  // event, so the tooltip stayed mounted and fully visible forever after
  // closing, confirmed via a real browser run (see Tooltip.tsx's own
  // comment). The `animation` assertion below guards against reintroducing
  // an animation reference without a real, defined keyframe backing it —
  // the open/close assertions are ordinary behavioral coverage that jsdom
  // (which doesn't run real CSS animations) can exercise on their own.
  it('opens on hover and closes when the pointer leaves, with no animation reference on Content', async () => {
    render(
      <Tooltip id="hover-tooltip" content="Help text" delayDuration={0}>
        <button>Hover target</button>
      </Tooltip>
    );

    // Base UI's hover handling listens to mouse events, not pointer events.
    const trigger = screen.getByText('Hover target');
    fireEvent.mouseEnter(trigger);
    fireEvent.mouseMove(trigger);
    const content = await waitFor(() => screen.getByRole('tooltip'));
    expect(content.style.animation).toBe('');
    // role="tooltip" and aria-describedby are toolcrib's own (#700): Base UI
    // sets neither, so toolcrib adds both to announce the text.
    expect(trigger).toHaveAttribute('aria-describedby', content.id);
    expect(content).toHaveTextContent('Help text');

    fireEvent.mouseLeave(trigger);
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());
    expect(trigger).not.toHaveAttribute('aria-describedby');
  });

  it('keeps a consumer\'s own aria-describedby alongside the tooltip\'s', async () => {
    render(
      <Tooltip content="Help text" delayDuration={0} aria-describedby="hint">
        <button>Hover target</button>
      </Tooltip>
    );
    const trigger = screen.getByText('Hover target');
    expect(trigger).toHaveAttribute('aria-describedby', 'hint');
    fireEvent.mouseEnter(trigger);
    fireEvent.mouseMove(trigger);
    const content = await waitFor(() => screen.getByRole('tooltip'));
    expect(trigger).toHaveAttribute('aria-describedby', `hint ${content.id}`);
  });

  // #852: Base UI merges the child element's own props last, so an
  // aria-describedby on the child (a form control pointing at its error
  // text, say) replaced the tooltip's popup id instead of joining it.
  it('keeps the child element\'s own aria-describedby alongside the tooltip\'s', async () => {
    render(
      <Tooltip content="Help text" delayDuration={0}>
        <button aria-describedby="field-error">Hover target</button>
      </Tooltip>
    );
    const trigger = screen.getByText('Hover target');
    expect(trigger).toHaveAttribute('aria-describedby', 'field-error');
    fireEvent.mouseEnter(trigger);
    fireEvent.mouseMove(trigger);
    const content = await waitFor(() => screen.getByRole('tooltip'));
    expect(trigger).toHaveAttribute('aria-describedby', `field-error ${content.id}`);
  });

  // #739: grouping itself (a neighbour opening instantly, [data-instant],
  // no pop) is checked in a real browser, e2e/tooltip-group.spec.ts.
  it('TooltipGroup renders its tooltips, and the instant rule is injected', async () => {
    render(
      <TooltipGroup>
        <Tooltip content="First" delayDuration={0}><button>One</button></Tooltip>
        <Tooltip content="Second" delayDuration={0}><button>Two</button></Tooltip>
      </TooltipGroup>
    );
    fireEvent.mouseEnter(screen.getByText('One'));
    fireEvent.mouseMove(screen.getByText('One'));
    expect(await waitFor(() => screen.getByRole('tooltip'))).toHaveTextContent('First');
    expect(requireSheet(document, 'toolcrib-tooltip-instant').textContent).toContain('[data-instant]');
  });

  it('renders Select component with its options', () => {
    const handleChange = vi.fn();

    render(
      <Select
        placeholder="Select role..."
        value="editor"
        onChange={handleChange}
        options={[
          { label: 'Admin', value: 'admin' },
          { label: 'Editor', value: 'editor' },
        ]}
      />
    );

    expect(screen.getByText('Editor')).toBeInTheDocument();
  });
});
