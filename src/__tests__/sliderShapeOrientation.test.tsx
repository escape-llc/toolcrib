import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Slider } from '../components/Form/Slider';
import { RangeSlider } from '../components/Form/RangeSlider';
import { SliderThemeSlice, defaultSliderState, getSliderVariables } from '../components/Form/SliderSlice';
import { getSparseVariables } from '../theme/slice';
import { setTo } from '../theme/patchAlgebra';
import { scaleVariables, resolveSize } from '../theme/scale';
import { evalCss } from './testUtils/cssCalc';

/** A slice variable as a rem number, resolved over the scale variables and its siblings. */
const rem = (vars: Record<string, string>, name: string) => evalCss(vars[name], { ...scaleVariables(), ...vars });

// Detent ticks are a repeating-linear-gradient on the track (the element that
// carries the track-height variable); find it from the thumb.
const trackOf = (thumb: HTMLElement) => thumb.closest('[style*="--ai-slider-track-height"]') as HTMLElement;
const trackBackground = (container: HTMLElement) => {
  const el = Array.from(container.querySelectorAll<HTMLElement>('[style]'))
    .find(n => n.style.flexGrow === '1');
  return el?.style.backgroundImage ?? '';
};

// #1308 step 7 batch 7: the slice is grouped (`thumb` is the sum `{ shape, size }`, `detents` the choice `{ mode }`, see `testUtils/slicesBatch7.ts`);
// every behavioural assertion is kept, only the state and override shapes move
describe('SliderSlice thumbShape and detents', () => {
  it('defaults are unchanged: round thumb, no detents', () => {
    const vars = getSliderVariables(defaultSliderState);
    expect(vars['--ai-slider-thumb-radius']).toBe('50%');
    // old md thumb was 1.125rem; the scale expression evaluates to it at scale 1 (#1210)
    expect(rem(vars, '--ai-slider-thumb-width')).toBeCloseTo(1.125, 9);
    expect(rem(vars, '--ai-slider-thumb-height')).toBeCloseTo(1.125, 9);
    // the literal fallbacks go (#1308 step 7); the name is the contract
    expect(vars['--ai-slider-thumb-face']).toBe('var(--ai-color-surface)');
    expect(vars['--ai-slider-detents']).toBe('transparent');
  });

  it('cap emits a narrower, taller thumb with a centre line in rem', () => {
    const vars = getSliderVariables({ ...defaultSliderState, thumb: { shape: 'cap', size: 'md' } });
    expect(rem(vars, '--ai-slider-thumb-width')).toBeCloseTo(1.125 * 0.6, 9);
    expect(rem(vars, '--ai-slider-thumb-height')).toBeCloseTo(1.125 * 1.2, 9);
    const t = resolveSize('thickness', 'md');
    expect(vars['--ai-slider-thumb-face']).toContain(`${t} 100%`);
    expect(vars['--ai-slider-thumb-face-vertical']).toContain(`100% ${t}`);
    expect(JSON.stringify(vars)).not.toMatch(/\d(px)\b/);
  });

  it('detents on emits a tick colour', () => {
    const vars = getSliderVariables({ ...defaultSliderState, detents: { mode: 'on' } });
    expect(vars['--ai-slider-detents']).toContain('color-mix');
  });

  it('a partial override emits only the variables its field owns', () => {
    const sparse = getSparseVariables(SliderThemeSlice, { detents: setTo({ mode: 'on' }) });
    expect(Object.keys(sparse)).toEqual(['--ai-slider-detents']);
  });
});

describe('Slider / RangeSlider orientation', () => {
  it('Slider is horizontal by default', () => {
    render(<Slider name="v" aria-label="V" value={5} min={0} max={10} onChange={vi.fn()} />);
    expect(screen.getByRole('slider')).toHaveAttribute('aria-orientation', 'horizontal');
  });

  it('a vertical Slider gets aria-orientation=vertical and swapped axes', () => {
    const { container } = render(<Slider name="v" aria-label="V" orientation="vertical" value={5} min={0} max={10} onChange={vi.fn()} />);
    const thumb = screen.getByRole('slider');
    expect(thumb).toHaveAttribute('aria-orientation', 'vertical');
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.height).toBe('100%');
    expect(root.style.width).toBe('');
    const track = trackOf(thumb);
    expect(track.style.width).toBe('var(--ai-slider-track-height)');
    expect(track.style.height).toBe('');
  });

  it('a vertical RangeSlider gets aria-orientation=vertical on both thumbs and swapped axes', () => {
    const { container } = render(<RangeSlider name="r" aria-label="R" orientation="vertical" value={[2, 8]} min={0} max={10} onChange={vi.fn()} />);
    const thumbs = screen.getAllByRole('slider');
    expect(thumbs).toHaveLength(2);
    thumbs.forEach(t => expect(t).toHaveAttribute('aria-orientation', 'vertical'));
    const root = Array.from(container.querySelectorAll<HTMLElement>('[style]')).find(n => n.style.opacity === '1')!;
    expect(root.style.height).toBe('100%');
    expect(trackOf(thumbs[0]).style.width).toBe('var(--ai-slider-track-height)');
  });

  it('a RangeSlider is horizontal by default', () => {
    render(<RangeSlider name="r" aria-label="R" value={[2, 8]} onChange={vi.fn()} />);
    screen.getAllByRole('slider').forEach(t => expect(t).toHaveAttribute('aria-orientation', 'horizontal'));
  });
});

