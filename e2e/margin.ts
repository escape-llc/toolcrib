import { type Page } from '@playwright/test';

/** `--ai-margin-md` at the md step (the identity step of src/theme/margin.ts), in rem. */
export const MD_MARGIN_REM = 0.875;
/** The sm step is 0.75 of md: `STEP_KITS.default.sm` in src/theme/stepKits.ts. */
export const SM_MARGIN_REM = 0.75 * MD_MARGIN_REM;

/**
 * Reads `--ai-margin-md` on `:root` as a length (it is a calc() over the scale
 * variables, so a probe element resolves it), after waiting until it is set:
 * ThemeProvider applies its variables from a plain useEffect after the first
 * paint (scheduled through React's Scheduler), a race `goto` alone does not
 * cover: Chromium's load timing usually leaves a gap, WebKit's does not, found
 * the first time this suite ran on a second engine.
 * `inline` is the variable on `<html>`'s style attribute, `root` the text of the
 * provider's root sheet (`''` if absent) and `otherSheets` the ids of any other
 * toolkit style element that also declares the variable.
 */
export async function readMarginMd(page: Page) {
  await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--ai-margin-md').trim() !== '');
  return page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.marginLeft = 'var(--ai-margin-md)';
    document.body.appendChild(probe);
    const px = parseFloat(getComputedStyle(probe).marginLeft);
    probe.remove();
    return {
      rem: px / parseFloat(getComputedStyle(document.documentElement).fontSize),
      inline: document.documentElement.style.getPropertyValue('--ai-margin-md').trim(),
      root: document.getElementById('toolcrib-root-variables')?.textContent ?? '',
      otherSheets: Array.from(document.querySelectorAll('style[id^="toolcrib-"]'))
        .filter(el => el.id !== 'toolcrib-root-variables' && el.textContent!.includes('--ai-margin-md:'))
        .map(el => el.id),
    };
  });
}
