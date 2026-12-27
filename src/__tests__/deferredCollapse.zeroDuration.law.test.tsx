/**
 * LAWS.md T112 (a deferred collapse clears when the duration is 0).
 * Step 2 of #1308, contract A7: `useDeferredCollapseContent` waits for `transitionend`, which never fires when the
 * transition duration is 0 (reduced motion zeroes `--ai-duration-*`). Fix: when the collapsing element's computed
 * transition duration is zero, or cannot be parsed (jsdom does not resolve `var()`), the held content clears at once.
 *
 * Tested through the public `FormField` (its error region is the hook's only wrapper), so no hook signature is
 * chosen here. The computed duration is the seam: `getComputedStyle` is stubbed to report `transitionDuration`.
 * Oracle: CSS Transitions 1 (a transition with a 0s duration "does not start": no transitionrun, no transitionend).
 *
 * Controls: a non-zero duration (a number, a list with one non-zero entry) still waits for `transitionend`, so the
 * fix cannot be "always complete at once".
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { z } from 'zod';
import { Form } from '../components/Form/FormContext';
import { FormField, Input } from '../components/Form/FormComponents';

const MSG = 'Username must be at least 3 chars';
const schema = z.object({ username: z.string().min(3, MSG) });

function stubDuration(value: string) {
  const real = window.getComputedStyle.bind(window);
  return vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element, pseudo?: string | null) => {
    const cs = real(el, pseudo);
    return new Proxy(cs, {
      get(target, prop) {
        if (prop === 'transitionDuration') return value;
        if (prop === 'getPropertyValue') return (name: string) => (name === 'transition-duration' ? value : target.getPropertyValue(name));
        const v = Reflect.get(target, prop);
        return typeof v === 'function' ? v.bind(target) : v;
      },
    });
  });
}

/** Shows the error, then fixes the field; returns the collapsing wrapper. */
async function showThenClear(id: string) {
  const { container } = render(
    <Form id={id} schema={schema}>
      <FormField name="username">
        <Input placeholder="Username" />
      </FormField>
    </Form>,
  );
  const input = screen.getByPlaceholderText('Username');
  fireEvent.change(input, { target: { value: 'ab' } });
  fireEvent.blur(input);
  await waitFor(() => expect(screen.getByText(MSG)).toBeInTheDocument());
  const wrapper = container.querySelector<HTMLElement>('[style*="grid-template-rows"]');
  if (!wrapper) throw new Error('no collapsing wrapper found');
  fireEvent.change(input, { target: { value: 'abc' } });
  await waitFor(() => expect(wrapper.style.gridTemplateRows).toBe('0fr'));
  return wrapper;
}

afterEach(() => vi.restoreAllMocks());

describe('A7: the held error clears with no transitionend when nothing can transition', () => {
  it.each(['0s', '0ms', '0s, 0s, 0s', '0.0s'])('computed transition-duration %j completes at once', async (duration) => {
    stubDuration(duration);
    await showThenClear(`a7-zero-${duration}`);
    await waitFor(() => expect(screen.queryByText(MSG)).not.toBeInTheDocument());
  });

  it.each(['', 'var(--ai-duration-normal)', 'garbage', 'auto'])('an unparseable computed duration (%j) completes at once', async (duration) => {
    stubDuration(duration);
    await showThenClear(`a7-unparseable-${duration}`);
    await waitFor(() => expect(screen.queryByText(MSG)).not.toBeInTheDocument());
  });

  it('with jsdom\'s own computed style (var() is not resolved) it completes at once too', async () => {
    await showThenClear('a7-jsdom');
    await waitFor(() => expect(screen.queryByText(MSG)).not.toBeInTheDocument());
  });
});

describe('A7 controls: a real duration still waits for the real completion signal', () => {
  it.each(['0.22s', '220ms', '0s, 0.2s, 0s'])('computed transition-duration %j holds the text until transitionend', async (duration) => {
    stubDuration(duration);
    const wrapper = await showThenClear(`a7-held-${duration}`);
    await act(async () => {});
    expect(screen.getByText(MSG), 'still held: the collapse has not finished').toBeInTheDocument();
    fireEvent.transitionEnd(wrapper, { propertyName: 'grid-template-rows' });
    expect(screen.queryByText(MSG)).not.toBeInTheDocument();
  });
});
