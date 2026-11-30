import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, renderHook } from '@testing-library/react';
import { CopyButton } from '../components/CopyButton/CopyButton';
import { useClipboard } from '../components/CopyButton/useClipboard';
import { LocaleProvider } from '../components/Locale/LocaleContext';
import { aiBus } from '../eventBus/eventBus';

const writeText = vi.fn<(text: string) => Promise<void>>();

function setClipboard(value: unknown) {
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
}

// Awaits the copy promise chain, inside act, with fake timers still installed.
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  vi.useFakeTimers();
  writeText.mockReset();
  writeText.mockResolvedValue(undefined);
  setClipboard({ writeText });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('useClipboard', () => {
  it('copies a string, sets copied, and resets after the timeout', async () => {
    const { result } = renderHook(() => useClipboard({ timeout: 1000 }));
    let ok = false;
    await act(async () => { ok = await result.current.copy('hello'); });
    expect(ok).toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello');
    expect(result.current.copied).toBe(true);
    act(() => { vi.advanceTimersByTime(999); });
    expect(result.current.copied).toBe(true);
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current.copied).toBe(false);
  });

  it('reads a function value at copy time', async () => {
    const { result } = renderHook(() => useClipboard());
    const fn = vi.fn(() => 'late');
    await act(async () => { await result.current.copy(fn); });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith('late');
  });

  it('a repeat copy restarts the timer instead of letting the first one reset early', async () => {
    const { result } = renderHook(() => useClipboard({ timeout: 1000 }));
    await act(async () => { await result.current.copy('a'); });
    act(() => { vi.advanceTimersByTime(800); });
    await act(async () => { await result.current.copy('b'); });
    act(() => { vi.advanceTimersByTime(800); });
    expect(result.current.copied).toBe(true);
    act(() => { vi.advanceTimersByTime(200); });
    expect(result.current.copied).toBe(false);
  });

  it('timeout 0 keeps copied until the next copy or reset()', async () => {
    const { result } = renderHook(() => useClipboard({ timeout: 0 }));
    await act(async () => { await result.current.copy('a'); });
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(result.current.copied).toBe(true);
    act(() => { result.current.reset(); });
    expect(result.current.copied).toBe(false);
  });

  it('clears its timer on unmount', async () => {
    const { result, unmount } = renderHook(() => useClipboard({ timeout: 1000 }));
    await act(async () => { await result.current.copy('a'); });
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not set state when the write resolves after unmount', async () => {
    let resolve!: () => void;
    writeText.mockReturnValue(new Promise<void>(r => { resolve = r; }));
    const { result, unmount } = renderHook(() => useClipboard({ timeout: 1000 }));
    let pending!: Promise<boolean>;
    act(() => { pending = result.current.copy('a'); });
    unmount();
    resolve();
    await expect(pending).resolves.toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reports a rejected write as error, not an unhandled rejection', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    const onError = vi.fn();
    const { result } = renderHook(() => useClipboard({ timeout: 1000, onError }));
    let ok = true;
    await act(async () => { ok = await result.current.copy('a'); });
    expect(ok).toBe(false);
    expect(result.current.copied).toBe(false);
    expect(result.current.error?.message).toBe('denied');
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: 'denied' }));
    act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current.error).toBeNull();
  });

  it('reports a missing Clipboard API as error', async () => {
    setClipboard(undefined);
    const { result } = renderHook(() => useClipboard());
    await act(async () => { await result.current.copy('a'); });
    expect(result.current.error?.message).toMatch(/not available/);
  });

  it('reports a throwing value function as error', async () => {
    const { result } = renderHook(() => useClipboard());
    await act(async () => { await result.current.copy(() => { throw new Error('boom'); }); });
    expect(result.current.error?.message).toBe('boom');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('a throwing onError callback does not become a rejection', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    const { result } = renderHook(() => useClipboard({ onError: () => { throw new Error('consumer bug'); } }));
    await act(async () => { await expect(result.current.copy('a')).resolves.toBe(false); });
  });

  it('emits clipboard:copied with the length and id, never the text', async () => {
    const seen: unknown[] = [];
    const off = aiBus.on('clipboard:copied', p => seen.push(p));
    const { result } = renderHook(() => useClipboard({ id: 'k1' }));
    await act(async () => { await result.current.copy('secret-token'); });
    off();
    expect(seen).toEqual([{ id: 'k1', length: 12 }]);
    expect(JSON.stringify(seen)).not.toContain('secret-token');
  });

  it('emits clipboard:failed with the reason', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    const seen: unknown[] = [];
    const off = aiBus.on('clipboard:failed', p => seen.push(p));
    const { result } = renderHook(() => useClipboard());
    await act(async () => { await result.current.copy('a'); });
    off();
    expect(seen).toEqual([{ reason: 'denied' }]);
  });
});

