/**
 * #1303, law T81: a closed popup changes no corner.
 *
 * Contract: issue #1303, "Contract (step 0)" amendment 4 and the step 0b rulings on it (owner ruling, 2026-12-12).
 * For the element a popup attaches to, when it is styled by a `style` patch (a `Popup` `anchor`, or a plain DOM
 * element `trigger` of a `Popup` or a `DropdownMenu`):
 *  1. Closed: each corner radius is what the element's own style gives it (its longhand, else that corner of its
 *     `borderRadius` shorthand). An element whose style states no radius gets none added.
 *  2. Open: the connecting corner is 0, the others as in rule 1.
 *  3. Close after open restores rule 1 (no corner is lost through React's shorthand/longhand update).
 *  4. A corner squared by a `UIGroup`/`squareCorners` stays square in both states.
 * Ruling 3: rule 1 covers the trigger path too, so a plain trigger that squares its own corner stays square.
 *
 * A multi-value shorthand (2, 3 or 4 values) is in scope (#1308 step 2c ruling 2): each corner takes its value by
 * CSS shorthand expansion, closed, open and closed again.
 *
 * Out of scope, so not asserted: toolcrib-component triggers, an elliptical (`/`) radius, and a shorthand that
 * changes while the popup is open.
 *
 * #1308 step 2c also changed how a corner is written: `var(--ai-corner-*, X)`, so that a sheet rule can change it.
 * The corner asserted is X (`testUtils/ruleReads`).
 *
 * Where the expected values come from:
 *  - the element's corners: `ownCorner` below, rule 1 written as a function of the style the test passed in;
 *  - the connecting corner: geometry. It is the element's corner on the side the popup opens to, at the aligned
 *    end; a centred popup shares no corner;
 *  - the popup panel's corners: a deliberate feature (owner) that this change leaves as it was. Its connecting
 *    corner is the mirror of the element's; its other corners keep the previous default, `--ai-radius-lg` for
 *    `Popup` and the date fields, `--ai-radius-md` for `DropdownMenu`;
 *  - the date fields: `--ai-radius-md` on every closed corner (amendment 4, the narrowed T65 fixture).
 *
 * Read from `element.style` in a real DOM after React has updated it, so a corner lost by removing a longhand
 * that sat over a shorthand shows up. A `var()` shorthand cannot be expanded by the DOM, so a corner with no
 * longhand is read from the shorthand. For the same reason, a `var()` shorthand with a longhand set over it
 * leaves the other corners unreadable (they still apply in a browser), so while open an unreadable corner of
 * that one style is accepted. Closed and closed again are exact, and the px shorthands are exact in all states.
 */
import type { CSSProperties, ReactElement } from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { actAndSettle } from './testUtils/overlay';
import { readValue, splitTopLevel } from './testUtils/ruleReads';
import { Popup } from '../components/Overlay/Popup';
import { DropdownMenu } from '../components/DropdownMenu/DropdownMenu';
import { DatePicker } from '../components/DatePicker/DatePicker';
import { DateRangePicker } from '../components/DatePicker/DateRangePicker';
import { UIGroup } from '../components/UIGroup/UIGroup';
import type { SquareCornerOption } from '../components/Card/Card';

const CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left'] as const;
type Corner = (typeof CORNERS)[number];
type Corners = Record<Corner, string>;

const LONGHAND = {
  'top-left': 'borderTopLeftRadius',
  'top-right': 'borderTopRightRadius',
  'bottom-right': 'borderBottomRightRadius',
  'bottom-left': 'borderBottomLeftRadius',
} as const;

const MD = 'var(--ai-radius-md)';
const LG = 'var(--ai-radius-lg)';

const readCorners = (el: HTMLElement): Corners =>
  Object.fromEntries(CORNERS.map((c) => [c, readValue(el.style[LONGHAND[c]] || el.style.borderRadius)])) as Corners;

