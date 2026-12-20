/**
 * The Theme Editor's table (#1308). `SLICE_GROUPS` maps a slice id to its groups; `SLICE_SPECS` has the text and
 * layout `deriveControls` draws them with: per slice id, an entry per row. Key order is display order and a group with
 * no entry is hidden. A new component adds itself to both. Plain data, imported only by the editor.
 */
import { type Derivable } from './deriveControls';
import { accordionGrouped } from '../Accordion/AccordionSlice';
import { alertDialogGrouped } from '../AlertDialog/AlertDialogSlice';
import { appShellGrouped } from '../AppShell/AppShellSlice';
import { avatarGrouped } from '../Avatar/AvatarSlice';
import { breadcrumbGrouped } from '../Breadcrumb/BreadcrumbSlice';
import { cardGrouped } from '../Card/CardSlice';
import { carouselGrouped } from '../Carousel/CarouselSlice';
import { chartGrouped } from '../Chart/ChartSlice';
import { collapsibleGrouped } from '../Collapsible/CollapsibleSlice';
import { commandPaletteGrouped } from '../CommandPalette/CommandPaletteSlice';
import { contextMenuGrouped } from '../ContextMenu/ContextMenuSlice';
import { tableGrouped } from '../DataTable/DataTableSlice';
import { datePickerGrouped } from '../DatePicker/DatePickerSlice';
import { dropdownMenuGrouped } from '../DropdownMenu/DropdownMenuSlice';
import { buttonGrouped } from '../Form/ButtonSlice';
import { comboboxGrouped } from '../Form/ComboboxSlice';
import { fileUploadGrouped } from '../Form/FileUploadSlice';
import { inputGrouped } from '../Form/InputSlice';
import { labelGrouped } from '../Form/LabelSlice';
import { radioGroupGrouped } from '../Form/RadioGroupSlice';
import { selectGrouped } from '../Form/SelectSlice';
import { sliderGrouped } from '../Form/SliderSlice';
import { toggleControlGrouped } from '../Form/ToggleControlSlice';
import { galleryGrouped } from '../Gallery/GallerySlice';
import { hoverCardGrouped } from '../HoverCard/HoverCardSlice';
import { kbdGrouped } from '../Kbd/KbdSlice';
import { drawerGrouped } from '../Overlay/DrawerSlice';
import { modalGrouped } from '../Overlay/ModalSlice';
import { popupGrouped } from '../Overlay/PopupSlice';
import { progressGrouped } from '../Progress/ProgressSlice';
import { ratingGrouped } from '../Rating/RatingSlice';
import { scrollAreaGrouped } from '../ScrollArea/ScrollAreaSlice';
import { separatorGrouped } from '../Separator/SeparatorSlice';
import { sidebarGrouped } from '../Sidebar/SidebarSlice';
import { stepperGrouped } from '../Stepper/StepperSlice';
import { tabGrouped } from '../TabStrip/TabSlice';
import { textGrouped } from '../Text/TextSlice';
import { toastGrouped } from '../Toast/ToastSlice';
import { toggleGrouped } from '../ToggleGroup/ToggleSlice';
import { toolbarGrouped } from '../Toolbar/ToolbarSlice';
import { tooltipGrouped } from '../Tooltip/TooltipSlice';
import { treeGrouped } from '../Tree/TreeSlice';
import { uiGroupGrouped } from '../UIGroup/UIGroupSlice';
import { viewerGrouped } from '../Viewer/ViewerSlice';
import { vuMeterGrouped } from '../VuMeter/VuMeterSlice';
import { animationGrouped } from '../../theme/animation';
import { livingColorGrouped } from '../../theme/livingColor';
import { typographyGrouped } from '../../theme/typography';
import { viewportGrouped } from '../../theme/viewport';

export interface ControlSpec {
  readonly label: string;
  /** Help text of the control. */
  readonly tooltip?: string;
  /** Option label by value; a value without one shows the value itself. A field no group describes offers these values. */
  readonly options?: Readonly<Record<string, string>>;
  /** The group the row draws; the entry's own key when absent. */
  readonly group?: string;
  /** Draws one field of the group's value instead of the whole group; hidden while the value lacks the field. */
  readonly field?: string;
  /** Shows a field the value lacks at its default, editable (`shown`) or not. */
  readonly absent?: 'shown' | 'disabled';
  /** Draws a sum's tag without the fields of its case. */
  readonly tagOnly?: boolean;
  /** Draws a boolean field, or a sum of two tags, as a toggle. */
  readonly widget?: 'switch' | 'checkbox';
  /** The tag that means checked; `true` when absent. */
  readonly on?: string | boolean;
  /** A slider's visible title; the label when absent. */
  readonly title?: string;
  /** A slider's title by the sum's current tag. */
  readonly titles?: Readonly<Record<string, string>>;
  /** A slider's range and step in value units; the range replaces the group's. */
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  /** Slider positions per value unit, for a fractional step. */
  readonly scale?: number;
  /** Suffix of the readout and of the spoken value. */
  readonly unit?: string;
  /** Fixed decimals of the readout. */
  readonly decimals?: number;
  readonly commitOnRelease?: boolean;
  /** The smaller slider heading. */
  readonly compact?: boolean;
}