describe('<CopyButton>', () => {
  const status = () => screen.getByRole('status');

  it('shows the idle label, copies on click, shows and announces "Copied", then resets', async () => {
    render(<CopyButton value="abc" />);
    const button = screen.getByRole('button', { name: 'Copy' });
    expect(button).toHaveAttribute('type', 'button');
    expect(status()).toHaveTextContent('');
    fireEvent.click(button);
    await flush();
    expect(writeText).toHaveBeenCalledWith('abc');
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
    expect(status()).toHaveTextContent('Copied');
    expect(status()).toHaveAttribute('aria-live', 'polite');
    act(() => { vi.advanceTimersByTime(2000); });
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
    expect(status()).toHaveTextContent('');
  });

  it.each(['outline', 'ghost'] as const)('colours the copied and failed %s states with the success/error subtheme text role (#1057)', async (variant) => {
    render(<CopyButton value="abc" variant={variant} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await flush();
    expect(screen.getByRole('button', { name: 'Copied' }).style.color).toBe('var(--ai-subtheme-success-text)');
    act(() => { vi.advanceTimersByTime(2000); });
    writeText.mockRejectedValue(new Error('denied'));
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await flush();
    expect(screen.getByRole('button', { name: 'Copy failed' }).style.color).toBe('var(--ai-subtheme-error-text)');
  });

  it('honours the timeout prop, onCopy, and custom children', async () => {
    const onCopy = vi.fn();
    render(<CopyButton value="abc" timeout={500} onCopy={onCopy}>Copy key</CopyButton>);
    fireEvent.click(screen.getByRole('button', { name: 'Copy key' }));
    await flush();
    expect(onCopy).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(499); });
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.getByRole('button', { name: 'Copy key' })).toBeInTheDocument();
  });

  it('shows and announces a failure, calls onCopyError, and never rejects', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    const onCopy = vi.fn();
    const onCopyError = vi.fn();
    render(<CopyButton value="abc" onCopy={onCopy} onCopyError={onCopyError} />);
    fireEvent.click(screen.getByRole('button'));
    await flush();
    expect(screen.getByRole('button', { name: 'Copy failed' })).toBeInTheDocument();
    expect(status()).toHaveTextContent('Copy failed');
    expect(onCopy).not.toHaveBeenCalled();
    expect(onCopyError).toHaveBeenCalledWith(expect.objectContaining({ message: 'denied' }));
  });

  it('fails cleanly when the Clipboard API is missing (insecure context)', async () => {
    setClipboard(undefined);
    render(<CopyButton value="abc" />);
    fireEvent.click(screen.getByRole('button'));
    await flush();
    expect(status()).toHaveTextContent('Copy failed');
  });

  it('icon-only keeps its aria-label as the name and still announces', async () => {
    render(<CopyButton iconOnly aria-label="Copy API key" value="abc" />);
    const button = screen.getByRole('button', { name: 'Copy API key' });
    expect(button).toHaveTextContent('');
    fireEvent.click(button);
    await flush();
    expect(screen.getByRole('button', { name: 'Copy API key' })).toBeInTheDocument();
    expect(status()).toHaveTextContent('Copied');
  });

  it('takes its strings from the locale', async () => {
    render(
      <LocaleProvider strings={{ copyButton: { copy: 'Kopieren', copied: 'Kopiert' } }}>
        <CopyButton value="abc" />
      </LocaleProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Kopieren' }));
    await flush();
    expect(status()).toHaveTextContent('Kopiert');
  });

  it('shows a toast only when opted in', async () => {
    const toasts: unknown[] = [];
    const off = aiBus.on('toast:shown', p => toasts.push(p));
    const { unmount } = render(<CopyButton value="abc" />);
    fireEvent.click(screen.getByRole('button'));
    await flush();
    expect(toasts).toHaveLength(0);
    unmount();

    render(<CopyButton value="abc" toast />);
    fireEvent.click(screen.getByRole('button'));
    await flush();
    expect(toasts).toEqual([expect.objectContaining({ message: 'Copied', type: 'success' })]);

    writeText.mockRejectedValue(new Error('denied'));
    fireEvent.click(screen.getByRole('button'));
    await flush();
    off();
    expect(toasts[1]).toEqual(expect.objectContaining({ message: 'Copy failed', type: 'error' }));
  });

  it('emits clipboard:copied with the button id', async () => {
    const seen: unknown[] = [];
    const off = aiBus.on('clipboard:copied', p => seen.push(p));
    render(<CopyButton id="share" value="abc" />);
    fireEvent.click(screen.getByRole('button'));
    await flush();
    off();
    expect(seen).toEqual([{ id: 'share', length: 3 }]);
  });

  it('clears its timer on unmount', async () => {
    const { unmount } = render(<CopyButton value="abc" />);
    fireEvent.click(screen.getByRole('button'));
    await flush();
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a consumer type or onClick cannot override the computed ones at runtime', async () => {
    // Both are removed from the props type; forcing them past the compiler must not win.
    const forced = { type: 'submit', onClick: vi.fn() } as unknown as object;
    render(<CopyButton value="abc" {...forced} />);
    const button = screen.getByRole('button');
    expect(button).toHaveAttribute('type', 'button');
    fireEvent.click(button);
    await flush();
    expect(writeText).toHaveBeenCalledWith('abc');
  });
});

// Type-level contract, checked by `tsc` (never executed): the icon-only form
// needs an accessible name, and the text form needs none.
describe('CopyButton types', () => {
  it('requires an aria-label in the icon-only form', () => {
    const typeChecks = () => (
      <>
        <CopyButton value="x" />
        <CopyButton value="x">Copy key</CopyButton>
        <CopyButton value={() => 'x'} iconOnly aria-label="Copy key" />
        {/* @ts-expect-error icon-only without an aria-label */}
        <CopyButton value="x" iconOnly />
        {/* @ts-expect-error icon-only cannot take visible children */}
        <CopyButton value="x" iconOnly aria-label="Copy key">text</CopyButton>
        {/* @ts-expect-error style is never accepted */}
        <CopyButton value="x" style={{ color: 'red' }} />
        {/* @ts-expect-error className is never accepted */}
        <CopyButton value="x" className="c" />
      </>
    );
    expect(typeof typeChecks).toBe('function');
  });
});
