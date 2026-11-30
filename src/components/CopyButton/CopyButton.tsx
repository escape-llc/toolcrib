'use client';

import React, { type CSSProperties, type ReactNode } from 'react';
import { Check, CircleAlert, Copy } from 'lucide-react';
import { aiBus } from '../../eventBus/eventBus';
import { Button, type ButtonProps } from '../Form/FormComponents';
import { useLocaleStrings } from '../Locale/LocaleContext';
import { useClipboard } from './useClipboard';

/**
 * Props for `<CopyButton>`, plus everything `<Button>` takes except its icon
 * slots, `onClick` and `type`. This is the loose shape the implementation
 * reads; the component's public type is `CopyButtonUnionProps`, which makes
 * `aria-label` required whenever `iconOnly` is set.
 */
export interface CopyButtonProps extends Omit<ButtonProps, 'children' | 'icon' | 'leadingIcon' | 'trailingIcon' | 'onClick' | 'type' | 'value'> {
  /** The text to copy, or a function returning it, called at click time (for a value that changes or is expensive to build). */
  value: string | (() => string);
  /**
   * Milliseconds the "Copied" (or failed) state shows before the button returns to idle. `0` keeps it until the next click.
   * @default 2000
   */
  timeout?: number;
  /**
   * Also raise a toast through `aiBus.showToast` (needs a mounted `<ToastContainer>`): a success toast after a copy, an error toast after a failure. The polite announcement happens either way.
   * @default false
   */
  toast?: boolean;
  /** Called after a successful copy. */
  onCopy?: () => void;
  /** Called after a failed copy, with the reason. */
  onCopyError?: (error: Error) => void;
  /**
   * Show only the icon. Then `aria-label` is required (there is no visible text to name the button) and `children` is not allowed.
   * @default false
   */
  iconOnly?: boolean;
  /** The idle label. Defaults to the locale string "Copy". Not allowed with `iconOnly`. */
  children?: ReactNode;
}

/** Text form: shows a label (the `children`, else the locale string "Copy") next to the icon. */
export interface CopyButtonLabelProps extends Omit<CopyButtonProps, 'iconOnly'> {
  iconOnly?: false;
}

/** Icon-only form: no visible text, so an accessible name is required. */
export interface CopyButtonIconOnlyProps extends Omit<CopyButtonProps, 'iconOnly' | 'aria-label' | 'children'> {
  iconOnly: true;
  /** The accessible name, e.g. "Copy API key". */
  'aria-label': string;
  children?: never;
}

/** `<CopyButton>`'s public props type: the icon-only form must carry an `aria-label`. */
export type CopyButtonUnionProps = CopyButtonLabelProps | CopyButtonIconOnlyProps;

// The standard screen-reader-only box, for the live region. One absolutely
// positioned element so it takes no part in the parent's flex/gap layout.
const SR_ONLY: CSSProperties = {
  position: 'absolute',
  border: 0,
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
};


/**
 * @manifest Button that copies a string to the clipboard, with a themed "Copied" state that resets, a polite announcement, an error state, and an optional toast
 * @manifestCategory Data Display
 * @manifestAntiPatternAvoid A hand-rolled copy button: `navigator.clipboard.writeText` in an onClick with no failure handling, no announcement, or an icon-only button with no label
 * @manifestAntiPatternInstead `<CopyButton value={apiKey} />`, or `<CopyButton iconOnly aria-label="Copy API key" value={apiKey} />`; `useClipboard()` for a custom trigger
 */
// forwardRef like Button, so a consumer can focus it. The colour of the
// copied/failed state comes from Button's `subtheme`, so Button's own colour
// transition (a theme duration token, 0s under reducedMotion) is the only
// motion; the label/icon swap is instantaneous.
// The cast gives the component its discriminated public type; the loose
// `CopyButtonProps` above is what the implementation (and the manifest) reads.
export const CopyButton = /* @__PURE__ */ Object.assign(/* @__PURE__ */ React.forwardRef<HTMLButtonElement, CopyButtonProps>((props, ref) => {
  const {
    value,
    timeout,
    toast = false,
    onCopy,
    onCopyError,
    iconOnly,
    children,
    variant = 'outline',
    subtheme,
    ...rest
  } = props;
  const strings = useLocaleStrings().copyButton;
  const { copy, copied, error } = useClipboard({
    timeout,
    id: rest.id,
    onError: (e) => {
      if (toast) aiBus.showToast(strings.failed, 'error');
      onCopyError?.(e);
    },
  });

  const handleClick = async () => {
    if (await copy(value)) {
      if (toast) aiBus.showToast(strings.copied, 'success');
      onCopy?.();
    }
  };

  // The success/error colour is only applied to the filled variant: Button
  // paints an outline or ghost button's text with the subtheme's `main`, which
  // is not guaranteed readable on a neutral surface (axe measured 2.74:1 for
  // success). There, the icon and the label carry the state instead.
  const filled = variant === 'primary';
  const label = children ?? strings.copy;
  const Icon = error ? CircleAlert : copied ? Check : Copy;
  const icon = <Icon size="1em" aria-hidden="true" focusable="false" />;
  const announcement = error ? strings.failed : copied ? strings.copied : '';
  const text = error ? strings.failed : copied ? strings.copied : label;

  return (
    <>
      <Button
        {...rest}
        ref={ref}
        type="button"
        variant={variant}
        subtheme={filled ? (error ? 'error' : copied ? 'success' : subtheme) : subtheme}
        icon={icon}
        onClick={handleClick}
      >
        {iconOnly ? null : text}
      </Button>
      <span role="status" aria-live="polite" aria-atomic="true" style={SR_ONLY}>{announcement}</span>
    </>
  );
}) as React.ForwardRefExoticComponent<CopyButtonUnionProps & React.RefAttributes<HTMLButtonElement>>, { displayName: 'CopyButton' });