const uniform = (value: string): Corners => Object.fromEntries(CORNERS.map((c) => [c, value])) as Corners;

const squared = (base: Corners, corners: readonly Corner[]): Corners => ({
  ...base,
  ...Object.fromEntries(corners.map((c) => [c, '0px'])),
});

/**
 * The `border-radius` shorthand expansion (CSS Backgrounds 3): one to four values give top-left, top-right,
 * bottom-right, bottom-left; a missing bottom-left copies top-right, a missing bottom-right or top-right copies
 * top-left. `var()` shorthands here are single values.
 */
function expandShorthand(value: string | number, corner: Corner): string | number {
  if (typeof value === 'number') return value;
  const [a, b = a, c = a, d = b] = splitTopLevel(value);
  return { 'top-left': a, 'top-right': b, 'bottom-right': c, 'bottom-left': d }[corner];
}

/** Rule 1, from the contract: the longhand, else that corner of the shorthand, else nothing. */
function ownCorner(style: CSSProperties | undefined, corner: Corner): string {
  const shorthand = style?.borderRadius;
  return readValue(style?.[LONGHAND[corner]] ?? (shorthand === undefined ? undefined : expandShorthand(shorthand, corner)));
}
const ownCorners = (style: CSSProperties | undefined): Corners =>
  Object.fromEntries(CORNERS.map((c) => [c, ownCorner(style, c)])) as Corners;

// ---- element styles -----------------------------------------------------------------------

const FOUR: CSSProperties = {
  borderTopLeftRadius: '1px',
  borderTopRightRadius: '2px',
  borderBottomRightRadius: '3px',
  borderBottomLeftRadius: '4px',
};

const STYLES: Array<[string, CSSProperties | undefined]> = [
  ['no style prop', undefined],
  ['a style with no radius', { color: 'red' }],
  ['four longhands', FOUR],
  ...CORNERS.map((c): [string, CSSProperties] => [`four longhands, ${c} at 0`, { ...FOUR, [LONGHAND[c]]: 0 }]),
  ['a shorthand', { borderRadius: '7px' }],
  ['a numeric shorthand', { borderRadius: 9 }],
  ['a var() shorthand', { borderRadius: 'var(--app-radius)' }],
  ['a shorthand of 0', { borderRadius: 0 }],
  ['a two-value shorthand', { borderRadius: '1px 2px' }],
  ['a three-value shorthand', { borderRadius: '1px 2px 3px' }],
  ['a four-value shorthand', { borderRadius: '1px 2px 3px 4px' }],
  ...CORNERS.map((c): [string, CSSProperties] => [`a shorthand and ${c}`, { borderRadius: '7px', [LONGHAND[c]]: '2px' }]),
  ...CORNERS.map((c): [string, CSSProperties] => [`a shorthand and ${c} at 0`, { borderRadius: '7px', [LONGHAND[c]]: 0 }]),
];

// ---- the subjects -------------------------------------------------------------------------

type Side = 'top' | 'right' | 'bottom' | 'left';
type Align = 'start' | 'center' | 'end';

/** The element's corner that touches a popup on `side`, aligned at `align`; the popup's is its mirror. */
const SEAM: Record<Side, Record<'start' | 'end', { element: Corner; popup: Corner }>> = {
  bottom: { start: { element: 'bottom-left', popup: 'top-left' }, end: { element: 'bottom-right', popup: 'top-right' } },
  top: { start: { element: 'top-left', popup: 'bottom-left' }, end: { element: 'top-right', popup: 'bottom-right' } },
  right: { start: { element: 'top-right', popup: 'top-left' }, end: { element: 'bottom-right', popup: 'bottom-left' } },
  left: { start: { element: 'top-left', popup: 'top-right' }, end: { element: 'bottom-left', popup: 'bottom-right' } },
};
const seam = (side: Side, align: Align) =>
  align === 'center'
    ? { element: [] as Corner[], popup: [] as Corner[] }
    : { element: [SEAM[side][align].element], popup: [SEAM[side][align].popup] };