export type SliceSpec = Readonly<Record<string, ControlSpec>>;

export const SLICE_GROUPS: Readonly<Record<string, Derivable>> = {
  accordion: accordionGrouped,
  alertdialog: alertDialogGrouped,
  animation: animationGrouped,
  appshell: appShellGrouped,
  avatar: avatarGrouped,
  breadcrumb: breadcrumbGrouped,
  button: buttonGrouped,
  card: cardGrouped,
  carousel: carouselGrouped,
  chart: chartGrouped,
  collapsible: collapsibleGrouped,
  combobox: comboboxGrouped,
  commandpalette: commandPaletteGrouped,
  contextmenu: contextMenuGrouped,
  datepicker: datePickerGrouped,
  drawer: drawerGrouped,
  dropdownmenu: dropdownMenuGrouped,
  fileUpload: fileUploadGrouped,
  gallery: galleryGrouped,
  hoverCard: hoverCardGrouped,
  input: inputGrouped,
  kbd: kbdGrouped,
  label: labelGrouped,
  livingColor: livingColorGrouped,
  modal: modalGrouped,
  popup: popupGrouped,
  progress: progressGrouped,
  radiogroup: radioGroupGrouped,
  rating: ratingGrouped,
  scrollArea: scrollAreaGrouped,
  select: selectGrouped,
  separator: separatorGrouped,
  sidebar: sidebarGrouped,
  slider: sliderGrouped,
  stepper: stepperGrouped,
  tab: tabGrouped,
  table: tableGrouped,
  text: textGrouped,
  toast: toastGrouped,
  toggle: toggleGrouped,
  togglecontrol: toggleControlGrouped,
  toolbar: toolbarGrouped,
  tooltip: tooltipGrouped,
  tree: treeGrouped,
  typography: typographyGrouped,
  uigroup: uiGroupGrouped,
  viewer: viewerGrouped,
  viewport: viewportGrouped,
  vumeter: vuMeterGrouped,
};

