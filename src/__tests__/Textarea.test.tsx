import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { z } from 'zod';
import { Form, useFormContext } from '../components/Form/FormContext';
import { FormField, Textarea } from '../components/Form/FormComponents';

// jsdom has no layout, so the measured fallback is driven by a stubbed
// scrollHeight and a stubbed computed style: 20px lines, 4px vertical
// padding and a 1px border on each side (10px of chrome in total).
const ROW = 20;
const CHROME = 10;
const proto = HTMLTextAreaElement.prototype;
const original = Object.getOwnPropertyDescriptor(proto, 'scrollHeight');
const spies: Array<{ mockRestore: () => void }> = [];

// jsdom's CSS.supports answers true for everything, so pick the branch explicitly.
function stubFieldSizing(supported: boolean) {
  spies.push(vi.spyOn(CSS, 'supports').mockImplementation(() => supported));
}

function stubLayout() {
  stubFieldSizing(false);
  Object.defineProperty(proto, 'scrollHeight', {
    configurable: true,
    // Content plus padding, like a real scrollHeight (the border is not included).
    get(this: HTMLTextAreaElement) {
      return Math.max(1, this.value.split('\n').length) * ROW + 8;
    },
  });
  spies.push(vi.spyOn(window, 'getComputedStyle').mockReturnValue({
    fontSize: '16px', lineHeight: `${ROW}px`, paddingTop: '4px', paddingBottom: '4px',
    borderTopWidth: '1px', borderBottomWidth: '1px',
  } as unknown as CSSStyleDeclaration));
}
const rows = (n: number) => n * ROW + CHROME;

afterEach(() => {
  while (spies.length) spies.pop()!.mockRestore();
  if (original) Object.defineProperty(proto, 'scrollHeight', original);
  else delete (proto as unknown as Record<string, unknown>).scrollHeight;
});

const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const height = (el: HTMLElement) => parseFloat(el.style.height);

describe('Textarea autosize (measured fallback)', () => {
  it('grows with the content, then caps at maxRows and scrolls', () => {
    stubLayout();
    render(<Textarea autosize minRows={2} maxRows={4} aria-label="n" />);
    const ta = screen.getByRole('textbox');
    expect(height(ta)).toBeCloseTo(rows(2));
    type(ta, 'a\nb\nc');
    expect(height(ta)).toBeCloseTo(rows(3));
    expect(ta.style.overflowY).toBe('hidden');
    type(ta, 'a\nb\nc\nd\ne\nf');
    expect(height(ta)).toBeCloseTo(rows(4));
    expect(ta.style.overflowY).toBe('auto');
  });

  it('sizes to the initial value on first render', () => {
    stubLayout();
    render(<Textarea autosize defaultValue={'1\n2\n3\n4\n5'} aria-label="n" />);
    expect(height(screen.getByRole('textbox'))).toBeCloseTo(rows(5));
  });

  it('does nothing without autosize', () => {
    stubLayout();
    render(<Textarea defaultValue={'1\n2\n3\n4\n5'} aria-label="n" />);
    expect(screen.getByRole('textbox').style.height).toBe('');
  });

  it('shrinks back when the Form is reset to empty', () => {
    stubLayout();
    const schema = z.object({ bio: z.string() });
    const Reset = () => { const { resetForm } = useFormContext(); return <button type="button" onClick={() => resetForm()}>reset</button>; };
    render(
      <Form schema={schema} onSubmit={() => {}}>
        <FormField name="bio"><Textarea autosize minRows={2} aria-label="bio" /></FormField>
        <Reset />
      </Form>,
    );
    const ta = screen.getByRole('textbox');
    type(ta, '1\n2\n3\n4');
    expect(height(ta)).toBeCloseTo(rows(4));
    fireEvent.click(screen.getByText('reset'));
    expect(ta).toHaveValue('');
    expect(height(ta)).toBeCloseTo(rows(2));
  });

  it('uses field-sizing: content, with bounds only, when the browser supports it', () => {
    stubLayout();
    stubFieldSizing(true);
    render(<Textarea autosize minRows={2} maxRows={5} aria-label="n" />);
    const ta = screen.getByRole('textbox');
    expect(ta.style.getPropertyValue('field-sizing')).toBe('content');
    expect(ta.style.height).toBe('');
    expect(parseFloat(ta.style.minHeight)).toBeCloseTo(rows(2));
    expect(parseFloat(ta.style.maxHeight)).toBeCloseTo(rows(5));
  });
});

