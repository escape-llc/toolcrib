import { vi } from 'vitest';

/**
 * Run a command capturing everything it says (console, stdout, stderr) and
 * whether it signalled failure (rejection or non-zero exitCode). Resets
 * process.exitCode afterwards so one test's failure cannot leak into the next.
 */
export async function runCapturing(fn) {
  const chunks = [];
  const push = (...a) => chunks.push(a.map(String).join(' '));
  const spies = [
    vi.spyOn(console, 'log').mockImplementation(push),
    vi.spyOn(console, 'error').mockImplementation(push),
    vi.spyOn(console, 'warn').mockImplementation(push),
    vi.spyOn(process.stdout, 'write').mockImplementation((c) => (chunks.push(String(c)), true)),
    vi.spyOn(process.stderr, 'write').mockImplementation((c) => (chunks.push(String(c)), true)),
  ];
  const priorExit = process.exitCode;
  process.exitCode = 0;
  let thrown;
  try {
    await fn();
  } catch (err) {
    thrown = err;
    chunks.push(String(err && err.message));
  } finally {
    for (const s of spies) s.mockRestore();
  }
  const exitCode = process.exitCode;
  process.exitCode = priorExit;
  return { output: chunks.join('\n'), thrown, exitCode, failed: Boolean(thrown) || (exitCode ?? 0) !== 0 };
}