interface Subject {
  name: string;
  side: Side;
  align: Align;
  popupRadius: string;
  ui: (style: CSSProperties | undefined) => ReactElement;
  open: () => void;
  close: () => void;
  /** The popup's content, or null while closed. */
  content: () => HTMLElement | null;
}

const PLACEMENTS = ['bottom-start', 'bottom-end', 'top-start', 'top-end'] as const;
const escapeDocument = () => fireEvent.keyDown(document, { key: 'Escape' });

const popupSubjects: Subject[] = PLACEMENTS.flatMap((placement) => {
  const [side, align] = placement.split('-') as [Side, Align];
  const base = {
    side,
    align,
    popupRadius: LG,
    close: escapeDocument,
    content: () => screen.queryByTestId('popup-body'),
  };
  return [
    {
      ...base,
      name: `Popup anchor, ${placement}`,
      ui: (style: CSSProperties | undefined) => (
        <Popup
          placement={placement}
          anchor={
            <div data-testid="subject" style={style}>
              <Popup.Trigger>
                <button type="button">toggle</button>
              </Popup.Trigger>
            </div>
          }
        >
          <div data-testid="popup-body">body</div>
        </Popup>
      ),
      open: () => fireEvent.click(screen.getByText('toggle')),
    },
    {
      ...base,
      name: `Popup plain trigger, ${placement}`,
      ui: (style: CSSProperties | undefined) => (
        <Popup placement={placement} trigger={<button type="button" data-testid="subject" style={style}>toggle</button>}>
          <div data-testid="popup-body">body</div>
        </Popup>
      ),
      open: () => fireEvent.click(screen.getByTestId('subject')),
    },
  ];
});

const menuSubjects: Subject[] = (['top', 'right', 'bottom', 'left'] as const).flatMap((side) =>
  (['start', 'center', 'end'] as const).map((align): Subject => ({
    name: `DropdownMenu plain trigger, ${side} ${align}`,
    side,
    align,
    popupRadius: MD,
    ui: (style) => (
      <DropdownMenu
        side={side}
        align={align}
        trigger={<button type="button" data-testid="subject" style={style}>toggle</button>}
        items={[{ value: 'a', label: 'A' }]}
      />
    ),
    open: () => fireEvent.mouseDown(screen.getByTestId('subject')),
    close: () => fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' }),
    content: () => screen.queryByRole('menu'),
  }))
);

/** The popup panel: the content element, or its nearest ancestor that states a corner radius. */
function panelOf(content: HTMLElement): HTMLElement {
  for (let el: HTMLElement | null = content; el && el !== document.body; el = el.parentElement) {
    if (el.style.borderTopLeftRadius || el.style.borderRadius) return el;
  }
  throw new Error('no popup panel with a corner radius around the popup content');
}

/** Opens the popup, checking it really opened so that the open-state assertions are not vacuous. */
async function openIt(subject: Pick<Subject, 'open' | 'content'>): Promise<HTMLElement> {
  expect(subject.content(), 'closed before opening').toBeNull();
  await actAndSettle(subject.open);
  const content = subject.content();
  if (!content) throw new Error('the popup did not open');
  return content;
}

async function closeIt(subject: Pick<Subject, 'close' | 'content'>): Promise<void> {
  await actAndSettle(subject.close);
  expect(subject.content(), 'the popup did not close').toBeNull();
}

// ---- rules 1 to 3 -------------------------------------------------------------------------

