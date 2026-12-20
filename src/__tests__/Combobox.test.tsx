import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { stripColorFallbacks } from './testUtils/slicesBatch9c';
import { z } from 'zod';
import { Combobox } from '../components/Form/Combobox';
import { Form } from '../components/Form/FormContext';
import { FormField, SubmitButton } from '../components/Form/FormComponents';
import { UIGroup } from '../components/UIGroup/UIGroup';
import { aiBus } from '../eventBus/eventBus';
import { axe } from './testUtils/axe';
import { readStyle } from './testUtils/ruleReads';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as any;
  (globalThis as any).ResizeObserver = ResizeObserverMock as any;
}

const options = [
  { label: 'Admin', value: 'admin' },
  { label: 'Editor', value: 'editor' },
  { label: 'Viewer', value: 'viewer' },
];

describe('Combobox Component — client-side filtering', () => {
  it('filters the listbox by substring as the user types', async () => {
    render(<Combobox options={options} onChange={vi.fn()} aria-label="Role" />);
    const input = screen.getByRole('combobox');

    fireEvent.change(input, { target: { value: 'ed' } });
    expect(screen.getByText('Editor')).toBeInTheDocument();
    expect(screen.queryByText('Admin')).not.toBeInTheDocument();
    expect(screen.queryByText('Viewer')).not.toBeInTheDocument();
    // A real structural branch -- populated results shown -- distinct from
    // closed/empty/no-results/loading (each scanned separately below).
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('shows a no-results message when nothing matches', async () => {
    render(<Combobox options={options} onChange={vi.fn()} noResultsMessage="Nothing found" aria-label="Role" />);
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'zzz' } });
    expect(screen.getByText('Nothing found')).toBeInTheDocument();
    // Another real structural branch -- Listbox's own role="option" +
    // aria-disabled fallback for the empty-results message (see
    // Listbox.tsx's own aria-required-children fix).
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('renders custom option content via render(), while filtering still matches against the plain label text', () => {
    const richOptions = [
      { label: 'Admin', value: 'admin', render: (opt: { label: string }) => <em data-testid="rich-admin">{opt.label} role</em> },
      { label: 'Editor', value: 'editor' },
    ];
    render(<Combobox options={richOptions} onChange={vi.fn()} />);
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'adm' } });

    expect(screen.getByTestId('rich-admin')).toHaveTextContent('Admin role');
    expect(screen.queryByText('Editor')).not.toBeInTheDocument();
  });

  it('selects an option via pointer interaction, closes the listbox, and emits combobox:changed', () => {
    const onChange = vi.fn();
    const changedFn = vi.fn();
    const unsub = aiBus.on('combobox:changed', changedFn);

    render(<Combobox name="role" options={options} onChange={onChange} />);
    const input = screen.getByRole('combobox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'ed' } });

    fireEvent.click(screen.getByText('Editor'));

    expect(input.value).toBe('Editor');
    expect(onChange).toHaveBeenCalledWith('editor');
    expect(changedFn).toHaveBeenCalledWith({ name: 'role', value: 'editor' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    unsub();
  });

  it('moves the active option with arrow keys and selects it with Enter', () => {
    const onChange = vi.fn();
    render(<Combobox options={options} onChange={onChange} />);
    const input = screen.getByRole('combobox');

    fireEvent.keyDown(input, { key: 'ArrowDown' }); // opens, activeIndex stays 0 (Admin)
    fireEvent.keyDown(input, { key: 'ArrowDown' }); // -> Editor
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onChange).toHaveBeenCalledWith('editor');
  });

  it('Escape closes the listbox, per the WAI-ARIA APG Combobox pattern', () => {
    render(<Combobox options={options} onChange={vi.fn()} />);
    const input = screen.getByRole('combobox');

    fireEvent.keyDown(input, { key: 'ArrowDown' }); // opens
    expect(input).toHaveAttribute('aria-expanded', 'true');

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input).toHaveAttribute('aria-expanded', 'false');
  });

  it('scrolls the newly-active option into view on every arrow-key move, so it can\'t scroll past the listbox\'s visible viewport and "disappear" (reported directly)', () => {
    const scrollIntoViewSpy = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
    render(<Combobox options={options} onChange={vi.fn()} />);
    const input = screen.getByRole('combobox');

    fireEvent.keyDown(input, { key: 'ArrowDown' }); // opens, activeIndex stays 0 (Admin)
    scrollIntoViewSpy.mockClear(); // only care about moves after the listbox is already open and mounted

    fireEvent.keyDown(input, { key: 'ArrowDown' }); // -> Editor
    expect(scrollIntoViewSpy).toHaveBeenCalledWith({ block: 'nearest' });

    scrollIntoViewSpy.mockClear();
    fireEvent.keyDown(input, { key: 'ArrowUp' }); // -> back to Admin
    expect(scrollIntoViewSpy).toHaveBeenCalledWith({ block: 'nearest' });

    scrollIntoViewSpy.mockRestore();
  });

  it('disables the input and never opens the listbox when disabled', async () => {
    render(<Combobox options={options} onChange={vi.fn()} disabled aria-label="Role" />);
    const input = screen.getByRole('combobox') as HTMLInputElement;
    expect(input).toBeDisabled();

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'ed' } });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    // Another real structural branch -- disabled state.
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('reverts to the last selected label on blur when the typed text matches nothing (allowCustomValue false)', () => {
    render(<Combobox options={options} defaultValue="editor" onChange={vi.fn()} />);
    const input = screen.getByRole('combobox') as HTMLInputElement;
    expect(input.value).toBe('Editor');

    fireEvent.change(input, { target: { value: 'gibberish' } });
    fireEvent.blur(input);

    expect(input.value).toBe('Editor');
  });

  it('commits freeform typed text on blur when allowCustomValue is true', () => {
    const onChange = vi.fn();
    render(<Combobox options={options} onChange={onChange} allowCustomValue />);
    const input = screen.getByRole('combobox') as HTMLInputElement;

    fireEvent.change(input, { target: { value: 'Custom Role' } });
    fireEvent.blur(input);

    expect(onChange).toHaveBeenCalledWith('Custom Role');
  });

  it('clears the value via the clear button', () => {
    const onChange = vi.fn();
    render(<Combobox options={options} defaultValue="editor" onChange={onChange} />);
    const input = screen.getByRole('combobox') as HTMLInputElement;
    expect(input.value).toBe('Editor');

    fireEvent.click(screen.getByLabelText('Clear selection'));

    expect(input.value).toBe('');
    expect(onChange).toHaveBeenCalledWith('');
  });

  // Regression test: the clear button used to be tabIndex={-1} (mouse-only).
  // Reported directly -- unlike <Input clearable>'s own identically-shaped
  // button, a single-select Combobox has no keyboard alternative
  // (Backspace-to-clear is wired only for `multiple` mode), so a keyboard
  // user had no way at all to clear a made selection.
  it('the clear button is reachable via Tab and has a real focus indicator', () => {
    render(<Combobox options={options} defaultValue="editor" />);
    const clearButton = screen.getByLabelText('Clear selection');

    expect(clearButton).not.toHaveAttribute('tabindex', '-1');
    expect(clearButton.className).toContain('ai-focus-ring');
  });
});

