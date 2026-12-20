/**
 * Issue #1228, scope amendment (owner ruling 2026-12-08): the ~93 `0.0625rem` literals in
 * component files become the CSS keyword `thin` where they are a border, outline or divider
 * width. This renders a spread of the converted components in jsdom and checks the OUTPUT
 * (not the type): the width is the keyword `thin`, and `0.0625rem` appears nowhere in what
 * the component put in the document (inline styles, the style attribute, any injected
 * stylesheet). Law C (scaleLadderScan.law.test.ts) is the source-level guarantee for every
 * component, including the ones whose output needs a browser (Carousel's embla, say).
 *
 * Oracle: the owner ruling above and CSS itself: `thin` is a border-width keyword
 * (CSS Backgrounds and Borders 3, 4.3), which browsers render as 1px.
 *
 * Only a border or divider width is a hairline. A `0.0625rem` that is a gap, an offset or a
 * size is NOT converted (K3: the arbiter rules); this file deliberately picks components
 * whose literal is a border width, and does not assert about the others.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { cleanup } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Modal } from '../components/Overlay/Modal';
import { Drawer } from '../components/Overlay/Drawer';
import { AlertDialog } from '../components/AlertDialog/AlertDialog';
import { Kbd } from '../components/Kbd/Kbd';
import { Alert } from '../components/Alert/Alert';
import { Badge } from '../components/Badge/Badge';
import { Select } from '../components/Form/Select';
import { Combobox } from '../components/Form/Combobox';
import { Block } from '../components/Layout/Block';
import { ToggleGroup } from '../components/ToggleGroup/ToggleGroup';
import { ChoiceSeparator } from '../components/shared/ChoiceSeparator';
import { TabStrip } from '../components/TabStrip/TabStrip';
import { Accordion } from '../components/Accordion/Accordion';
import { Card } from '../components/Card/Card';
import { DataTable, type Column } from '../components/DataTable/DataTable';
import { Button } from '../components/Form/FormComponents';
import { getAi } from './testUtils/aiTestId';
import { actAndSettle } from './testUtils/overlay';
import { readThroughVariables } from './testUtils/ruleReads';

afterEach(cleanup);

/** Everything the components put in the document: markup with inline styles, and every stylesheet. */
function pageOutput(): string {
  const sheets = [...document.querySelectorAll('style')].map((s) => s.textContent ?? '').join('\n');
  return `${document.documentElement.outerHTML}\n${sheets}`;
}
/** The keyword as a CSS value: `thin solid`, `solid thin`, or a width property set to it. */
/**
 * A border or outline WIDTH declaration (kebab-case, as jsdom serializes it) holding 0.0625rem:
 * `border`, `border-<side>` shorthands, `border-width` longhands, `outline`, `outline-width`,
 * including custom properties that carry one (`--ai-x-border`). Offsets, radii, styles and
 * colours are not widths: `thin` is invalid there.
 */
