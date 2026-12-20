// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { VuMeter } from '../components/VuMeter/VuMeter';
import { readStyle } from './testUtils/ruleReads';
import { FONT_MONO_FALLBACK } from '../theme/typography';
import { setTo } from '../theme/patchAlgebra';
import { StyleDomainProvider } from '../theme/StyleDomainContext';
import { getVuMeterVariables, VUMETER_THICKNESS_MAX, VUMETER_THICKNESS_MIN } from '../components/VuMeter/VuMeterSlice';

const part = (c: HTMLElement, name: string) => c.querySelector<HTMLElement>(`[data-ai-vumeter-part="${name}"]`);

describe('VuMeter', () => {
  it('is a named meter whose value is the clamped level', () => {
    const { getByRole, rerender } = render(<VuMeter label="Input level" level={0.42} title="42% of capacity" />);
    const meter = getByRole('meter', { name: 'Input level' });
    expect(meter.getAttribute('aria-valuemin')).toBe('0');
    expect(meter.getAttribute('aria-valuemax')).toBe('1');
    expect(meter.getAttribute('aria-valuenow')).toBe('0.42');
    expect(meter.getAttribute('aria-valuetext')).toBe('42% of capacity');
    rerender(<VuMeter label="Input level" level={7} valueText="over" title="t" />);
    expect(meter.getAttribute('aria-valuenow')).toBe('1');
    expect(meter.getAttribute('aria-valuetext')).toBe('over');
    rerender(<VuMeter label="Input level" level={-3} />);
    expect(meter.getAttribute('aria-valuenow')).toBe('0');
  });

  it('speaks the readout when it is the only text, and a lit alarm LED with the value', () => {
    const { getByRole, rerender } = render(<VuMeter label="Rx" level={0.5} value="1.2k pkt/s" />);
    const meter = getByRole('meter', { name: 'Rx' });
    // The readout carries the units, so it beats a bare aria-valuenow.
    expect(meter.getAttribute('aria-valuetext')).toBe('1.2k pkt/s');
    // The LED is aria-hidden: a lit alarm must reach assistive technology through the value text.
    rerender(<VuMeter label="Rx" level={0.5} value="1.2k pkt/s" led />);
    expect(meter.getAttribute('aria-valuetext')).toBe('1.2k pkt/s, alarm on');
    rerender(<VuMeter label="Rx" level={0.5} led />);
    expect(meter.getAttribute('aria-valuetext')).toBe('Alarm on');
    // A dim LED adds nothing, and an explicit valueText still wins over the readout.
    rerender(<VuMeter label="Rx" level={0.5} value="1.2k pkt/s" valueText="half" led={false} />);
    expect(meter.getAttribute('aria-valuetext')).toBe('half');
  });

  it('clips the fill to the level and draws only the parts that were asked for', () => {
    const { container, rerender } = render(<VuMeter label="L" level={0.25} />);
    expect(part(container, 'fill')!.getAttribute('data-ai-level')).toBe('25.0%');
    expect(part(container, 'fill')!.style.clipPath).toContain('75');
    for (const p of ['mark', 'peak', 'pressure', 'led', 'num']) expect(part(container, p)).toBeNull();

    rerender(<VuMeter label="L" level={0.25} mark={0.8} pressure={0.5} led value="1.2k/s" holdPeak />);
    expect(part(container, 'mark')!.style.left).toContain('80');
    expect(part(container, 'pressure')!.style.transform).toContain('scaleX(0.5');
    expect(part(container, 'led')!.getAttribute('data-ai-on')).toBe('true');
    expect(part(container, 'led')!.getAttribute('aria-hidden')).toBe('true');
    expect(part(container, 'num')!.textContent).toBe('1.2k/s');
    expect(part(container, 'peak')).not.toBeNull();

    rerender(<VuMeter label="L" level={0.25} led={false} scale={false} />);
    expect(part(container, 'scale')).toBeNull();
    expect(part(container, 'led')!.getAttribute('data-ai-on')).toBe('false');
  });

  it('holds the highest level as the peak while the level falls', () => {
    const { container, rerender } = render(<VuMeter label="L" level={0.9} holdPeak />);
    expect(part(container, 'peak')!.style.left).toContain('90');
    rerender(<VuMeter label="L" level={0.3} holdPeak />);
    expect(part(container, 'fill')!.getAttribute('data-ai-level')).toBe('30.0%');
    expect(part(container, 'peak')!.style.left).toContain('90');
  });

  it('exposes size, kind, zone and live as data attributes; frames itself unless told not to', () => {
    const { getByRole, rerender } = render(<VuMeter label="L" level={0.5} size="sm" kind="share" zone="error" live />);
    const meter = getByRole('meter');
    expect(meter.dataset.aiSize).toBe('sm');
    expect(meter.dataset.aiKind).toBe('share');
    expect(meter.dataset.aiZone).toBe('error');
    expect(meter.dataset.aiLive).toBe('true');
    expect(readStyle(meter).borderRadius).toBe('var(--ai-radius-md)');
    expect(meter.style.padding).not.toBe('0px');
    rerender(<VuMeter label="L" level={0.5} framed={false} fill dimmed />);
    expect(meter.style.padding).toBe('0px');
    expect(meter.style.display).toBe('flex');
    expect(meter.style.opacity).toBe('0.4');
    expect(meter.dataset.aiLive).toBeUndefined();
  });

  it('takes a per-instance thickness override', () => {
    const { getByRole } = render(<VuMeter label="L" level={0.5} overrides={{ thickness: setTo({ value: 3 }) }} />);
    expect(getByRole('meter').style.getPropertyValue('--ai-vumeter-thickness')).toBe('3');
  });
});

describe('VuMeter motion, font and slice plumbing', () => {
  it('animates with the kit transition tokens, not a hardcoded duration', () => {
    const { container } = render(<VuMeter label="L" level={0.5} live holdPeak pressure={0.3} />);
    for (const p of ['fill', 'peak', 'pressure']) {
      const t = part(container, p)!.style.transition;
      expect(t).toContain('--ai-duration-normal');
      expect(t).toContain('--ai-easing');
      expect(t).not.toContain('0.35s');
    }
  });

  it('reads the readout font from the Typography slice mono variable', () => {
    const { container } = render(<VuMeter label="L" level={0.5} value="1" />);
    expect(part(container, 'num')!.style.fontFamily).toBe(`var(--ai-font-mono, ${FONT_MONO_FALLBACK})`);
  });

  it('resolves its slice through useSliceOverrides, so a style domain does not break it', () => {
    const { getByRole } = render(
      <StyleDomainProvider subtheme="success">
        <VuMeter label="L" level={0.5} overrides={{ thickness: setTo({ value: 2 }) }} />
      </StyleDomainProvider>,
    );
    expect(getByRole('meter').style.getPropertyValue('--ai-vumeter-thickness')).toBe('2');
  });
});

describe('VuMeter theme slice', () => {
  it('clamps the thickness to its range and falls back to the default for a bad value', () => {
    expect(getVuMeterVariables()['--ai-vumeter-thickness']).toBe('1.75');
    // #1308 step 7 batch 6: the thickness is the `{ value }` of the numberGroup `thickness`
    const at = (value: number) => getVuMeterVariables({ thickness: { value } } as never)['--ai-vumeter-thickness'];
    expect(at(99)).toBe(String(VUMETER_THICKNESS_MAX));
    expect(at(0)).toBe(String(VUMETER_THICKNESS_MIN));
    expect(at(Number.NaN)).toBe('1.75');
  });
});