export const SLICE_SPECS: Readonly<Record<string, SliceSpec>> = {
  accordion: {
    headerPadding: { label: 'Accordion Header Padding' },
    itemGap: { label: 'Inter-Header Item Gap Margin' },
    frame: { label: 'Accordion Item Border', field: 'edge' },
    panel: {
      label: 'Panel Transition & Animation Preset',
      options: { 'slide-fade': 'Slide & Fade Down (Smooth 0.25s)', expand: 'Quick Expand (Snappy 0.2s)', 'scale-fade': 'Scale & Fade (Pop In)', none: 'None (Instant Toggle)' },
    },
  },
  animation: {
    preset: {
      label: 'Transition Physics Preset',
      tooltip: 'Configures global easing curves and transition durations across all components',
      group: 'motion',
      field: 'preset',
      options: {
        smooth: 'Smooth (Standard Easing Curve)',
        spring: 'Spring (Elastic Bouncy Physics)',
        snappy: 'Snappy (Fast Responsive Curves)',
        subtle: 'Subtle (Gentle Slow Fades)',
        none: 'None (Instant 0s Transitions)',
      },
    },
    speed: { label: 'Motion Duration Factor', group: 'motion', field: 'speed', min: 0.5, max: 2, step: 0.25, scale: 100, unit: 'x' },
    crossFade: {
      label: 'Theme Change Cross-Fade',
      tooltip: 'Fades between the old and new theme with a view transition instead of switching at once. Off when motion is reduced or the browser has no view transitions.',
      group: 'motion',
      field: 'crossFade',
      options: { false: 'Off (Instant Swap)', true: 'On (Cross-Fade)' },
    },
  },
  avatar: {
    round: { label: 'Round', group: 'corner', widget: 'switch', on: 'round', tagOnly: true },
    radius: { label: 'Avatar Radius', group: 'corner', field: 'radius', absent: 'shown' },
  },
  drawer: {
    extent: {
      label: 'Drawer Panel Extent',
      tooltip: 'How much of the screen a Drawer panel takes on its own axis; shrinks as the screen grows',
      group: 'size',
      field: 'extent',
      options: { xs: 'xs', sm: 'sm', md: 'md', lg: 'lg', xl: 'xl' },
    },
    fill: { label: 'Fill the screen', group: 'size', field: 'fill', widget: 'checkbox' },
    headerMargin: { label: 'Drawer Header Margin', group: 'header', field: 'margin' },
    header: { label: 'Floating card header', widget: 'switch', tagOnly: true },
    backdrop: { label: 'Backdrop Glassmorphism Blur' },
  },
  livingColor: {
    loop: {
      label: 'Living Color',
      tooltip: 'Enables the ambient color-breathe/glow-pulse loop for elements opted in via .ai-living-accent / .ai-living-glow',
      options: { on: 'On', off: 'Off' },
      tagOnly: true,
    },
    duration: { label: 'Breathe Duration', group: 'loop', field: 'duration', absent: 'disabled', min: 2, max: 20, unit: 's' },
  },
  progress: {
    round: { label: 'Round', group: 'corner', widget: 'switch', on: 'round', tagOnly: true },
    radius: { label: 'Progress Bar Track Radius', group: 'corner', field: 'radius', absent: 'shown' },
  },
  slider: {
    trackHeight: { label: 'Slider Track Height' },
    thumbSize: { label: 'Slider Thumb Size', group: 'thumb', field: 'size' },
    thumb: { label: 'Slider Thumb Shape', options: { round: 'Round', cap: 'Cap (flat fader with centre line)' }, tagOnly: true },
    detents: { label: 'Slider Detents', tooltip: 'Draws a tick at every step when the range has at most 32 steps', options: { off: 'Off', on: 'On' } },
  },
  tab: {
    active: {
      label: 'Tab Group Variant',
      tooltip: 'Configures tab trigger visual styling across all TabStrip components',
      options: {
        pills: 'Pills (Rounded Pill Triggers)',
        underline: 'Underline (Bottom Active Indicator)',
        cards: 'Cards (Folder Tab Header Style)',
        segment: 'Segment (Segmented Control)',
      },
      tagOnly: true,
    },
    size: { label: 'Tab Density & Size' },
    edge: { label: 'Cards Tab Active Border', group: 'active', field: 'edge' },
    panel: {
      label: 'Tab Panel Switch Animation',
      options: { fade: 'Fade In (Smooth Dissolve Transition)', 'scale-fade': 'Scale & Fade (Pop & Scale Transition)', none: 'None (Instant Panel Switching)' },
    },
  },
  typography: {
    fontFamily: {
      label: 'Font Family',
      tooltip: "Sets --ai-font-sans, consumed anywhere a component uses fontFamily: 'inherit' up to :root",
      options: { system: 'System (Inter / system-ui)', serif: 'Serif (Georgia / Times)', monospace: 'Monospace (SF Mono / Consolas)' },
    },
    monoFamily: {
      label: 'Monospace Font',
      tooltip: "Sets --ai-font-mono, read by <Text mono>, <Kbd>, <VuMeter> and font='mono' on <Input>/<Textarea>",
      options: { system: 'System (ui-monospace / SF Mono)', cascadia: 'Cascadia Code', fira: 'Fira Code', courier: 'Courier New' },
    },
    masterFontSize: { label: 'Master Font Size', title: 'Master Font Size (rem Base)', min: 12, max: 24, unit: 'px', commitOnRelease: true, compact: true },
    baseLineHeight: { label: 'Line Height', title: 'Line Height (Text Density)', min: 1.2, max: 2, step: 0.1, decimals: 1, commitOnRelease: true, compact: true },
  },
  viewport: {
    inset: {
      label: 'Viewport Insets',
      tooltip: "Keeps overlays and popups out of an app's own title bar or the device safe areas",
      options: { auto: 'Auto (Title Bar Overlay & Safe Areas)', manual: 'Manual (Set Each Edge)', none: 'None (Full Window)' },
      tagOnly: true,
    },
    top: { label: 'Viewport top inset', title: 'Top Inset', titles: { auto: 'Top Inset (minimum)' }, group: 'inset', field: 'top', min: 0, max: 6, step: 0.25, scale: 4, unit: 'rem' },
    right: { label: 'Viewport right inset', title: 'Right Inset', titles: { auto: 'Right Inset (minimum)' }, group: 'inset', field: 'right', min: 0, max: 6, step: 0.25, scale: 4, unit: 'rem' },
    bottom: { label: 'Viewport bottom inset', title: 'Bottom Inset', titles: { auto: 'Bottom Inset (minimum)' }, group: 'inset', field: 'bottom', min: 0, max: 6, step: 0.25, scale: 4, unit: 'rem' },
    left: { label: 'Viewport left inset', title: 'Left Inset', titles: { auto: 'Left Inset (minimum)' }, group: 'inset', field: 'left', min: 0, max: 6, step: 0.25, scale: 4, unit: 'rem' },
  },
  vumeter: {
    thickness: { label: 'Meter Thickness', step: 0.25, unit: 'x' },
  },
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
