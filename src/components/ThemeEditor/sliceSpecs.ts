/**
 * The Theme Editor's text and layout for the slices `deriveControls` draws (#1308): per slice id, an entry per shown
 * group. Key order is display order and a group with no key is hidden. Plain data, imported only by the editor.
 */
export interface ControlSpec {
  readonly label: string;
  /** Help text of the control. */
  readonly tooltip?: string;
  /** Option label by value; a value without one shows the value itself. */
  readonly options?: Readonly<Record<string, string>>;
}

export type SliceSpec = Readonly<Record<string, ControlSpec>>;

export const SLICE_SPECS: Readonly<Record<string, SliceSpec>> = {
  alertdialog: {
    backdrop: { label: 'Alert Dialog Backdrop Blur' },
    overlay: { label: 'Alert Dialog Overlay Darkness' },
  },
  appshell: {
    density: { label: 'App Shell Header & Main Density', tooltip: 'Since AppShell is meant to render once, this mostly exists for consistency with other components' },
  },
  collapsible: {
    padding: { label: 'Collapsible Header & Content Padding' },
  },
  datepicker: {
    cell: { label: 'Date Picker Grid Cell Size' },
  },
  chart: {
    grid: { label: 'Chart Gridlines', options: { visible: 'Visible', hidden: 'Hidden' } },
    tooltip: { label: 'Chart Tooltip Shadow' },
    hover: { label: 'Chart Hover Emphasis', tooltip: 'How strongly a bar or slice lifts (brightness + ring width) on hover/focus' },
  },
  carousel: {
    arrow: { label: 'Carousel Arrow Size' },
    dot: { label: 'Carousel Dot Size' },
    dotActive: { label: 'Carousel Active Dot Colour', options: { primary: 'Primary', secondary: 'Secondary', success: 'Success', info: 'Info' } },
    gap: { label: 'Carousel Slide Gap' },
  },
  table: {
    density: { label: 'Table Cell Density', tooltip: 'Configures padding and row height across all Data Table instances' },
    rowLines: { label: 'Row Lines' },
    columnLines: { label: 'Column Lines' },
  },
  card: {
    spacing: { label: 'Card Padding' },
    headerPaint: { label: 'Card Header Fill', tooltip: "The header's background across all Card components, independent of its bottom line", options: { none: 'None (Card Surface)', tone: 'Subtle Tint' } },
    headerEdge: { label: 'Card Header Line' },
  },
  commandpalette: {
    item: { label: 'Command Palette Item Density' },
    list: { label: 'Command Palette Max List Height', tooltip: 'How tall the scrollable item list can grow before it scrolls internally' },
  },
  breadcrumb: {
    gap: { label: 'Breadcrumb Item Gap' },
  },
  dropdownmenu: {
    shadow: { label: 'Dropdown Menu Shadow Depth' },
    item: { label: 'Dropdown Menu Item Density' },
  },
  contextmenu: {
    shadow: { label: 'Context Menu Shadow Depth' },
    item: { label: 'Context Menu Item Density' },
  },
  hoverCard: {
    shadow: { label: 'Hover Card Shadow Depth' },
    border: { label: 'Hover Card Border Style' },
  },
  scrollArea: {
    thumb: { label: 'Scrollbar Width' },
    fade: { label: 'Edge Fade' },
  },
  rating: {
    iconSize: { label: 'Rating Icon Size' },
    gap: { label: 'Rating Icon Gap' },
  },
  sidebar: {
    itemGap: { label: 'Sidebar Nav Item Spacing' },
  },
  separator: {
    thickness: { label: 'Separator Thickness' },
  },
  text: {
    scale: { label: 'Text Size Ramp', tooltip: 'Scales every <Text> size step together, relative to the master font size' },
  },
  kbd: {
    bottomEdge: { label: 'Keyboard Key Appearance', options: { raised: 'Raised (0.125rem bottom edge)', flat: 'Flat (even hairline)' } },
  },
  gallery: {
    thumbnail: { label: 'Gallery Thumbnail Aspect Ratio', options: { square: 'Square (1:1)', landscape: 'Landscape (16:9)', portrait: 'Portrait (3:4)', auto: 'Auto (Natural Image Ratio)' } },
  },
  popup: {
    shadow: { label: 'Popup Shadow Depth' },
    border: { label: 'Popup Border Style' },
  },
  button: {
    weight: { label: 'Button Font Weight', options: { normal: 'Normal (500)', semibold: 'Semibold (600)', bold: 'Bold (700)' } },
    iconGap: { label: 'Button Icon Gap' },
  },
  stepper: {
    size: { label: 'Stepper Indicator Size' },
    transition: { label: 'Step Transition', options: { slide: 'Slide (direction of travel)', fade: 'Fade', none: 'None' } },
  },
  modal: {
    backdrop: { label: 'Modal Backdrop Blur' },
    overlay: { label: 'Modal Overlay Darkness' },
    recede: { label: 'Recede Behind a Nested Dialog' },
  },
  combobox: {
    padding: { label: 'Combobox Padding' },
    item: { label: 'Combobox Item Density' },
  },
  toast: {
    shadow: { label: 'Toast Shadow Depth' },
    accent: { label: 'Toast Accent Style', options: { stripe: 'Stripe (0.3125rem Accent Bar)', 'border-only': 'Border Only (No Accent Bar)' } },
  },
  toggle: {
    padding: { label: 'Toggle & Toggle Group Padding' },
  },
  fileUpload: {
    density: { label: 'File Upload Dropzone Density' },
  },
  input: {
    padding: { label: 'Input & Textarea Padding' },
    borderWidth: { label: 'Input & Textarea Border Width' },
  },
  toolbar: {
    slotGap: { label: 'Toolbar Slot Gap' },
  },
  radiogroup: {
    gap: { label: 'Radio Group Gap' },
    dotSize: { label: 'Radio Dot Size' },
  },
  label: {
    weight: { label: 'Label Font Weight', options: { normal: 'Normal (400)', medium: 'Medium (500)', semibold: 'Semibold (600)', bold: 'Bold (700)' } },
    gap: { label: 'Label Gap', tooltip: "Space between the label's own content and the control it wraps (e.g. Checkbox/Switch)" },
  },
  select: {
    padding: { label: 'Select Trigger Padding' },
    item: { label: 'Select Item Density' },
  },
  togglecontrol: {
    size: { label: 'Checkbox & Switch Size' },
  },
  viewer: {
    navButtonSize: { label: 'Viewer Nav Button Size' },
    captionStyle: { label: 'Viewer Caption Style', tooltip: "'Contrast' adds a dark bar + light text, for viewers hosted over busy/light media", options: { plain: 'Plain (Flush With Surface)', contrast: 'Contrast (Dark Bar + Light Text)' } },
  },
  uigroup: {
    overlap: { label: 'UIGroup Border Overlap', tooltip: 'Global only — this shared, singleton stylesheet has no per-instance scoping to override' },
  },
  tree: {
    indent: { label: 'Tree Indent' },
    itemGap: { label: 'Tree Row Gap' },
  },
  tooltip: {
    theme: { label: 'Tooltip Colour Theme', options: { dark: 'Dark (Default)', light: 'Light (Surface Colour)', accent: 'Accent (Harmony Accent Colour)' } },
    size: { label: 'Tooltip Size' },
  },
};