export const BORDER_WIDTH_LITERAL =
  /(?:^|[;{\s"(])(?:--[\w-]*-)?(?:border(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?(?:-width)?|outline(?:-width)?)\s*:\s*[^;"]*0\.0625rem/;
const THIN_VALUE = /\bthin\s+(?:solid|dashed|dotted)|(?:solid|dashed|dotted)\s+thin\b|width:\s*thin\b/;

const options = [
  { label: 'Admin', value: 'admin' },
  { label: 'Editor', value: 'editor' },
];
interface Row { id: number; name: string }
const rows: Row[] = [{ id: 1, name: 'One' }, { id: 2, name: 'Two' }];
const columns: Column<Row>[] = [{ key: 'id', title: 'ID' }, { key: 'name', title: 'Name' }];

interface Case { name: string; ui: () => ReactElement; act?: () => void | Promise<void> }

const CASES: Case[] = [
  {
    name: 'Modal (container border, header and footer dividers)',
    ui: () => (
      <Modal trigger={<Button>Open</Button>}>
        <Modal.Header>Title</Modal.Header>
        <Modal.Body>Body</Modal.Body>
        <Modal.Footer><Modal.Actions><Modal.CloseButton /></Modal.Actions></Modal.Footer>
      </Modal>
    ),
    act: async () => { await actAndSettle(() => { fireEvent.click(screen.getByText('Open')); }); },
  },
  {
    name: 'Drawer (header divider)',
    ui: () => <Drawer title="Drawer title" isOpen={true}><div>Body</div></Drawer>,
  },
  {
    name: 'AlertDialog (container, header and footer dividers)',
    ui: () => (
      <AlertDialog trigger={<Button>Open</Button>} aria-label="Confirm">
        <AlertDialog.Header>Delete</AlertDialog.Header>
        <AlertDialog.Body>Sure?</AlertDialog.Body>
        <AlertDialog.Footer><AlertDialog.Actions><AlertDialog.Cancel /></AlertDialog.Actions></AlertDialog.Footer>
      </AlertDialog>
    ),
    act: async () => { await actAndSettle(() => { fireEvent.click(screen.getByText('Open')); }); },
  },
  { name: 'Alert (border)', ui: () => <Alert><Alert.Title>Heads up</Alert.Title></Alert> },
  { name: 'Badge (border)', ui: () => <Badge>New</Badge> },
  { name: 'Select (trigger border)', ui: () => <Select value="editor" onChange={vi.fn()} options={options} aria-label="Role" /> },
  { name: 'Combobox (input border)', ui: () => <Combobox options={options} onChange={vi.fn()} aria-label="Role" /> },
  { name: 'Block (themed hairline border, longhand widths)', ui: () => <Block border>content</Block> },
  {
    name: 'ToggleGroup (option border)',
    ui: () => <ToggleGroup name="align" type="single" defaultValue="a" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} onChange={vi.fn()} />,
  },
  { name: 'TabStrip (frame border)', ui: () => <TabStrip id="t" items={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]} activeId="a" onChange={vi.fn()} /> },
  {
    name: 'Accordion (item border fallback, panel divider)',
    ui: () => <Accordion id="acc" items={[{ value: 'one', title: 'One', content: 'Content' }]} />,
    act: async () => { await actAndSettle(() => { fireEvent.click(screen.getByText('One')); }); },
  },
  {
    name: 'Card (frame, header divider, footer divider)',
    ui: () => (
      <Card>
        <Card.Header>Header</Card.Header>
        <Card.Content>Body</Card.Content>
        <Card.Footer><span>Status</span></Card.Footer>
      </Card>
    ),
  },
  { name: 'DataTable (frame, row and header borders)', ui: () => <DataTable data={rows} columns={columns} defaultPageSize={10} /> },
];

