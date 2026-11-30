'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { aiBus } from '../../eventBus/eventBus';

/** @barrelExport */
export interface UseClipboardOptions {
  /**
   * Milliseconds the `copied` state stays true after a successful copy. `0`
   * (or a non-finite value) keeps it until the next copy or `reset()`.
   * @default 2000
   */
  timeout?: number;
  /** Included in the `clipboard:copied` / `clipboard:failed` events, so a listener can tell triggers apart. */
  id?: string;
  /** Called with the failure whenever a copy fails (the same error `copy` reports through `error`). */
  onError?: (error: Error) => void;
}

/** @barrelExport */
export interface UseClipboardResult {
  /**
   * Writes the text (or the result of the function, read at click time) to the
   * clipboard. Never rejects: resolves `true` on success and `false` on
   * failure, which is also reported through `error`.
   */
  copy: (value: string | (() => string)) => Promise<boolean>;
  /** True from a successful copy until `timeout` elapses. */
  copied: boolean;
  /** The last copy's failure (no Clipboard API, insecure context, permission denied), cleared when `timeout` elapses, by the next copy, or by `reset()`. */
  error: Error | null;
  /** Clears `copied` and `error` and cancels the pending timeout. */
  reset: () => void;
}

function toError(e: unknown): Error {
  return e instanceof Error ? e : new Error(typeof e === 'string' ? e : 'Clipboard write failed');
}

/**
 * Copy-to-clipboard state for a custom trigger. Emits `clipboard:copied` /
 * `clipboard:failed` on the event bus (the text itself is never sent), and
 * clears its reset timer on unmount and on a repeat copy. It does not announce
 * anything: pair a custom trigger with a polite live region, or use
 * `<CopyButton>`, which does.
 * @barrelExport
 */
export function useClipboard(options: UseClipboardOptions = {}): UseClipboardResult {
  const { timeout = 2000, id, onError } = options;
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mounted = useRef(false);
  // Each copy takes a ticket; a slower, superseded write must not overwrite a newer one's state.
  const ticket = useRef(0);
  // Latest options, read inside `copy` so its identity stays stable.
  const latest = useRef({ timeout, id, onError });
  useEffect(() => {
    latest.current = { timeout, id, onError };
  });

  const clearTimer = useCallback(() => {
    if (timer.current !== undefined) {
      clearTimeout(timer.current);
      timer.current = undefined;
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimer();
    };
  }, [clearTimer]);

  const reset = useCallback(() => {
    ticket.current++;
    clearTimer();
    setCopied(false);
    setError(null);
  }, [clearTimer]);

  // Both outcomes fall back to idle after `timeout`, so a failed button doesn't stay red forever.
  const scheduleReset = useCallback(() => {
    const ms = latest.current.timeout;
    if (!Number.isFinite(ms) || ms <= 0) return;
    timer.current = setTimeout(() => {
      timer.current = undefined;
      setCopied(false);
      setError(null);
    }, ms);
  }, []);

  const copy = useCallback(async (value: string | (() => string)): Promise<boolean> => {
    clearTimer();
    const mine = ++ticket.current;
    const eventId = latest.current.id;
    try {
      const text = typeof value === 'function' ? value() : value;
      const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
      if (!clipboard || typeof clipboard.writeText !== 'function') {
        throw new Error('The Clipboard API is not available (it needs a secure context).');
      }
      await clipboard.writeText(text);
      aiBus.emit('clipboard:copied', { ...(eventId !== undefined && { id: eventId }), length: text.length });
      if (mounted.current && mine === ticket.current) {
        setError(null);
        setCopied(true);
        scheduleReset();
      }
      return true;
    } catch (e) {
      const err = toError(e);
      aiBus.emit('clipboard:failed', { ...(eventId !== undefined && { id: eventId }), reason: err.message });
      try {
        latest.current.onError?.(err);
      } catch {
        // A throwing consumer callback must not turn a handled failure into a rejection.
      }
      if (mounted.current && mine === ticket.current) {
        setCopied(false);
        setError(err);
        scheduleReset();
      }
      return false;
    }
  }, [clearTimer, scheduleReset]);

  return { copy, copied, error, reset };
}