describe('Textarea character count', () => {
  it('renders "n / max" and links it through aria-describedby', () => {
    render(<Textarea showCount maxLength={280} defaultValue="hello" aria-label="n" />);
    const ta = screen.getByRole('textbox');
    const count = screen.getByText('5 / 280');
    expect(ta.getAttribute('aria-describedby')).toContain(count.id);
    type(ta, 'hello world');
    expect(screen.getByText('11 / 280')).toBe(count);
  });

  it('keeps the FormField helper text in the description alongside the count', () => {
    render(
      <FormField name="bio" helperText="Tell us more"><Textarea showCount maxLength={50} /></FormField>,
    );
    const ids = screen.getByRole('textbox').getAttribute('aria-describedby')!.split(' ');
    expect(ids).toContain('bio-helper');
    expect(ids).toContain('bio-count');
  });

  it('renders no count without maxLength or without showCount', () => {
    const { rerender } = render(<Textarea showCount aria-label="n" />);
    expect(screen.queryByRole('status')).toBeNull();
    rerender(<Textarea maxLength={10} aria-label="n" />);
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByText(/\/ 10/)).toBeNull();
  });

  it('announces only at the warning threshold and at the limit, not per keystroke', () => {
    render(<Textarea showCount maxLength={10} aria-label="n" />);
    const ta = screen.getByRole('textbox');
    const live = screen.getByRole('status');
    expect(live).toHaveTextContent('');
    // The live region's text is the only thing that gets announced, so
    // record it after every keystroke: it must change exactly twice.
    const seen: string[] = [];
    for (const v of ['a', 'ab', 'abc', 'abcd', 'abcde', 'abcdef', 'abcdefg', 'abcdefgh', 'abcdefghi', 'abcdefghij']) {
      type(ta, v);
      const text = live.textContent ?? '';
      if (seen[seen.length - 1] !== text) seen.push(text);
    }
    expect(seen).toEqual(['', 'Approaching the character limit', 'Character limit reached']);
  });

  it('honours countWarningAt', () => {
    render(<Textarea showCount maxLength={10} countWarningAt={0.5} aria-label="n" />);
    const ta = screen.getByRole('textbox');
    type(ta, 'abcd');
    expect(screen.getByRole('status')).toHaveTextContent('');
    type(ta, 'abcde');
    expect(screen.getByRole('status')).toHaveTextContent('Approaching the character limit');
  });

  it('paints the count in the error color at the limit only', () => {
    render(<Textarea showCount maxLength={4} aria-label="n" />);
    const ta = screen.getByRole('textbox');
    type(ta, 'abc');
    expect(screen.getByText('3 / 4').style.color).not.toContain('--ai-subtheme-error');
    type(ta, 'abcd');
    expect(screen.getByText('4 / 4').style.color).toContain('--ai-subtheme-error');
  });

  it('counts the initial value, and reset restores the count', () => {
    const schema = z.object({ bio: z.string() });
    const Reset = () => { const { resetForm } = useFormContext(); return <button type="button" onClick={() => resetForm()}>reset</button>; };
    render(
      <Form schema={schema} onSubmit={() => {}}>
        <FormField name="bio"><Textarea showCount maxLength={20} defaultValue="seed" aria-label="bio" /></FormField>
        <Reset />
      </Form>,
    );
    expect(screen.getByText('4 / 20')).toBeInTheDocument();
    type(screen.getByRole('textbox'), 'seed plus more');
    expect(screen.getByText('14 / 20')).toBeInTheDocument();
    act(() => { fireEvent.click(screen.getByText('reset')); });
    expect(screen.getByText('4 / 20')).toBeInTheDocument();
  });
});