describe.each([...popupSubjects, ...menuSubjects].map((s) => [s.name, s] as const))('T81: %s', (_name, subject) => {
  const expected = seam(subject.side, subject.align);

  it.each(STYLES)('%s: own corners closed, squared only at the seam open, own corners closed again', async (_label, style) => {
    render(subject.ui(style));
    const element = screen.getByTestId('subject');
    const own = ownCorners(style);

    expect(readCorners(element), 'rule 1, closed').toEqual(own);
    const content = await openIt(subject);
    const open = readCorners(element);
    // See the header: the DOM cannot report these corners for a var() shorthand under a longhand.
    if (String(style?.borderRadius).startsWith('var(')) {
      for (const c of CORNERS) if (!expected.element.includes(c) && open[c] === '') open[c] = own[c];
    }
    expect(open, 'rule 2, open').toEqual(squared(own, expected.element));
    expect(readCorners(panelOf(content)), 'the popup side of the seam').toEqual(
      squared(uniform(subject.popupRadius), expected.popup)
    );
    await closeIt(subject);
    expect(readCorners(element), 'rule 3, closed again').toEqual(own);
  });
});

// ---- the date fields, and rule 4 ----------------------------------------------------------

const openCalendarButton = () => fireEvent.click(screen.getByLabelText('Open calendar'));

const DATE_FIELDS = [
  ['DatePicker', DatePicker, '.react-aria-Calendar'],
  ['DateRangePicker', DateRangePicker, '.react-aria-RangeCalendar'],
] as const;

/** The field opens a `bottom-start` popup. */
const FIELD_SEAM = seam('bottom', 'start');

const SQUARE_OPTIONS: Array<[SquareCornerOption, readonly Corner[]]> = [
  ['none', []],
  ['all', CORNERS],
  ['top', ['top-left', 'top-right']],
  ['bottom', ['bottom-left', 'bottom-right']],
  ['left', ['top-left', 'bottom-left']],
  ['right', ['top-right', 'bottom-right']],
  ...CORNERS.map((c): [SquareCornerOption, readonly Corner[]] => [[c], [c]]),
];

describe.each(DATE_FIELDS)('T81: %s', (_name, Field, calendar) => {
  const popup = {
    open: openCalendarButton,
    close: escapeDocument,
    content: () => document.querySelector<HTMLElement>(calendar),
  };
  const fieldGroup = () => {
    const el = document.querySelector<HTMLElement>('.react-aria-Group');
    if (!el) throw new Error('no field group');
    return el;
  };

  async function cycle(ownSquared: readonly Corner[]) {
    const own = squared(uniform(MD), ownSquared);
    const group = fieldGroup();
    expect(readCorners(group), 'closed').toEqual(own);
    const content = await openIt(popup);
    expect(readCorners(group), 'open').toEqual(squared(own, FIELD_SEAM.element));
    expect(readCorners(panelOf(content)), 'the popup side of the seam').toEqual(squared(uniform(LG), FIELD_SEAM.popup));
    await closeIt(popup);
    expect(readCorners(group), 'closed again').toEqual(own);
  }

  it.each(['sm', 'md', 'lg'] as const)('size %s: all four corners are equal while closed', (size) => {
    render(<Field aria-label="When" size={size} />);
    const corners = readCorners(fieldGroup());
    expect(corners).toEqual(uniform(corners['top-left']));
  });

  it('closed, open and closed again with no squaring', async () => {
    render(<Field aria-label="When" />);
    await cycle([]);
  });

  it.each(SQUARE_OPTIONS)('rule 4: squareCorners %j stays square in both states', async (option, corners) => {
    render(<Field aria-label="When" squareCorners={option} />);
    await cycle(corners);
  });

  it.each([
    ['leading', ['top-right', 'bottom-right']],
    ['middle', CORNERS],
    ['trailing', ['top-left', 'bottom-left']],
  ] as const)('rule 4: as the %s UIGroup member', async (position, corners) => {
    render(
      <UIGroup>
        {position !== 'leading' && <button type="button">before</button>}
        <Field aria-label="When" />
        {position !== 'trailing' && <button type="button">after</button>}
      </UIGroup>
    );
    await cycle(corners);
  });
});
