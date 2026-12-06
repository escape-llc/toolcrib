'use client';

import React, { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { aiBus } from '../../eventBus/eventBus';

/**
 * Every overridable UI chrome string across toolcrib, keyed by component.
 * A closed, fully-enumerated set — not a `ThemeSlice`-style registry —
 * since there's no runtime registration step (like a slice's
 * `getCSSVariables`) to piggyback the extensibility on; adding a field
 * here is already the cheap version of "touch one place."
 *
 * Distinct from `<Calendar>`'s own `locale` prop (a BCP-47 tag driving
 * real month/day-name localization via `react-aria-components`'
 * `<I18nProvider>`) — this interface only covers hardcoded chrome text
 * (button labels, aria-labels) that mechanism doesn't touch at all.
 * @barrelExport
 */
export interface ToolcribLocaleStrings {
  sidebar: {
    /** Accessible name of the collapse toggle while the sidebar is collapsed. */
    expand: string;
    /** Accessible name of the collapse toggle while the sidebar is expanded. */
    collapse: string;
  };
  stepper: {
    /** Text of the button that goes to the previous step. */
    back: string;
    /** Text of the button that goes to the next step. */
    next: string;
  };
  pagination: {
    navLabel: string;
    previousPage: string;
    nextPage: string;
    page: (pageNumber: number) => string;
  };
  dataTable: {
    showingEntries: (from: number, to: number, total: number) => string;
    /** Tooltip on a sortable column header's button. */
    sortHint: string;
    /** Live announcement after a sort changes: the primary sort column and its direction. */
    sortedBy: (columnTitle: string, direction: 'asc' | 'desc') => string;
    /** Accessible name of the header checkbox that selects every row on the current page. */
    selectAllRows: string;
    /** Accessible name of the header checkbox when its data source can list every matching row's key, so it selects all of them rather than just the current page (issue #905). */
    selectAllMatchingRows: string;
    /** Footer status text while a `<DataTable>` data source's first request is still loading, before any total is known (issue #905). */
    loadingRows: string;
    /** Message in the error banner shown when a `<DataTable>` data source's request fails (issue #905). */
    loadError: string;
    /** Label of the error banner's button that re-requests the rows (issue #905). */
    retryLoad: string;
    /** Accessible name of one row's selection control; `rowNumber` is 1-based. */
    selectRow: (rowNumber: number) => string;
    rowsPerPage: string;
    perPageOption: (size: number) => string;
    /** Label for the page-size dropdown's live-computed-page-size option (issue #419). */
    perPageAutoOption: string;
    firstPage: string;
    previousPage: string;
    nextPage: string;
    lastPage: string;
    /** Placeholder and accessible name for `<DataTable quickFilter>`'s search input. */
    quickFilterPlaceholder: string;
    /** Accessible group label for `<DataTable densitySelector>`'s compact/normal/spacious toggle-button-group. */
    densityLabel: string;
    /** Accessible name (`aria-label`-equivalent, via a `<VisuallyHidden>` label) for one density option button -- the toggle itself is icon-only (issue #591), so this is never rendered as visible text. */
    densityOptionLabel: (density: 'compact' | 'normal' | 'spacious') => string;
    /** Accessible name (`aria-label`) for `<DataTable csvExport>`'s built-in export button -- icon-only (issue #591), never rendered as visible text. */
    exportCsvLabel: string;
    /** Accessible name (`aria-label`) for `<DataTable columnVisibility>`'s built-in "Columns" trigger button -- icon-only (issue #591), never rendered as visible text. */
    columnsButtonLabel: string;
    /** Label for the `columnVisibility` menu's own checkbox item toggling `rowCommands`' trailing actions column -- that column isn't a real `Column<T>` with its own `title`, so it needs a label of its own. */
    actionsColumnLabel: string;
    /** Accessible name (`aria-label`) for `<DataTable editable>`'s co-grid collapse toggle while the co-grid is expanded (issue #545) -- the toggle itself is icon-only (issue #584), so this is never rendered as visible text. */
    hideEditingLabel: string;
    /** Accessible name for the same toggle while collapsed -- the visible content is a chevron icon plus a count badge of rows currently being edited. */
    showEditingLabel: string;
  };
  carousel: {
    previousSlide: string;
    nextSlide: string;
    slidesTablist: string;
    /** `slideNumber` is 1-based. */
    goToSlide: (slideNumber: number) => string;
    /** Announced via a visually-hidden `aria-live` region on every slide change (drag, arrow, dot click, or autoplay) — `slideNumber` is 1-based. */
    currentSlide: (slideNumber: number, total: number) => string;
    /** Label of the rotation control while slides are rotating (activating it stops rotation). */
    stopRotation: string;
    /** Label of the rotation control while rotation is stopped (activating it starts rotation). */
    startRotation: string;
  };
  viewer: {
    closeViewer: string;
    /** Accessible name of the `<Viewer>` dialog. */
    mediaViewer: string;
    previousItem: string;
    nextItem: string;
    zoomIn: string;
    zoomOut: string;
    /** Announced via a visually-hidden polite `aria-live` region whenever the active item changes -- `itemNumber` is 1-based, `label` is the item's alt text when it has one. */
    itemPosition: (itemNumber: number, total: number, label?: string) => string;
  };
  filmstrip: {
    /** Accessible name of the thumbnail listbox when no `aria-label`/`aria-labelledby` is given. */
    label: string;
    scrollLeft: string;
    scrollRight: string;
  };
  gallery: {
    /** Accessible name of a thumbnail button whose item has no `alt`; `itemNumber` is 1-based. */
    openItem: (itemNumber: number) => string;
  };
  breadcrumb: {
    /** Accessible name of the button that opens the collapsed middle crumbs. */
    showHiddenItems: string;
  };
  calendar: {
    previousMonth: string;
    nextMonth: string;
  };
  spinner: {
    loading: string;
  };
  splitter: {
    /** Accessible name of the divider between top/bottom panels. */
    resizeVertically: string;
    /** Accessible name of the divider between left/right panels. */
    resizeHorizontally: string;
  };
  tree: {
    treeLabel: string;
  };
  toast: {
    dismissToast: string;
  };
  rating: {
    /** Accessible name of the radio group when no `aria-label` is given. */
    label: string;
    /** Accessible name of one star's radio. */
    starCount: (position: number) => string;
    /** Accessible name of the read-only display: "3.5 out of 5 stars". */
    outOf: (value: number, max: number) => string;
  };
  drawer: {
    /** Header title when the `title` prop is omitted. */
    defaultTitle: string;
    closeDrawer: string;
  };
  commandPalette: {
    /** Accessible name of the dialog and of its search field. */
    label: string;
    /** Accessible name of the scrollable results region. */
    results: string;
    /** Accessible name of the command list. */
    commands: string;
    /** Search field placeholder when the `placeholder` prop is omitted. */
    placeholder: string;
    /** Empty-state text when the `emptyMessage` prop is omitted. */
    noResults: string;
  };
  combobox: {
    clearSelection: string;
    removeItem: (label: string) => string;
  };
  /** `<Input clearable>`'s own trailing-edge clear button (issue #428). */
  input: {
    clear: string;
    /** Accessible name of the password reveal toggle. Stays fixed while toggled — the on/off state is carried by `aria-pressed`, per the WAI-ARIA toggle button pattern, not by swapping the label. */
    showPassword: string;
  };
  /** `<Textarea showCount>`'s character counter. */
  textarea: {
    /** The visible counter, e.g. "12 / 280". Also the text the field's `aria-describedby` points at. */
    count: (length: number, max: number) => string;
    /** Announced once (polite live region) when the length first reaches the `countWarningAt` threshold. */
    nearLimit: string;
    /** Announced once when the length reaches `maxLength`. */
    limitReached: string;
  };
  rangeSlider: {
    /** Suffix naming a `RangeSlider`'s lower thumb, combined with the field's own label (e.g. "Price, Minimum"). */
    minimum: string;
    /** Suffix naming a `RangeSlider`'s upper thumb. */
    maximum: string;
  };
  listbox: {
    /** Announced via a visually-hidden `aria-live` region whenever `loading` transitions to true -- a debounced async search (`Combobox`'s own `onSearch`) starting, with no other signal a screen-reader user would get. */
    loadingAnnouncement: string;
    /** Announced when `loading` transitions to false and no options are present. */
    noResultsAnnouncement: string;
    /** Announced when `loading` transitions to false and options are present. `count` is the number of options now shown. */
    resultsAnnouncement: (count: number) => string;
  };
  alert: {
    /** Accessible name of `<Alert onDismiss>`'s close button. */
    dismiss: string;
  };
  otpField: {
    /** Accessible name of one `<OTPField>` cell in numeric mode; `position` is 1-based. */
    digit: (position: number, total: number) => string;
    /** Accessible name of one `<OTPField>` cell in alphanumeric mode; `position` is 1-based. */
    character: (position: number, total: number) => string;
  };
  stat: {
    /** Spoken form of `<Stat>`'s change when the value went up; `change` is the formatted size of the move, e.g. "12.4%". */
    up: (change: string) => string;
    /** Spoken form when the value went down. */
    down: (change: string) => string;
    /** Spoken form when the change is zero. */
    unchanged: string;
    /** Accessible name of `<Stat>`'s trend line; `label` is the stat's own label. */
    trend: (label: string) => string;
  };
  vuMeter: {
    /** `<VuMeter>`'s spoken value while its alarm LED is lit; `valueText` is the readout (or `''` when there is none). */
    alarmOn: (valueText: string) => string;
  };
  copyButton: {
    /** Visible label of `<CopyButton>` before a copy. */
    copy: string;
    /** Visible label after a successful copy; also the polite announcement and the opt-in toast's message. */
    copied: string;
    /** Visible label after a failed copy; also the polite announcement and the opt-in toast's message. */
    failed: string;
  };
}

/**
 * Every string above, at its current hardcoded value — mounting
 * `<LocaleProvider>` (or `<ToolcribProvider strings={...}>`) with no
 * overrides at all must change nothing visually, so every value here has
 * to match what each component literally rendered before this existed.
 * @barrelExport
 */
export const defaultLocaleStrings: ToolcribLocaleStrings = {
  sidebar: {
    expand: 'Expand sidebar',
    collapse: 'Collapse sidebar',
  },
  stepper: {
    back: 'Back',
    next: 'Next',
  },
  pagination: {
    navLabel: 'Pagination',
    previousPage: 'Previous page',
    nextPage: 'Next page',
    page: (pageNumber) => `Page ${pageNumber}`,
  },
  dataTable: {
    showingEntries: (from, to, total) => `Showing ${from} to ${to} of ${total} entries`,
    sortHint: 'Click to sort. Shift+click to add a secondary sort.',
    sortedBy: (columnTitle, direction) => `Sorted by ${columnTitle}, ${direction === 'asc' ? 'ascending' : 'descending'}`,
    selectAllRows: 'Select all rows on this page',
    selectAllMatchingRows: 'Select all matching rows',
    loadingRows: 'Loading…',
    loadError: 'Could not load rows.',
    retryLoad: 'Retry',
    selectRow: (rowNumber) => `Select row ${rowNumber}`,
    rowsPerPage: 'Rows per page',
    perPageOption: (size) => `${size} per page`,
    perPageAutoOption: 'Auto',
    firstPage: 'First page',
    previousPage: 'Previous page',
    nextPage: 'Next page',
    lastPage: 'Last page',
    quickFilterPlaceholder: 'Search…',
    densityLabel: 'Row density',
    densityOptionLabel: (density) => density.charAt(0).toUpperCase() + density.slice(1),
    exportCsvLabel: 'Export CSV',
    columnsButtonLabel: 'Columns',
    actionsColumnLabel: 'Actions',
    hideEditingLabel: 'Hide editing',
    showEditingLabel: 'Show editing',
  },
  carousel: {
    previousSlide: 'Previous slide',
    nextSlide: 'Next slide',
    slidesTablist: 'Slides',
    goToSlide: (slideNumber) => `Go to slide ${slideNumber}`,
    currentSlide: (slideNumber, total) => `Slide ${slideNumber} of ${total}`,
    stopRotation: 'Stop slide rotation',
    startRotation: 'Start slide rotation',
  },
  viewer: {
    closeViewer: 'Close viewer',
    mediaViewer: 'Media viewer',
    previousItem: 'Previous item',
    nextItem: 'Next item',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    itemPosition: (itemNumber, total, label) => `Item ${itemNumber} of ${total}${label ? `: ${label}` : ''}`,
  },
  filmstrip: {
    label: 'Filmstrip',
    scrollLeft: 'Scroll filmstrip left',
    scrollRight: 'Scroll filmstrip right',
  },
  gallery: {
    openItem: (itemNumber) => `Open item ${itemNumber}`,
  },
  breadcrumb: {
    showHiddenItems: 'Show hidden breadcrumb items',
  },
  calendar: {
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
  },
  spinner: {
    loading: 'Loading',
  },
  splitter: {
    resizeVertically: 'Resize panels vertically',
    resizeHorizontally: 'Resize panels horizontally',
  },
  tree: {
    treeLabel: 'Tree',
  },
  toast: {
    dismissToast: 'Dismiss toast',
  },
  rating: {
    label: 'Rating',
    starCount: (position) => `${position} star${position === 1 ? '' : 's'}`,
    outOf: (value, max) => `${value} out of ${max} stars`,
  },
  drawer: {
    defaultTitle: 'Drawer Panel',
    closeDrawer: 'Close',
  },
  commandPalette: {
    label: 'Command palette',
    results: 'Results',
    commands: 'Commands',
    placeholder: 'Type a command or search...',
    noResults: 'No results found.',
  },
  combobox: {
    clearSelection: 'Clear selection',
    removeItem: (label) => `Remove ${label}`,
  },
  input: {
    clear: 'Clear',
    showPassword: 'Show password',
  },
  textarea: {
    count: (length, max) => `${length} / ${max}`,
    nearLimit: 'Approaching the character limit',
    limitReached: 'Character limit reached',
  },
  rangeSlider: {
    minimum: 'Minimum',
    maximum: 'Maximum',
  },
  listbox: {
    loadingAnnouncement: 'Loading results…',
    noResultsAnnouncement: 'No results found',
    resultsAnnouncement: (count) => `${count} result${count === 1 ? '' : 's'} available`,
  },
  alert: {
    dismiss: 'Dismiss',
  },
  otpField: {
    digit: (position, total) => `Digit ${position} of ${total}`,
    character: (position, total) => `Character ${position} of ${total}`,
  },
  stat: {
    up: (change) => `Up ${change}`,
    down: (change) => `Down ${change}`,
    unchanged: 'No change',
    trend: (label) => `${label} trend`,
  },
  vuMeter: {
    alarmOn: (valueText) => (valueText ? `${valueText}, alarm on` : 'Alarm on'),
  },
  copyButton: {
    copy: 'Copy',
    copied: 'Copied',
    failed: 'Copy failed',
  },
};

/** @barrelExport */
export type LocaleStringsOverride = { [K in keyof ToolcribLocaleStrings]?: Partial<ToolcribLocaleStrings[K]> };

function mergeLocaleStrings(overrides?: LocaleStringsOverride): ToolcribLocaleStrings {
  if (!overrides) return defaultLocaleStrings;
  const merged = { ...defaultLocaleStrings };
  for (const key of Object.keys(overrides) as (keyof ToolcribLocaleStrings)[]) {
    merged[key] = { ...defaultLocaleStrings[key], ...overrides[key] } as any;
  }
  return merged;
}

const LocaleContext = /* @__PURE__ */ createContext<ToolcribLocaleStrings | undefined>(undefined);

export interface LocaleProviderProps {
  /** A partial override per component — only the fields you name are changed; everything else keeps its default English value. */
  strings?: LocaleStringsOverride;
  children: ReactNode;
}

/**
 * Batch-overrides every localizable UI string in one place. Optional and
 * graceful, like `RouterAdapterProvider` — not required-and-throws like
 * `ThemeProvider`: every string here already has a harmless English
 * default, so a consumer that never mounts this (or `ToolcribProvider`'s
 * `strings` pass-through) gets exactly today's behavior, unchanged.
 *
 * Reactive to the `strings` prop on every render (a plain derived value,
 * not a `useState` seeded only once) — there's no exposed setter API
 * here, so the only way to change locale strings later (e.g. a language
 * switcher) is by re-rendering with a new `strings` prop, and this must
 * actually pick that up rather than freezing at mount.
 * @barrelExport
 */
export const LocaleProvider: React.FC<LocaleProviderProps> = ({ strings, children }) => {
  const mergedStrings = useMemo(() => mergeLocaleStrings(strings), [strings]);

  // Mirrors ThemeProvider's own theme:changed broadcast (fired from its
  // injection effect) — so anything reacting outside React context
  // (analytics, a canvas-rendered widget, a separate portal) can pick up
  // a locale change without needing useLocaleStrings() access directly.
  useEffect(() => {
    aiBus.emit('locale:changed', { strings: mergedStrings });
  }, [mergedStrings]);

  return <LocaleContext.Provider value={mergedStrings}>{children}</LocaleContext.Provider>;
};

/**
 * Reads the current locale strings — the merged result if a
 * `<LocaleProvider>` is mounted above, or `defaultLocaleStrings` silently
 * otherwise. No warning on the no-provider path, unlike
 * `useRouterBridge()`: every field here has an always-valid English
 * fallback, so not mounting a provider is a normal, common case, not a
 * setup mistake to flag.
 * @barrelExport
 */
export function useLocaleStrings(): ToolcribLocaleStrings {
  return useContext(LocaleContext) ?? defaultLocaleStrings;
}