describe('Combobox Component — async search', () => {
  it('does not open the panel or call onSearch on mere focus/click — only once the debounced search actually fires (reported directly: focusing an async Combobox popped an empty panel open before anything was typed)', () => {
    const onSearch = vi.fn().mockResolvedValue([{ label: 'Async Result', value: 'r1' }]);
    render(<Combobox onSearch={onSearch} searchDebounceMs={10} onChange={vi.fn()} />);
    const input = screen.getByRole('combobox');

    fireEvent.focus(input);
    fireEvent.click(input);
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('debounces onSearch, only opening/showing a loading state once the search actually fires, then replaces the listbox with results', async () => {
    const onSearch = vi.fn().mockResolvedValue([{ label: 'Async Result', value: 'r1' }]);
    render(<Combobox onSearch={onSearch} searchDebounceMs={10} onChange={vi.fn()} aria-label="Role" />);
    const input = screen.getByRole('combobox');

    fireEvent.change(input, { target: { value: 'query' } });
    // Still closed immediately after typing -- the panel only opens once
    // the debounce elapses and the search itself fires, not on every
    // keystroke.
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Searching…')).not.toBeInTheDocument();

    await waitFor(() => expect(screen.getByText('Async Result')).toBeInTheDocument());
    expect(onSearch).toHaveBeenCalledWith('query');
    expect(input).toHaveAttribute('aria-expanded', 'true');
    // A real structural branch -- async-resolved results, distinct from
    // the client-filtered results test above (different code path,
    // Listbox's loading->populated transition).
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('ignores a stale response that resolves after a newer request', async () => {
    let resolveFirst: (v: { label: string; value: string }[]) => void = () => {};
    const first = new Promise<{ label: string; value: string }[]>(resolve => { resolveFirst = resolve; });
    const onSearch = vi.fn()
      .mockImplementationOnce(() => first)
      .mockImplementationOnce(async () => [{ label: 'Second Result', value: 'r2' }]);

    render(<Combobox onSearch={onSearch} searchDebounceMs={5} onChange={vi.fn()} />);
    const input = screen.getByRole('combobox');

    fireEvent.change(input, { target: { value: 'a' } });
    await waitFor(() => expect(onSearch).toHaveBeenCalledTimes(1));
    fireEvent.change(input, { target: { value: 'ab' } });
    await waitFor(() => expect(onSearch).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByText('Second Result')).toBeInTheDocument());

    // The first (slower) request resolving afterward must not clobber it.
    resolveFirst([{ label: 'First Result', value: 'r1' }]);
    await new Promise(r => setTimeout(r, 20));
    expect(screen.queryByText('First Result')).not.toBeInTheDocument();
    expect(screen.getByText('Second Result')).toBeInTheDocument();
  });
});

describe('Combobox Component — multiple mode', () => {
  it('selects options as removable chips instead of filling the input text', async () => {
    const onChange = vi.fn();
    render(<Combobox multiple options={options} onChange={onChange} aria-label="Skills" />);
    const input = screen.getByRole('combobox') as HTMLInputElement;

    fireEvent.change(input, { target: { value: 'ed' } });
    fireEvent.click(screen.getByText('Editor'));

    expect(onChange).toHaveBeenCalledWith(['editor']);
    // The query clears (not filled with the label) — selections render as
    // chips. The listbox itself stays open (see the next test), so "Editor"
    // is now on screen twice — the chip and the still-visible option — the
    // remove button is what's unambiguous to the chip.
    expect(input.value).toBe('');
    expect(screen.getByLabelText('Remove Editor')).toBeInTheDocument();
    // A real structural branch -- chip elements + their own remove buttons
    // present, unique to multi-select mode.
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('keeps the listbox open after a selection so multiple picks do not require reopening it', () => {
    render(<Combobox multiple options={options} onChange={vi.fn()} />);
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'a' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('toggles an already-selected option off when selected again', () => {
    const onChange = vi.fn();
    render(<Combobox multiple defaultValue={['admin', 'editor']} options={options} onChange={onChange} />);
    const input = screen.getByRole('combobox');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '' } });
    // Both an "Admin" chip and an "Admin" listbox option are on screen at
    // this point — scope to the listbox to target the option unambiguously.
    fireEvent.click(within(screen.getByRole('listbox')).getByText('Admin'));
    expect(onChange).toHaveBeenCalledWith(['editor']);
  });

  it('removes the last chip on Backspace when the query is empty', () => {
    const onChange = vi.fn();
    render(<Combobox multiple defaultValue={['admin', 'editor']} options={options} onChange={onChange} />);
    const input = screen.getByRole('combobox');
    fireEvent.keyDown(input, { key: 'Backspace' });
    expect(onChange).toHaveBeenCalledWith(['admin']);
  });

  it('removes a chip via its own remove button', () => {
    const onChange = vi.fn();
    render(<Combobox multiple defaultValue={['admin', 'editor']} options={options} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText('Remove Admin'));
    expect(onChange).toHaveBeenCalledWith(['editor']);
  });

  // Issue #425: the chip remove button sits on var(--ai-color-primary) --
  // the same hue --ai-color-focus-ring itself uses (focus rings stay
  // primary-anchored everywhere, by design), so the shared .ai-focus-ring
  // treatment would have almost no contrast against its own surface here.
  // A dedicated class whose ring is `currentColor` (the chip's own
  // contrast-checked text color, per chip since #426) is what actually
  // fixes it -- jsdom can't
  // resolve the real cascaded outline-color (see this repo's own
  // established note on that limitation elsewhere), so this only proves
  // the class is present; e2e/combobox-chip-focus.spec.ts covers the real
  // computed-style/contrast half in a real browser.
  it('gives the chip remove button its own dedicated focus class, not the shared primary-hued ring', () => {
    render(<Combobox multiple defaultValue={['admin']} options={options} onChange={vi.fn()} />);
    const removeBtn = screen.getByLabelText('Remove Admin');
    expect(removeBtn.className).toContain('ai-combobox-chip-remove');
    expect(removeBtn.className).not.toContain('ai-focus-ring');
  });

  describe('chipColor (issue #426)', () => {
    const chip = (value: string) => document.querySelector(`[data-ai-chip-value="${value}"]`) as HTMLElement;

    it('keeps the default solid primary chip when chipColor is omitted or returns undefined', () => {
      render(
        <Combobox multiple defaultValue={['admin', 'editor']} options={options} onChange={vi.fn()}
          chipColor={v => (v === 'admin' ? { subtheme: 'error' } : undefined)} />
      );
      expect(stripColorFallbacks(chip('editor').style.background)).toBe('var(--ai-color-primary)');
      expect(stripColorFallbacks(chip('editor').style.color)).toBe('var(--ai-color-on-primary)');
    });

    it('colors each chip from its own value, defaulting to the solid appearance', () => {
      render(
        <Combobox multiple defaultValue={['admin', 'editor']} options={options} onChange={vi.fn()}
          chipColor={v => (v === 'admin' ? { subtheme: 'error' } : { variant: 'secondary' })} />
      );
      expect(chip('admin').style.background).toBe('var(--ai-color-error)');
      expect(chip('admin').style.color).toBe('var(--ai-color-on-error)');
      expect(chip('editor').style.background).toBe('var(--ai-color-secondary)');
      expect(chip('editor').style.color).toBe('var(--ai-color-on-secondary)');
    });

    it('honors an explicit appearance, drawing its edge without a layout-shifting border', () => {
      render(
        <Combobox multiple defaultValue={['admin']} options={options} onChange={vi.fn()}
          chipColor={() => ({ subtheme: 'success', appearance: 'outline' })} />
      );
      expect(chip('admin').style.backgroundColor).toBe('transparent');
      expect(chip('admin').style.color).toBe('var(--ai-color-success-text)');
      expect(chip('admin').style.boxShadow).toContain('var(--ai-color-success)');
      expect(chip('admin').style.border).toBe('');
    });

    it('is called with the raw value, so custom (non-option) chips can be colored too', () => {
      const chipColor = vi.fn(() => ({ subtheme: 'warning' as const }));
      render(<Combobox multiple defaultValue={['not-an-option']} options={options} onChange={vi.fn()} chipColor={chipColor} />);
      expect(chipColor).toHaveBeenCalledWith('not-an-option');
      expect(chip('not-an-option').style.background).toBe('var(--ai-color-warning)');
    });
  });

  it('clears every chip via the clear button', () => {
    const onChange = vi.fn();
    render(<Combobox multiple defaultValue={['admin', 'editor']} options={options} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText('Clear selection'));
    expect(onChange).toHaveBeenCalledWith([]);
  });
});

describe('Combobox Component — Form binding', () => {
  const roleSchema = z.object({
    role: z.string().min(1, 'Please choose a role'),
  });

  it('inherits its name from the surrounding FormField and shows its validation error on first submit', async () => {
    const handleSubmit = vi.fn();
    render(
      <Form id="role-form" schema={roleSchema} onSubmit={handleSubmit}>
        <FormField name="role" label="Role">
          <Combobox options={options} />
        </FormField>
        <SubmitButton>Submit</SubmitButton>
      </Form>
    );

    fireEvent.click(screen.getByText('Submit'));

    await waitFor(() => {
      expect(screen.getByText('Please choose a role')).toBeInTheDocument();
    });
    expect(handleSubmit).not.toHaveBeenCalled();
  });

  describe('regression: missing id broke FormField label association and ARIA error state', () => {
    // Same root cause as Select's own fix: Combobox tracked fieldName/
    // formContext already, but never used either for `id` or for
    // isError/aria-invalid/aria-describedby.
    it('gives the input an id matching the surrounding FormField label\'s htmlFor', () => {
      render(
        <FormField name="role" label="Role">
          <Combobox options={options} onChange={vi.fn()} />
        </FormField>
      );

      const input = screen.getByRole('combobox');
      expect(input).toHaveAttribute('id', 'role');
      expect(screen.getByText('Role')).toHaveAttribute('for', 'role');
    });

    it('sets aria-invalid and a resolving aria-describedby once touched and invalid', async () => {
      const handleSubmit = vi.fn();
      render(
        <Form id="role-form-2" schema={roleSchema} onSubmit={handleSubmit}>
          <FormField name="role" label="Role">
            <Combobox options={options} />
          </FormField>
          <SubmitButton>Submit</SubmitButton>
        </Form>
      );

      fireEvent.click(screen.getByText('Submit'));

      await waitFor(() => {
        const input = screen.getByRole('combobox');
        expect(input).toHaveAttribute('aria-invalid', 'true');
        const describedBy = input.getAttribute('aria-describedby');
        expect(describedBy).toBe('role-error');
        expect(document.getElementById(describedBy!)).toHaveTextContent('Please choose a role');
      });
    });
  });

  // "components should integrate seamlessly inside ui group with outer
  // border squaring" -- same jsdom-observable-inline-style convention as
  // UIGroup.test.tsx's own "automatic corner-squaring via context" suite.
  describe('UIGroup awareness', () => {
    it('squares its input wrapper corners as an ambient UIGroup member', () => {
      render(
        <UIGroup>
          <button>Go</button>
          <Combobox options={options} onChange={vi.fn()} aria-label="Role" />
        </UIGroup>
      );
      const wrapper = screen.getByRole('combobox').parentElement!;
      // Last/trailing member -- squares its own leading (left) side only.
      expect(readStyle(wrapper).borderTopLeftRadius).toBe('0px');
      expect(readStyle(wrapper).borderBottomLeftRadius).toBe('0px');
      expect(readStyle(wrapper).borderTopRightRadius).not.toBe('0px');
    });

    it('lets an explicit squareCorners prop win over the automatic UIGroup value', () => {
      render(<Combobox options={options} onChange={vi.fn()} aria-label="Role" squareCorners="all" />);
      const wrapper = screen.getByRole('combobox').parentElement!;
      expect(readStyle(wrapper).borderTopLeftRadius).toBe('0px');
      expect(readStyle(wrapper).borderTopRightRadius).toBe('0px');
    });
  });
});