describe.each(CASES)('$name', (c) => {
  const renderIt = async () => {
    render(c.ui());
    if (c.act) await c.act();
    return pageOutput();
  };

  it('the width is the keyword `thin`', async () => {
    expect(await renderIt()).toMatch(THIN_VALUE);
  });

  it('no border or outline width in the rendered styles is `0.0625rem` (non-border uses are ruled separately)', async () => {
    expect(await renderIt()).not.toMatch(BORDER_WIDTH_LITERAL);
  });

  it('the sentinel word `hairline` is never emitted as CSS', async () => {
    const out = await renderIt();
    expect(out).not.toMatch(/(?:border|outline)[\w-]*:\s*[^;"]*\bhairline\b/);
  });
});

describe('specific elements carry the keyword, not just somewhere on the page', () => {
  it('Modal container: border is `thin solid ...`', async () => {
    render(CASES[0].ui());
    await CASES[0].act!();
    const style = getAi('modal-container').getAttribute('style') ?? '';
    expect(style).toMatch(/\bthin\s+solid/);
    expect(style).not.toMatch(/0\.0625rem/);
  });

  it('Block with border: the four widths are `thin` (longhands), the style is solid, never 0.0625rem', () => {
    render(<Block border data-testid="b">content</Block>);
    const el = screen.getByTestId('b');
    expect(el.style.borderTopWidth).toBe('thin');
    expect(el.style.borderBottomWidth).toBe('thin');
    expect(el.style.borderInlineEndWidth).toBe('thin');
    expect(el.style.borderInlineStartWidth).toBe('thin');
    expect(el.style.borderTopStyle).toBe('solid');
    expect(el.getAttribute('style')).not.toMatch(/0\.0625rem/);
  });

  it('Block without border keeps width 0 (the conversion did not make a border appear)', () => {
    render(<Block data-testid="b">content</Block>);
    expect(screen.getByTestId('b').style.borderTopWidth).not.toBe('thin');
  });

  it('Block with a status edge: the edge stays 0.25rem thick, the other sides are `thin` (the edge is not a hairline)', () => {
    render(<Block border edge subtheme="info" data-testid="b">content</Block>);
    const el = screen.getByTestId('b');
    expect(el.style.borderInlineStartWidth).toBe('0.25rem');
    expect(el.style.borderTopWidth).toBe('thin');
  });

  it('ChoiceSeparator: its width is an element width, not a border width, so it stays 0.0625rem (ruled), never thin', () => {
    const { container } = render(<ChoiceSeparator />);
    const el = container.querySelector('[data-ai-choice-separator]') as HTMLElement;
    expect(el.getAttribute('style')).toMatch(/width:\s*var\(--ai-choice-separator-width,\s*0\.0625rem\)/);
    expect(el.getAttribute('style')).not.toMatch(/thin/);
  });

  it('Kbd: the two border lengths are `thin`, the bottom-width variable is untouched, the padding stays 0.0625rem', () => {
    render(<Kbd>Esc</Kbd>);
    const key = screen.getByText('Esc');
    expect(key.style.borderWidth).toBe('thin thin var(--ai-kbd-border-bottom-width, 0.125rem)');
    expect(key.style.padding).toBe('0.0625rem 0.375rem');
  });

  it('Card: the shadow is the bare theme token (no 0.0625rem literal left, #1246), while its borders are thin', () => {
    render(<Card data-testid="c"><Card.Header>H</Card.Header><Card.Content>B</Card.Content></Card>);
    const html = pageOutput();
    expect(html).toMatch(/box-shadow:\s*var\(--ai-shadow-sm\)\s*[;"]/);
    expect(html).not.toMatch(/box-shadow:[^;"]*0\.0625rem/);
    expect(html).toMatch(THIN_VALUE);
  });

  it('Alert root: border is `thin solid ...`', () => {
    render(<Alert data-testid="a"><Alert.Title>t</Alert.Title></Alert>);
    const el = document.querySelector('[data-ai-subtheme], [role="alert"], [role="status"]') as HTMLElement;
    expect(el.getAttribute('style')).toMatch(/\bthin\s+solid/);
  });

  it('Badge root: border is `thin solid ...` and its 0.0625rem vertical padding is a separate matter this test does not touch', () => {
    render(<Badge>New</Badge>);
    expect(screen.getByText('New').getAttribute('style')).toMatch(/\bthin\s+solid/);
  });
});

describe('the border-width check itself (seeded counter-examples)', () => {
  it('flags a border or outline width holding 0.0625rem', () => {
    for (const css of ['border-bottom: 0.0625rem solid x', 'outline: 0.0625rem solid x', 'border: 0.0625rem dashed red', 'border-width: 0.0625rem 0.0625rem 0.125rem',
      'border-top-width: 0.0625rem', '--ai-card-header-border: 0.0625rem solid red', 'outline-width: 0.0625rem']) {
      expect(`style="${css}"`, css).toMatch(BORDER_WIDTH_LITERAL);
    }
  });
  it('does not flag an offset, a radius, a style or a colour, or a shadow ring', () => {
    for (const css of ['outline-offset: 0.0625rem', 'border-radius: 0.0625rem', 'border-top-left-radius: 0.0625rem', 'border-style: solid; width: 0.0625rem',
      'box-shadow: 0 0 0 0.0625rem red', 'padding: 0.0625rem 0.375rem']) {
      expect(`style="${css}"`, css).not.toMatch(BORDER_WIDTH_LITERAL);
    }
  });
});

describe('ToggleGroup: the group border is thin, the option inner radius is a calc over rem', () => {
  const group = () => render(<ToggleGroup name="g" type="single" defaultValue="a" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} onChange={vi.fn()} />);

  it('the group border is `thin`', () => {
    group();
    expect(screen.getByRole('radiogroup').style.borderWidth).toBe('thin');
  });
  it('an option inner radius is calc(... - 0.0625rem): not `thin` (invalid in calc) and not 1px', () => {
    group();
    const html = readThroughVariables(pageOutput());
    expect(html).toMatch(/border-(?:[a-z-]*-)?radius:\s*calc\([^;"]*- 0\.0625rem\)/);
    expect(html).not.toMatch(/calc\([^;"]*thin/);
    expect(html).not.toMatch(/calc\([^;"]*- 1px\)/);
  });
});