describe('Slider detent ticks', () => {
  it('draw no ticks by default (detents off draws transparent ticks only when asked)', () => {
    const { container } = render(<Slider name="v" aria-label="V" value={2} min={0} max={10} step={1} onChange={vi.fn()} />);
    // The gradient is present for a small range, but its colour var is transparent unless detents is on.
    expect(container.firstElementChild).toBeTruthy();
    expect((container.firstElementChild as HTMLElement).style.getPropertyValue('--ai-slider-detents')).toBe('');
  });

  it('with detents on and at most 32 steps, the track carries the tick gradient', () => {
    const { container } = render(<Slider name="v" aria-label="V" value={2} min={0} max={10} step={1} overrides={{ detents: setTo({ mode: 'on' }) }} onChange={vi.fn()} />);
    expect((container.firstElementChild as HTMLElement).style.getPropertyValue('--ai-slider-detents')).toContain('color-mix');
    expect(trackBackground(container)).toContain('repeating-linear-gradient');
    expect(trackBackground(container)).toContain('0.0625rem');
  });

  it('draws none above 32 steps', () => {
    const { container } = render(<Slider name="v" aria-label="V" value={2} min={0} max={100} step={1} overrides={{ detents: setTo({ mode: 'on' }) }} onChange={vi.fn()} />);
    expect(trackBackground(container)).toBe('none');
  });

  it('toggling detents on a live slider swaps the image without React style warnings', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const props = { name: 'v', 'aria-label': 'V', value: 2, min: 0, max: 10, step: 1, onChange: vi.fn() } as const;
    const { container, rerender } = render(<Slider {...props} overrides={{ detents: setTo({ mode: 'on' }) }} />);
    expect(trackBackground(container)).toContain('repeating-linear-gradient');
    rerender(<Slider {...props} overrides={{ detents: setTo({ mode: 'off' }) }} max={100} />);
    expect(trackBackground(container)).toBe('none');
    rerender(<Slider {...props} overrides={{ detents: setTo({ mode: 'on' }) }} />);
    expect(trackBackground(container)).toContain('repeating-linear-gradient');
    expect(error.mock.calls.filter(c => String(c[0]).includes('style property'))).toEqual([]);
    error.mockRestore();
  });

  it('exactly 32 steps still draws; 33 does not', () => {
    const a = render(<Slider name="v" aria-label="V" value={2} min={0} max={32} step={1} overrides={{ detents: setTo({ mode: 'on' }) }} onChange={vi.fn()} />);
    expect(trackBackground(a.container)).toContain('repeating-linear-gradient');
    a.unmount();
    const b = render(<Slider name="v" aria-label="V" value={2} min={0} max={33} step={1} overrides={{ detents: setTo({ mode: 'on' }) }} onChange={vi.fn()} />);
    expect(trackBackground(b.container)).toBe('none');
  });

  it('draws none when the range is not a whole number of steps, but tolerates float error', () => {
    // 0–10 by 3 is 3.33 steps: evenly spaced ticks would sit where the thumb can't stop.
    const a = render(<Slider name="v" aria-label="V" value={3} min={0} max={10} step={3} overrides={{ detents: setTo({ mode: 'on' }) }} onChange={vi.fn()} />);
    expect(trackBackground(a.container)).toBe('none');
    a.unmount();
    // 0–0.3 by 0.1 is 2.9999999999999996 in floating point: still 3 whole steps.
    const b = render(<Slider name="v" aria-label="V" value={0.1} min={0} max={0.3} step={0.1} overrides={{ detents: setTo({ mode: 'on' }) }} onChange={vi.fn()} />);
    expect(trackBackground(b.container)).toContain('/ 3)');
  });

  it('a vertical slider ticks upward, and RangeSlider shares the behaviour', () => {
    const v = render(<Slider name="v" aria-label="V" orientation="vertical" value={2} min={0} max={10} overrides={{ detents: setTo({ mode: 'on' }) }} onChange={vi.fn()} />);
    expect(trackBackground(v.container)).toContain('to top');
    v.unmount();
    const r = render(<RangeSlider name="r" aria-label="R" value={[2, 8]} min={0} max={10} overrides={{ detents: setTo({ mode: 'on' }) }} onChange={vi.fn()} />);
    expect(trackBackground(r.container)).toContain('repeating-linear-gradient');
  });
});
