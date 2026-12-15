// The first-paint sheet (#1303): every component rule that changes what an
// element in server HTML looks like before any interaction. ThemeProvider
// renders it, so it is in the first response; each component's other rules stay
// with the component. The text lives in a module beside its component.
import { ACCORDION_FIRST_PAINT_CSS } from '../components/Accordion/accordionFirstPaint';
import { COLLAPSIBLE_FIRST_PAINT_CSS } from '../components/Collapsible/collapsibleFirstPaint';
import { COMBOBOX_FIRST_PAINT_CSS } from '../components/Form/comboboxFirstPaint';
import { CONTENT_GROW_FIRST_PAINT_CSS } from '../components/Layout/contentFirstPaint';
import { SCROLLAREA_FIRST_PAINT_CSS } from '../components/ScrollArea/scrollAreaFirstPaint';
import { SPLITTER_FIRST_PAINT_CSS } from '../components/Splitter/splitterFirstPaint';
import { UIGROUP_FIRST_PAINT_CSS } from '../components/UIGroup/uiGroupFirstPaint';
import { INSET_FIRST_PAINT_CSS } from './insetFirstPaint';
import { RULE_VARIABLES_CSS } from './ruleReads';

/** The id of the first-paint sheet `ThemeProvider` renders. */
export const TOOLCRIB_FIRST_PAINT_STYLE_ID = 'toolcrib-first-paint-styles';

export const TOOLCRIB_FIRST_PAINT_CSS = /* @__PURE__ */ [
  RULE_VARIABLES_CSS,
  UIGROUP_FIRST_PAINT_CSS,
  CONTENT_GROW_FIRST_PAINT_CSS,
  SPLITTER_FIRST_PAINT_CSS,
  ACCORDION_FIRST_PAINT_CSS,
  COLLAPSIBLE_FIRST_PAINT_CSS,
  COMBOBOX_FIRST_PAINT_CSS,
  SCROLLAREA_FIRST_PAINT_CSS,
  INSET_FIRST_PAINT_CSS,
].join('\n');
