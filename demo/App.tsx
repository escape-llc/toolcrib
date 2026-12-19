import React, { useState, useEffect, useRef, useCallback, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { z } from 'zod';
import { CalendarDate, Time, today, getLocalTimeZone } from '@internationalized/date';
import toolcribIcon from './toolcrib-256x256.png';
import { Catalog, CATALOG_COMPONENT_NAMES, entryHref, type EntryDemo, type SystemArea } from './Catalog';
import { serverRowsSource, serverColumns } from './serverRows';
import { useHashRoute, navigateHash, routeHref, type Route } from './hashRoute';
import { EventLogProvider, EventLogExportButton, EventLogClearButton, EventLogList } from './EventLog';
import {
  useTheme,
  ThemeProvider,
  ThemeEditor,
  Card,
  CardSimple,
  Form,
  FormField,
  FormError,
  useOptionalFormContext,
  Input,
  Checkbox,
  Switch,
  Textarea,
  Button,
  SubmitButton,
  RadioGroup,
  Popup,
  Drawer,
  Modal,
  useToastActions,
  DataTable,
  type Column,
  type CellContext,
  TabStrip,
  UIGroup,
  Splitter,
  Tooltip,
  TooltipGroup,
  Accordion,
  DropdownMenu,
  Select,
  Slider,
  RangeSlider,
  Toolbar,
  VStack,
  HStack,
  Grid,
  Content,
  Block,
  AppShell,
  StyleDomainProvider,
  aiBus,
  useAIEvent,
  AlertDialog,
  Alert,
  Progress,
  Meter,
  VuMeter,
  Fieldset,
  Separator,
  Avatar,
  Toggle,
  ToggleGroup,
  ContextMenu,
  Collapsible,
  AIErrorBoundary,
  DeferredContent,
  VisuallyHidden,
  AccessibleIcon,
  Label,
  ScrollArea,
  HoverCard,
  AspectRatio,
  Combobox,
  Listbox,
  type ListboxOptionData,
  FileUpload,
  Pagination,
  Badge,
  Link,
  EmptyState,
  Skeleton,
  Spinner,
  Tree,
  type TreeItemData,
  Rating,
  Sidebar,
  type SidebarItemData,
  Stepper,
  type StepperStepData,
  DatePicker,
  DateRangePicker,
  RangeCalendar,
  Calendar,
  TimeField,
  Breadcrumb,
  CommandPalette,
  type CommandPaletteItemData,
  Carousel,
  type CarouselSlideItem,
  Filmstrip,
  type FilmstripItem,
  Gallery,
  type GalleryItem,
  BarChart,
  LineChart,
  PieChart,
  Sparkline,
  Stat,
  Heatmap,
  ScaleLegend,
  useAdaptiveSize,
  SPLITTER_HANDLE_SIZE_REM,
  fontDegrees,
  RouterAdapterProvider,
  useRouterBridge,
  type RouterAdapter,
  Text,
  Kbd,
  CopyButton,
  NumberField,
  CheckboxGroup,
  OTPField,
  setTo,
} from '#toolcrib';
import {
  Command,
  RefreshCw,
  Pencil,
  Trash2,
  Download,
  Search,
  Rocket,
  ArrowRight,
  Settings,
  Zap,
  Star,
  CheckCircle2,
  AlertTriangle,
  Info,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Pause,
} from 'lucide-react';

// Ambient, erased at compile time (`declare const` emits zero runtime
// code) -- deliberately local to this file, not demo/vite-env.d.ts, and
// deliberately `| undefined` rather than plain `string`. Both choices
// exist for the same reason: cli/integration-test/run-nextjs-fixture.mjs
// copies this file RAW into a real Next.js project to smoke-test it there
// (see that script's own comment) -- vite-env.d.ts never travels with it,
// and neither does vite.config.ts's `define` (which is what actually
// replaces the bare `__COMMIT_HASH__` token below with a real string
// literal during the real Vite build/dev of this demo). A local ambient
// declaration keeps that Next.js copy's own, unrelated tsc run compiling
// cleanly regardless; the `typeof ... !== 'undefined'` guard on the one
// real reference below (rather than referencing __COMMIT_HASH__ directly)
// keeps it safe at RUNTIME too, in that same environment where nothing
// ever replaces the token: `typeof` on a genuinely undeclared identifier
// is the one JS construct guaranteed never to throw a ReferenceError,
// unlike touching the bare identifier itself would.
declare const __COMMIT_HASH__: string | undefined;
const commitHash = typeof __COMMIT_HASH__ !== 'undefined' ? __COMMIT_HASH__ : undefined;

// Named so the "collapse event log" toolbar button (in the AppShell.Main
// render below) can target this specific Splitter's `id` over aiBus,
// without hardcoding the same magic numbers/string in two places.
const MAIN_SPLITTER_ID = 'main-demo-splitter';
const MAIN_SPLITTER_INITIAL_SPLIT = 70;

// The demo's router, plugged into toolcrib's router seam: aiBus.navigate(to)
// -> useRouterBridge() -> this adapter -> the URL hash (demo/hashRoute.ts).
// A real app passes React Router's or Next's navigate here instead.
const HASH_ROUTER: RouterAdapter = { navigate: navigateHash };

// The Catalog's richest demos, highlighted on its shadow board so they
// aren't lost among 71 alphabetical tiles. Component name -> why it's worth
// opening (the tile's tooltip and screen-reader text).
const FEATURED_DEMOS: Record<string, string> = {
  Form: 'a full Zod-validated profile form',
  DataTable: 'sorting, filtering, pinning, resizing and CSV export on 250 rows',
  CommandPalette: 'the Cmd/Ctrl+K launcher',
  Combobox: 'async search and multi-select chips',
};

function HashRouterBridge() {
  useRouterBridge();
  return null;
}
// Small enough that the Collapse button (below) actually reads as
// "collapsed to the toolbar," not just "smaller" -- 15% of a typical
// viewport height left a visibly scrollable slice of the event log still
// showing beneath its own toolbar (reported directly, from a real
// screenshot). Also gates manual drag/keyboard resizing of *either*
// panel via Splitter's own minSize floor, not just this collapse target
// -- a deliberate reuse, not an accidental side effect: there's no
// reason a user dragging the handle by hand should stop earlier than the
// button does.
const MAIN_SPLITTER_MIN_SIZE = 5;

// A small, separate Acme Analytics roster for the standalone <Listbox>
// demo below — deliberately not sliced from the 250-row `dummyUsers`
// dataset, since it needs its own department labels ("Design",
// "Engineering", "Product") for the render slot to split on, not
// dummyUsers' Admin/Editor/Viewer access-role shape. label carries " — "
// so the render slot can split it into a two-line name/role display,
// while label itself stays the plain string the filter matches against.
const TEAM_MEMBERS: ListboxOptionData[] = [
  { label: 'Ava Chen — Design', value: 'ava' },
  { label: 'Marcus Lee — Engineering', value: 'marcus' },
  { label: 'Priya Patel — Product', value: 'priya' },
  { label: 'Sam Rivera — Engineering', value: 'sam' },
  { label: 'Jordan Kim — Design', value: 'jordan' },
].map(opt => ({
  ...opt,
  render: (o: ListboxOptionData) => {
    const [name, role] = o.label.split(' — ');
    return (
      <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.3 }}>
        <Text as="span" weight="semibold">{name}</Text>
        <Text as="span" size="xs" tone="secondary">{role}</Text>
      </div>
    );
  },
}));

const TABLE_COLUMN_OPTIONS = [
  { label: 'Name', value: 'name' },
  { label: 'Email', value: 'email' },
  { label: 'Role', value: 'role' },
  { label: 'Status', value: 'status' },
  { label: 'Actions', value: 'actions' },
];

const COUNTRY_OPTIONS = [
  { label: 'United States', value: 'us' },
  { label: 'United Kingdom', value: 'uk' },
  { label: 'Canada', value: 'ca' },
  { label: 'Germany', value: 'de' },
  { label: 'France', value: 'fr' },
  { label: 'Japan', value: 'jp' },
  { label: 'Australia', value: 'au' },
  { label: 'Brazil', value: 'br' },
];

// Zod validation schema for Demo Form
const userProfileSchema = z.object({
  username: z.string().min(3, 'Username must be at least 3 characters'),
  email: z.string().email('Please enter a valid email address'),
  country: z.string().min(1, 'Please choose a country'),
  role: z.enum(['admin', 'editor', 'viewer'], { error: 'Role is required' }),
  contactPref: z.enum(['email', 'sms', 'phone'], { error: 'Select a contact preference' }),
  startDate: z.instanceof(CalendarDate, { message: 'Please select a start date' }),
  notifications: z.boolean(),
  agreeTerms: z.boolean().refine(val => val === true, 'You must accept the terms'),
  bio: z.string().max(200, 'Bio cannot exceed 200 characters').optional(),
});

interface DemoUser {
  id: number;
  name: string;
  email: string;
  role: string;
  status: 'Active' | 'Pending' | 'Inactive';
  score: number;
}

// A real function component, not an inline arrow assigned to editEditor
// -- react-hooks/rules-of-hooks requires a Hook be called from something
// matching its own component/Hook naming heuristic, and a plain arrow
// function property doesn't. Composed directly (no <FormField>) matching
// EditCoGrid.tsx's own CompactField -- FormField's fixed marginBottom/gap
// read as real wasted space in the co-grid's compact rows, and clipped
// the focus ring when an earlier version tried to cancel that margin via
// an `overflow: hidden` wrapper instead (direct feedback on both). No
// FieldContext.Provider -- Select accepts `name` directly (Select.tsx
// destructures its own `name: propName`). Select computes its own
// aria-invalid/aria-describedby directly from FormContext (Select.tsx),
// so nothing accessibility-relevant is lost by not rendering a
// <FormField> here either -- id="status-error" matches exactly what
// Select itself already points aria-describedby at.
function StatusEditEditor(_context: CellContext<DemoUser>) {
  const formContext = useOptionalFormContext();
  const error = formContext?.touched.status ? formContext.errors.status : undefined;
  return (
    <>
      <VisuallyHidden>
        <Label htmlFor="status">Status</Label>
      </VisuallyHidden>
      <Select name="status" size="sm" options={[{ label: 'Active', value: 'Active' }, { label: 'Pending', value: 'Pending' }, { label: 'Inactive', value: 'Inactive' }]} />
      <div
        id="status-error"
        style={{
          fontSize: '0.6875rem',
          lineHeight: '0.875rem',
          height: '0.875rem',
          marginTop: '0.125rem',
          color: error ? 'var(--ai-color-error, #ef4444)' : 'transparent',
          overflow: 'hidden',
          whiteSpace: 'nowrap',
          textOverflow: 'ellipsis',
        }}
      >
        {error || ' '}
      </div>
    </>
  );
}

// Backs the DataTable demo and the Combobox async search demo -- one
// fictional company, "Acme Analytics" (the same name the analytics dashboard kit's
// own dashboard already uses), rather than two disconnected sets of
// anonymous placeholder data.
const dummyUsers: DemoUser[] = Array.from({ length: 250 }, (_, i) => ({
  id: i + 1,
  name: `User ${i + 1}`,
  email: `user${i + 1}@acmeanalytics.io`,
  role: i % 3 === 0 ? 'Admin' : i % 2 === 0 ? 'Editor' : 'Viewer',
  status: i % 4 === 0 ? 'Pending' : i % 5 === 0 ? 'Inactive' : 'Active',
  score: Math.floor(Math.random() * 100),
}));

// --- Media demo assets ------------------------------------------------------
// Self-contained, inline SVG data URIs rather than an external image host —
// same "isolated, no network dependency" philosophy as the wireframe gallery
// below, just for photo-shaped content instead of layout structure.
function demoImage(bg: string, label: string, w = 480, h = 320): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${bg}"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="${Math.round(h / 8)}" fill="rgba(255,255,255,0.9)">${label}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const MEDIA_PALETTE = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#0ea5e9', '#ec4899', '#6b7280'];

const GALLERY_ITEMS: GalleryItem[] = Array.from({ length: 8 }, (_, i) => ({
  id: `photo-${i + 1}`,
  thumbnailSrc: demoImage(MEDIA_PALETTE[i % MEDIA_PALETTE.length], `#${i + 1}`, 300, 300),
  fullSrc: demoImage(MEDIA_PALETTE[i % MEDIA_PALETTE.length], `Photo #${i + 1}`, 1200, 800),
  alt: `Demo photo ${i + 1}`,
  caption: `Demo photo ${i + 1} of ${8} — a placeholder image generated inline, not fetched from anywhere.`,
}));

const CAROUSEL_SLIDES: CarouselSlideItem[] = ['Welcome', 'Features', 'Pricing', 'Get Started'].map((label, i) => ({
  id: `slide-${i}`,
  content: (
    <div
      style={{
        aspectRatio: '16 / 7',
        borderRadius: 'var(--ai-radius-md, 0.375rem)',
        background: MEDIA_PALETTE[i % MEDIA_PALETTE.length],
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        // Stand-in photo content (MEDIA_PALETTE), not UI chrome: fixed on purpose.
        // eslint-disable-next-line toolcrib-internal/no-literal-style-values
        color: '#fff',
        fontSize: '1.25rem',
        fontWeight: 'var(--ai-font-weight-bold)',
      }}
    >
      {label}
    </div>
  ),
}));

const FILMSTRIP_ITEMS: FilmstripItem[] = Array.from({ length: 10 }, (_, i) => ({
  id: `frame-${i + 1}`,
  label: `Frame ${i + 1}`,
  content: (
    <img
      src={demoImage(MEDIA_PALETTE[i % MEDIA_PALETTE.length], String(i + 1), 100, 100)}
      alt=""
      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
    />
  ),
}));

// --- Navigation demo data ----------------------------------------------------
const TREE_ITEMS: TreeItemData[] = [
  {
    id: 'src',
    label: '📁 src',
    children: [
      {
        id: 'components',
        label: '📁 components',
        children: [
          { id: 'card-tsx', label: '📄 Card.tsx' },
          { id: 'button-tsx', label: '📄 Button.tsx' },
          { id: 'tree-tsx', label: '📄 Tree.tsx' },
        ],
      },
      {
        id: 'theme',
        label: '📁 theme',
        children: [
          { id: 'theme-context-tsx', label: '📄 themeContext.tsx' },
          { id: 'harmonies-ts', label: '📄 harmonies.ts' },
        ],
      },
      { id: 'index-ts', label: '📄 index.ts' },
    ],
  },
  {
    id: 'demo',
    label: '📁 demo',
    children: [{ id: 'app-tsx', label: '📄 App.tsx' }],
  },
  { id: 'package-json', label: '📄 package.json' },
  { id: 'readme-md', label: '📄 README.md', disabled: true },
];

const SIDEBAR_ITEMS: SidebarItemData[] = [
  { id: 'dashboard', label: 'Dashboard', icon: '🏠' },
  { id: 'projects', label: 'Projects', icon: '📁' },
  { id: 'team', label: 'Team', icon: '👥' },
  { id: 'reports', label: 'Reports', icon: '📊' },
  { id: 'settings', label: 'Settings', icon: '⚙️', disabled: true },
];

// Single source of truth for the main-demo pages' labels -- both the
// TabStrip head row and the CommandPalette's "Go to" commands read it.
// `plainLabel` strips the leading emoji for contexts (the command
// palette's own list rows) that already render an icon column of their
// own. Issue #624 consolidated the ten per-topic component tabs into the
// single Catalog page, and renamed the Wireframe Gallery to Kits.
const TAB_DEFS: Record<string, { label: string; plainLabel: string }> = {
  overview: { label: '🚀 Overview & Architecture', plainLabel: 'Overview & Architecture' },
  catalog: { label: '🧰 Catalog', plainLabel: 'Catalog' },
  kits: { label: '📦 Kits', plainLabel: 'Kits' },
};

// The <AppShell.Sidebar> nav rail. Every group is a single page now; the
// per-group <TabStrip> below stays mounted (hidden) for its tab:changed
// broadcast -- see its own comment in the render.
const NAV_GROUPS: { id: string; label: string; icon: string; tabIds: string[] }[] = [
  { id: 'overview', label: 'Overview', icon: '🚀', tabIds: ['overview'] },
  { id: 'catalog', label: 'Catalog', icon: '🧰', tabIds: ['catalog'] },
  { id: 'kits', label: 'Kits', icon: '📦', tabIds: ['kits'] },
];

const STEPPER_STEPS: StepperStepData[] = [
  {
    id: 'account',
    label: 'Account',
    content: (
      <Text>
        Step 1 of 3 — plain content, no <code>formId</code>. Forward navigation here is never blocked.
      </Text>
    ),
  },
  {
    id: 'profile',
    label: 'Profile',
    formId: 'stepper-profile-form',
    content: (
      <VStack gap="sm">
        <Text>
          Step 2 of 3 — this step sets <code>formId="stepper-profile-form"</code>. The "Confirm" step stays
          unreachable until the form below reports <code>isValid: true</code> at least once (type a display name
          of 3+ characters).
        </Text>
        <Form id="stepper-profile-form" schema={z.object({ displayName: z.string().min(3, 'At least 3 characters') })} initialValues={{ displayName: '' }} onSubmit={() => {}}>
          <FormField name="displayName" label="Display Name">
            <Input placeholder="e.g. Jane Doe" />
          </FormField>
        </Form>
      </VStack>
    ),
  },
  {
    id: 'confirm',
    label: 'Confirm',
    content: <Text>Step 3 of 3 — reachable only once the Profile step's form is valid.</Text>,
  },
];

// --- Layout Wireframe Gallery ---------------------------------------------
// Each wireframe below is a self-contained HTML document rendered via
// iframe `srcDoc`, deliberately isolated from the parent page's own CSS and
// from the live HSV theme — a wireframe's whole point is structure over
// finish, so these use a fixed flat palette rather than reading
// `:root`'s theme variables. The region colors are consistent across every
// wireframe (see the legend rendered above the gallery) so a viewer can
// visually parse "this box plays this role" the moment they recognize the
// color, without re-reading each one from scratch.
const LOREM_SHORT =
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.';
const LOREM_TINY = 'Lorem ipsum dolor sit amet consectetur.';

const WIREFRAME_STYLE = `
  * { box-sizing: border-box; }
  html, body { height: 100%; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f3f4f6; color: #111827; overflow: hidden; }
  .region { display: flex; align-items: center; }
  .chrome { color: #fff; font-size: 11px; font-weight: 700; letter-spacing: 0.03em; text-transform: uppercase; }
  .header { background: #3b82f6; padding: 0 14px; height: 34px; flex-shrink: 0; justify-content: space-between; }
  .sidebar { background: #8b5cf6; flex-direction: column; align-items: stretch; padding: 10px 0; gap: 3px; flex-shrink: 0; }
  .sidebar .nav-item { color: #fff; font-size: 11px; padding: 6px 14px; opacity: 0.8; }
  .sidebar .nav-item.active { opacity: 1; background: rgba(255,255,255,0.2); font-weight: 700; }
  .aside { background: #f59e0b; flex-direction: column; align-items: stretch; padding: 10px 12px; gap: 6px; flex-shrink: 0; }
  .footer { background: #6b7280; padding: 0 14px; height: 26px; flex-shrink: 0; }
  .content { background: #ffffff; border-left: 3px solid #10b981; padding: 12px 14px; overflow: hidden; min-width: 0; min-height: 0; }
  .content-label { color: #10b981; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 6px; }
  .content p { margin: 0 0 6px; font-size: 11px; line-height: 1.5; color: #4b5563; }
  .bar { height: 8px; border-radius: 3px; background: rgba(255,255,255,0.5); }
  .card { background: #fff; border: 1px solid #e5e7eb; border-radius: 6px; padding: 8px; min-width: 0; }
  .card .top { height: 4px; border-radius: 2px; margin-bottom: 6px; }
  .card p { margin: 0; font-size: 9.5px; line-height: 1.4; color: #6b7280; }
  .grid { display: grid; gap: 8px; }
`;

function wireframeDoc(bodyHtml: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${WIREFRAME_STYLE}</style></head><body>${bodyHtml}</body></html>`;
}

interface WireframeDef {
  title: string;
  components: string;
  /** Static tiles (the default): a self-contained HTML document rendered via iframe `srcDoc`. */
  srcDoc?: string;
  /**
   * Live tiles: real Toolcrib components, portaled into the iframe's own
   * document (see `<LiveIframe>`) so they're genuinely interactive —
   * draggable `<Splitter>` handles, real `<TabStrip>` tab switching —
   * rather than a flat CSS approximation. Reserved for the couple of
   * layouts (like a Splitter-heavy IDE workbench) where "can you actually
   * drag it" is the point; the rest stay static since there's nothing in
   * them to interact with.
   */
  content?: ReactNode;
}

/**
 * Mounts `children` into a *different* Document — the iframe's own, via
 * `ReactDOM.createPortal` — so real Toolcrib components (not a flat HTML/
 * CSS approximation) can render and behave normally inside a gallery tile:
 * a real `<Splitter>` handle actually drags, a real `<TabStrip>` actually
 * switches panels.
 *
 * Two things a portal into an iframe needs that a same-document portal
 * doesn't:
 *  1. The iframe's document starts with no stylesheets of its own — clone
 *     every `<style>`/`<link rel="stylesheet">` from the outer document's
 *     `<head>` into it once the iframe loads, so the portaled content gets
 *     the same base CSS (resets, keyframes) as the rest of the app.
 *  2. Its own `<ThemeProvider targetDocument={mountDoc}>`, not a shared
 *     one — with `targetDocument` the provider writes its sheets into that
 *     document's `<head>`, by id, so it takes over the cloned copies of the
 *     outer provider's sheets, and components below it put their own sheets
 *     there too. See themeContext.tsx's own comment on why the prop exists.
 */
const LiveIframe: React.FC<{ title: string; height: string; children: ReactNode }> = ({ title, height, children }) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [mountDoc, setMountDoc] = useState<Document | null>(null);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    const setup = () => {
      const doc = iframe.contentDocument;
      if (!doc) return;
      document.querySelectorAll('style, link[rel="stylesheet"]').forEach(node => {
        doc.head.appendChild(node.cloneNode(true));
      });
      doc.body.style.margin = '0';
      setMountDoc(doc);
    };

    if (iframe.contentDocument?.readyState === 'complete') {
      setup();
    } else {
      iframe.addEventListener('load', setup);
    }
    return () => iframe.removeEventListener('load', setup);
  }, []);

  return (
    <>
      <iframe
        ref={iframeRef}
        title={title}
        style={{
          width: '100%',
          height,
          border: '0.0625rem solid var(--ai-color-border, #e5e7eb)',
          borderRadius: 'var(--ai-radius-md, 0.375rem)',
          display: 'block',
        }}
      />
      {mountDoc &&
        createPortal(
          <ThemeProvider targetDocument={mountDoc}>
            <div style={{ height: '100vh', boxSizing: 'border-box' }}>{children}</div>
          </ThemeProvider>,
          mountDoc.body
        )}
    </>
  );
};

const WIREFRAMES: WireframeDef[] = [
  {
    title: 'App Shell',
    components: '<AppShell>',
    srcDoc: wireframeDoc(`
      <div style="display:flex;flex-direction:column;height:100vh;">
        <div class="header region chrome"><span>Header</span></div>
        <div class="content" style="flex:1;">
          <div class="content-label">Main</div>
          <p>${LOREM_SHORT}</p>
          <p>${LOREM_TINY}</p>
        </div>
      </div>
    `),
  },
  {
    title: 'Dashboard',
    components: '<AppShell> + <Splitter> + <Grid>',
    srcDoc: wireframeDoc(`
      <div style="display:flex;flex-direction:column;height:100vh;">
        <div class="header region chrome"><span>Header</span></div>
        <div style="display:flex;flex:1;min-height:0;">
          <div class="sidebar" style="width:110px;">
            <div class="nav-item active">Overview</div>
            <div class="nav-item">Analytics</div>
            <div class="nav-item">Settings</div>
          </div>
          <div class="content" style="flex:1;">
            <div class="content-label">Main</div>
            <div class="grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:8px;">
              <div class="card"><div class="top" style="background:#3b82f6"></div><p>${LOREM_TINY}</p></div>
              <div class="card"><div class="top" style="background:#8b5cf6"></div><p>${LOREM_TINY}</p></div>
              <div class="card"><div class="top" style="background:#f59e0b"></div><p>${LOREM_TINY}</p></div>
            </div>
            <p>${LOREM_SHORT}</p>
          </div>
        </div>
      </div>
    `),
  },
  {
    title: 'Holy Grail',
    components: '<AppShell> + nested <Splitter> + <Content>',
    srcDoc: wireframeDoc(`
      <div style="display:flex;flex-direction:column;height:100vh;">
        <div class="header region chrome"><span>Header</span></div>
        <div style="display:flex;flex:1;min-height:0;">
          <div class="sidebar" style="width:80px;">
            <div class="nav-item active">Nav 1</div>
            <div class="nav-item">Nav 2</div>
          </div>
          <div class="content" style="flex:1;">
            <div class="content-label">Main</div>
            <p>${LOREM_SHORT}</p>
          </div>
          <div class="aside" style="width:90px;">
            <div class="chrome">Aside</div>
            <div class="bar"></div>
            <div class="bar" style="width:70%"></div>
          </div>
        </div>
        <div class="footer region chrome"><span>Footer</span></div>
      </div>
    `),
  },
  {
    title: 'Master-Detail',
    components: '<Splitter> + <UIGroup>',
    srcDoc: wireframeDoc(`
      <div style="display:flex;height:100vh;">
        <div class="sidebar" style="width:120px;">
          <div class="nav-item active">Item 1</div>
          <div class="nav-item">Item 2</div>
          <div class="nav-item">Item 3</div>
          <div class="nav-item">Item 4</div>
        </div>
        <div class="content" style="flex:1;">
          <div class="content-label">Detail</div>
          <p>${LOREM_SHORT}</p>
          <p>${LOREM_TINY}</p>
          <div style="display:flex;gap:6px;margin-top:8px;">
            <div style="background:#3b82f6;color:#fff;font-size:10px;padding:5px 10px;border-radius:4px;">Save</div>
            <div style="border:1px solid #d1d5db;color:#6b7280;font-size:10px;padding:5px 10px;border-radius:4px;">Cancel</div>
          </div>
        </div>
      </div>
    `),
  },
  {
    title: 'Card Grid',
    components: '<Toolbar> + <Grid> + <Card>',
    srcDoc: wireframeDoc(`
      <div style="display:flex;flex-direction:column;height:100vh;">
        <div class="header region chrome"><span>Toolbar</span><span class="bar" style="width:40px;height:14px;"></span></div>
        <div class="content" style="flex:1;">
          <div class="grid" style="grid-template-columns:repeat(3,1fr);">
            <div class="card"><div class="top" style="background:#3b82f6"></div><p>${LOREM_TINY}</p></div>
            <div class="card"><div class="top" style="background:#8b5cf6"></div><p>${LOREM_TINY}</p></div>
            <div class="card"><div class="top" style="background:#10b981"></div><p>${LOREM_TINY}</p></div>
            <div class="card"><div class="top" style="background:#f59e0b"></div><p>${LOREM_TINY}</p></div>
            <div class="card"><div class="top" style="background:#ef4444"></div><p>${LOREM_TINY}</p></div>
            <div class="card"><div class="top" style="background:#6b7280"></div><p>${LOREM_TINY}</p></div>
          </div>
        </div>
      </div>
    `),
  },
  {
    title: 'Kanban Board',
    components: '<Toolbar> + <HStack> + <VStack> + <Card>',
    srcDoc: wireframeDoc(`
      <div style="display:flex;flex-direction:column;height:100vh;">
        <div class="header region chrome"><span>Toolbar</span></div>
        <div class="content" style="flex:1;display:flex;gap:10px;overflow:hidden;">
          ${['To Do', 'In Progress', 'Done']
            .map(
              col => `
            <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:6px;">
              <div class="content-label">${col}</div>
              <div class="card"><div class="top" style="background:#3b82f6"></div><p>${LOREM_TINY}</p></div>
              <div class="card"><div class="top" style="background:#8b5cf6"></div><p>${LOREM_TINY}</p></div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `),
  },
  {
    title: 'IDE Workbench (live)',
    components: '<Splitter> (nested ×2, draggable) + <TabStrip>',
    content: (
      <Splitter id="live-ide-outer" orientation="horizontal" initialSplit={78}>
        <Splitter.Panel>
          <Splitter id="live-ide-inner" orientation="vertical" initialSplit={72}>
            <Splitter.Panel>
              <TabStrip
                id="live-ide-tabs"
                defaultActiveId="app"
                items={[
                  { id: 'app', label: 'App.tsx' },
                  { id: 'index', label: 'index.ts' },
                ]}
              />
              <TabStrip.Panel groupId="live-ide-tabs" value="app">
                <div style={{ padding: '0.625rem', fontFamily: 'var(--ai-font-mono)', fontSize: '0.6875rem', color: 'var(--ai-color-text-muted)', lineHeight: 1.8 }}>
                  <div>import React from 'react';</div>
                  <div>export const App = () =&gt; ...</div>
                </div>
              </TabStrip.Panel>
              <TabStrip.Panel groupId="live-ide-tabs" value="index">
                <div style={{ padding: '0.625rem', fontFamily: 'var(--ai-font-mono)', fontSize: '0.6875rem', color: 'var(--ai-color-text-muted)' }}>
                  <div>export * from './App';</div>
                </div>
              </TabStrip.Panel>
            </Splitter.Panel>
            <Splitter.Panel>
              {/* A mock terminal: always dark, like a real one, whatever the theme. */}
              {/* eslint-disable-next-line toolcrib-internal/no-literal-style-values */}
              <div style={{ background: '#111827', color: '#6ee7b7', fontFamily: 'monospace', fontSize: '0.6875rem', padding: '0.5rem', height: '100%', boxSizing: 'border-box' }}>
                {/* eslint-disable-next-line toolcrib-internal/no-literal-style-values */}
                <div style={{ color: '#34d399' }}>&gt; npm run dev</div>
                <div>VITE ready in 320 ms</div>
              </div>
            </Splitter.Panel>
          </Splitter>
        </Splitter.Panel>
        <Splitter.Panel>
          <div style={{ padding: '0.625rem' }}>
            <Text weight="bold" size="xs">Explorer</Text>
            <div style={{ fontSize: '0.6875rem', color: 'var(--ai-color-text-muted)', lineHeight: 1.9 }}>
              📁 src<br />&nbsp;&nbsp;📄 App.tsx<br />&nbsp;&nbsp;📄 index.ts
            </div>
          </div>
        </Splitter.Panel>
      </Splitter>
    ),
  },
  {
    title: 'Split Diff / Compare (live)',
    components: '<Splitter> (draggable) + <TabStrip>',
    content: (
      <Splitter id="live-diff" orientation="horizontal" initialSplit={50}>
        <Splitter.Panel>
          <TabStrip id="live-diff-left" defaultActiveId="v1" items={[{ id: 'v1', label: 'v1 — App.tsx' }]} />
          <TabStrip.Panel groupId="live-diff-left" value="v1">
            <div style={{ padding: '0.625rem', fontFamily: 'var(--ai-font-mono)', fontSize: '0.6875rem' }}>
              <Text tone="secondary">import React from 'react';</Text>
              <div style={{ background: 'var(--ai-color-error-bg)' }}>const OLD = true;</div>
              <Text tone="secondary">export const App = () =&gt; ...</Text>
            </div>
          </TabStrip.Panel>
        </Splitter.Panel>
        <Splitter.Panel>
          <TabStrip id="live-diff-right" defaultActiveId="v2" items={[{ id: 'v2', label: 'v2 — App.tsx' }]} />
          <TabStrip.Panel groupId="live-diff-right" value="v2">
            <div style={{ padding: '0.625rem', fontFamily: 'var(--ai-font-mono)', fontSize: '0.6875rem' }}>
              <Text tone="secondary">import React from 'react';</Text>
              <div style={{ background: 'var(--ai-color-success-bg)' }}>const NEW = true;</div>
              <Text tone="secondary">export const App = () =&gt; ...</Text>
            </div>
          </TabStrip.Panel>
        </Splitter.Panel>
      </Splitter>
    ),
  },
];

const WIREFRAME_LEGEND: { label: string; color: string }[] = [
  { label: 'Header / Toolbar', color: '#3b82f6' },
  { label: 'Sidebar / Nav', color: '#8b5cf6' },
  { label: 'Main Content', color: '#10b981' },
  { label: 'Aside', color: '#f59e0b' },
  { label: 'Footer', color: '#6b7280' },
];

/**
 * Throws during render once `triggerKey > 0` — an error boundary only
 * catches render/lifecycle errors, not ones thrown inside an event handler,
 * so the "crash" has to be a render-time effect of state changing, not the
 * button's own onClick. Module-level (not defined inside App) so it isn't
 * torn down and recreated — with fresh internal state — on every App
 * re-render.
 */
const Flaky: React.FC<{ triggerKey: number }> = ({ triggerKey }) => {
  if (triggerKey > 0) {
    throw new Error(`Simulated render crash #${triggerKey}`);
  }
  return <Text>Nothing went wrong (yet). Click the button below to simulate a render crash.</Text>;
};

export const App: React.FC = () => {
  const { parameters, sliceStates, toggleDarkMode } = useTheme();
  const typographyState = sliceStates.typography;
  // useToastActions, not useToast: App only fires toasts, and useToast()'s
  // value carries the live toast list -- every toast would re-render App
  // and with it every Catalog demo (issue #632).
  const { addToast, setAnchor } = useToastActions();

  // The active page comes from the URL hash (demo/hashRoute.ts), not React
  // state, so back/forward, reloads and shared links all land in the right
  // place. setActiveTab just navigates; the hashchange re-renders with the
  // new route. <TabStrip id="main-demo"> and <CommandPalette>'s "Go to"
  // items both drive it the same way.
  const route = useHashRoute();
  const activeTab = route.page;
  const setActiveTab = useCallback((id: string) => navigateHash(routeHref({ page: id as Route['page'] })), []);
  // Derived, not its own state -- activeTab is the single source of truth
  // for "where am I," same reasoning as Block/Listbox's own derived values
  // elsewhere in this file. Keeping a separate activeGroupId in sync with
  // activeTab (e.g. from a <CommandPalette> "go to" command jumping into a
  // tab whose group isn't currently selected) would be exactly the kind
  // of dual-source-of-truth bug this avoids by construction.
  const activeGroup = NAV_GROUPS.find(g => g.tabIds.includes(activeTab)) ?? NAV_GROUPS[0];
  // A new page starts at the top, like any site -- the scroll container is
  // shared by every page and would otherwise keep the previous one's offset.
  const routeKey = routeHref(route);
  useEffect(() => {
    document.querySelector('[data-testid="main-content-scroll"]')?.scrollTo({ top: 0 });
  }, [routeKey]);
  const [trialAlertShown, setTrialAlertShown] = useState(true);
  const [listboxQuery, setListboxQuery] = useState('');
  const [inputSectionsQuery, setInputSectionsQuery] = useState('');
  const [priceRange, setPriceRange] = useState<[number, number]>([200, 800]);
  const [listboxActiveIndex, setListboxActiveIndex] = useState<number | undefined>(undefined);
  const [listboxSelected, setListboxSelected] = useState<string | null>(null);
  const [visibleColumns, setVisibleColumns] = useState<string[]>(['name', 'email', 'status']);
  const [progressValue, setProgressValue] = useState(45);
  const [meterValue, setMeterValue] = useState(72);
  const [fieldsetDisabled, setFieldsetDisabled] = useState(false);
  const [flakyTriggerKey, setFlakyTriggerKey] = useState(0);
  const [paginationPage, setPaginationPage] = useState(1);
  const [selectedUserKeys, setSelectedUserKeys] = useState<string[]>([]);
  // Controlled specifically so the "Edit" trigger can live in rowCommands
  // (issue #545 follow-up, direct visual feedback) -- rowCommands only
  // ever emits a generic datatable:row_command bus event with no direct
  // action access, unlike a column.render's own CellContext, so starting
  // an edit from there has to go through this same controlled-state path
  // 'delete' already uses, not CellContext.startEditingRow.
  const [editingUserKeys, setEditingUserKeys] = useState<string[]>([]);
  // Starts empty -- the DataTable demo's own emptyState is reached this
  // way by default (no need to delete anything first to see it), and
  // "Load Data" doubles as "Reload Data" after a real delete, both driven
  // by the same handler below.
  const [tableUsers, setTableUsers] = useState<DemoUser[]>([]);
  const loadTableUsers = () => {
    setTableUsers(dummyUsers);
    setSelectedUserKeys([]);
  };
  // DataTable already supports pure continuous scrolling today via
  // pagination={false} -- pagination and virtualization are separate
  // layers (pagination slices first, virtualization windows within that
  // slice), so with pagination off, virtualization windows across the
  // FULL sorted array directly, no page boundaries at all. This toggle
  // just surfaces that existing capability in the demo; no toolkit
  // source change needed to support it.
  const [continuousScroll, setContinuousScroll] = useState(false);
  // Click-to-select defaults OFF here (disableRowClickSelection={true}) --
  // this table already has an explicit checkbox column, so a plain row
  // click selecting it too is redundant and, once rowCommands added an
  // "Edit" trigger to the same row, an actual conflict: clicking to edit
  // shouldn't also flip selection state. The toolkit's own
  // disableRowClickSelection prop already covers this (@default false at
  // the component level, unrelated to this demo's own default) -- this
  // switch just surfaces it as a live toggle rather than a fixed choice.
  const [rowClickToSelect, setRowClickToSelect] = useState(false);
  const [ratingValue, setRatingValue] = useState(4);
  const [sidebarActiveId, setSidebarActiveId] = useState('dashboard');
  const [dashboardDateRange, setDashboardDateRange] = useState('30d');
  const [dashboardDimension, setDashboardDimension] = useState('all');
  // Real measurements, not the fixed MAIN_SPLITTER_MIN_SIZE percentage --
  // reported directly, from a real screenshot: at some real viewport
  // heights, a fixed 5% resolved to fewer pixels than the toolbar's own
  // natural height, and Splitter's second-panel wrapper clips anything
  // taller than its allocated slice (`overflow: hidden`), cutting the
  // toolbar off instead of showing it in full. A percentage can only ever
  // be "small enough" for ONE specific container height by luck -- it has
  // no way to track a real pixel target as the viewport actually varies.
  // mainSplitterContainerRef wraps the whole <Splitter> below (Splitter
  // itself doesn't forward a ref); eventLogToolbarRef wraps the bottom
  // panel's whole Card.Header (its own padding included, not just the
  // <Toolbar> inside it -- see that wrapper's own comment below for a
  // real, second instance of this exact "measured the wrong box" bug,
  // found live via a real screenshot after the first version of this fix
  // had already shipped). Card.Header stays mounted (and therefore
  // measured) regardless of eventLogCollapsed, since only Card.Content is
  // conditionally omitted below, not the header -- so a fresh, accurate
  // height is already on hand the instant Collapse is clicked, never a
  // stale/zero reading from the first frame.
  const mainSplitterContainerRef = useRef<HTMLDivElement>(null);
  const eventLogToolbarRef = useRef<HTMLDivElement>(null);
  const { height: mainSplitterContainerHeight } = useAdaptiveSize(mainSplitterContainerRef);
  const { height: eventLogToolbarHeight } = useAdaptiveSize(eventLogToolbarRef);
  // The exact percentage the toolbar's real height occupies of the whole
  // Splitter, recomputed live from both measurements -- correct at any
  // viewport height/zoom level, not tuned for one. Falls back to the old
  // fixed constant only before the first real ResizeObserver report (both
  // heights still 0). Math.min caps it well under Splitter's own 50%
  // ceiling (see its commitSplit: `100 - minSize` must stay above
  // `minSize`) as a defensive guard against a degenerate, very-short
  // container -- never expected to bind in practice for a normal toolbar.
  //
  // halfHandlePx must be ADDED to the toolbar's own measured height before
  // converting to a percentage -- Splitter itself subtracts exactly this
  // much (half its resize handle's fixed width) from whatever percentage
  // a consumer requests, to keep its own two panels' combined size
  // consistent with the real container (see SPLITTER_HANDLE_SIZE_REM's
  // own comment in Splitter.tsx for the full reasoning). Omitting this
  // compensation was confirmed directly, via a real Playwright
  // measurement, to land 5px short of the real toolbar height -- small
  // enough to still clip a couple of pixels off the toolbar, not just a
  // rounding nicety. `getComputedStyle` reads the real root font-size
  // rather than assuming the common 16px default, since rem-to-px is only
  // ever exact when measured, not assumed -- this toolkit's own theme
  // system doesn't change the root font-size today, but nothing about
  // this calculation should silently start drifting if a future one did.
  // A lazy useState initializer, guarded with `typeof document ===
  // 'undefined'` -- cli/integration-test/run-nextjs-fixture.mjs statically
  // prerenders this exact file server-side (see __COMMIT_HASH__'s own
  // comment a few lines up for the identical class of bug this file
  // already hit once), and `document` doesn't exist during that pass.
  // React still invokes a lazy initializer during SSR (only real effects
  // are skipped there, not this), so the explicit typeof guard -- not the
  // useState wrapping by itself -- is what's actually load-bearing here;
  // useState just means the (cheap, one-time) computation only runs once
  // per mount rather than every render.
  const [rootFontSizePx] = useState(() =>
    typeof document === 'undefined' ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  );
  const halfHandlePx = (SPLITTER_HANDLE_SIZE_REM / 2) * rootFontSizePx;
  const measuredMinSize =
    mainSplitterContainerHeight > 0 && eventLogToolbarHeight > 0
      ? Math.min(40, ((eventLogToolbarHeight + halfHandlePx) / mainSplitterContainerHeight) * 100)
      : MAIN_SPLITTER_MIN_SIZE;
  // `eventLogCollapsed` has exactly ONE writer -- this listener -- rather
  // than the two independent ones (a click handler, plus a separate
  // "un-collapse on drag away" listener) that let it drift from Splitter's
  // own real state in the first place (reported directly: collapse via
  // the button, drag the handle open by hand, and the panel stayed hidden
  // because nothing had ever resynced the old separate boolean from that
  // drag). It's computed HERE, at the moment a real `splitter:split_changed`
  // fires, using `measuredMinSize` as of THAT instant -- not as a
  // Math.abs(currentSplit - (100 - measuredMinSize)) < 0.5 comparison
  // recomputed fresh every render. That distinction matters, confirmed by
  // a Gemini PR review: measuredMinSize itself changes on a bare window
  // resize, with no `splitter:split_changed` event involved at all -- a
  // render-time comparison against a live-shifting target would flip
  // `eventLogCollapsed` to false the instant the window resizes, which
  // would then also skip the resize-effect below (gated on this same
  // value) that's supposed to correct exactly that drift -- stuck wrong,
  // not just briefly wrong. Computing it only inside this listener means a
  // bare resize (no bus event) leaves it untouched until a real split
  // change actually happens, so the resize-effect's own corrective emit
  // still fires and this listener picks its result back up correctly.
  const [eventLogCollapsed, setEventLogCollapsed] = useState(false);
  useAIEvent('splitter:split_changed', e => {
    if (e.id !== MAIN_SPLITTER_ID) return;
    setEventLogCollapsed(Math.abs(e.split - (100 - measuredMinSize)) < 0.5);
  });
  // MAIN_SPLITTER_ID/measuredMinSize above give the "collapse the event
  // log" button a stable target: Splitter has no controlled/ref prop for
  // its split ratio, but it listens for `splitter:split_changed` on
  // aiBus, matched by its own `id`, exactly the way Modal/Collapsible are
  // already commanded by their own `id` -- driving it here is the same
  // pattern the rest of this toolkit already uses for cross-component
  // action, not a Splitter-specific special case. The handle itself still
  // works too (drag, arrow keys, dblclick-to-reset) -- this button is an
  // additional way to reach the same `split` state, not a replacement.
  // No separate setState call needed here -- the useAIEvent listener above
  // picks up Splitter's own re-broadcast of this exact command (commitSplit
  // always re-emits unless `fromBus`, see Splitter.tsx) and resyncs
  // `eventLogCollapsed` from that, the same single path a real drag uses.
  const toggleEventLogCollapsed = () => {
    aiBus.emit('splitter:split_changed', {
      id: MAIN_SPLITTER_ID,
      split: eventLogCollapsed ? MAIN_SPLITTER_INITIAL_SPLIT : 100 - measuredMinSize,
    });
  };
  // Keeps the collapsed height pixel-exact if the window is resized WHILE
  // already collapsed -- the emit above (immediate, on click) uses
  // whatever measuredMinSize already is at that instant, but a percentage
  // committed to Splitter stays fixed at that number afterward; without
  // this, resizing the window post-collapse would reintroduce the same
  // clipping/gap bug this whole change exists to close, just delayed
  // until the next resize instead of visible immediately.
  useEffect(() => {
    if (!eventLogCollapsed) return;
    if (mainSplitterContainerHeight <= 0 || eventLogToolbarHeight <= 0) return;
    aiBus.emit('splitter:split_changed', { id: MAIN_SPLITTER_ID, split: 100 - measuredMinSize });
  }, [eventLogCollapsed, mainSplitterContainerHeight, eventLogToolbarHeight, measuredMinSize]);

  // Data-driven for <CommandPalette> — grouped, each entry either jumps to
  // a tab (closing over setActiveTab, the same controlled hook above) or
  // fires a small cross-cutting action, demonstrating why a command palette
  // is genuinely useful once an app has more than a couple of screens.
  const commandPaletteItems: CommandPaletteItemData[] = [
    ...Object.entries(TAB_DEFS).map(([id, def]) => ({
      value: `goto-${id}`,
      label: def.plainLabel,
      group: 'Go to',
      onSelect: () => setActiveTab(id),
    })),
    // One "go to" per component page. Goes through aiBus.navigate() rather
    // than the hash directly: the demo's router is plugged in via
    // <RouterAdapterProvider> (see HASH_ROUTER below), the same seam a real
    // app uses for React Router or Next.
    ...CATALOG_COMPONENT_NAMES.map(name => ({
      value: `goto-component-${name}`,
      label: name,
      group: 'Components',
      onSelect: () => aiBus.navigate(entryHref(name)),
    })),
    {
      value: 'toggle-dark-mode',
      label: 'Toggle dark mode',
      group: 'Actions',
      icon: '🌙',
      onSelect: toggleDarkMode,
    },
    {
      value: 'fire-test-toast',
      label: 'Fire a test toast',
      group: 'Actions',
      icon: '🔔',
      onSelect: () => addToast({ type: 'info', message: 'Triggered from the Command Palette' }),
    },
    {
      value: 'open-theme-designer',
      label: 'Open Theme Designer',
      group: 'Actions',
      icon: '🎨',
      onSelect: () => aiBus.openDrawer('theme-editor-panel'),
    },
  ];

  // `error:boundary` is already visible in the log above (it's part of the
  // wildcard stream every other event goes through) — this is a *second*,
  // narrower subscription showing the pattern a real app would actually
  // use: forward just the events you care about to wherever "elsewhere"
  // is. A toast stands in for a real destination (Sentry, a support queue,
  // your own backend) — same idea, just swap what happens inside the
  // callback. Nothing else about this pattern is error-specific: the same
  // `aiBus.on`/`useAIEvent` mechanism works for any event, or
  // `aiBus.onAny`/`useAnyAIEvent`/`useInteractionAnalytics` for the
  // wildcard stream wholesale, if what you want is broader usage telemetry
  // rather than only crash reports.
  useAIEvent('error:boundary', event => {
    addToast({
      type: 'error',
      priority: 'high',
      title: `Caught in <${event.componentName}>`,
      message: event.error,
    });
  });

  // <DataTable rowCommands> emits datatable:row_command on the bus
  // instead of taking a per-action callback prop -- this is the listener
  // side of that same decoupled pattern, reacting to whichever command
  // was clicked without the table itself needing to know what "delete"
  // or "view" actually does for this particular consumer.
  useAIEvent('datatable:row_command', event => {
    if (event.id !== 'demo-users-table') return;
    if (event.command === 'edit') {
      setEditingUserKeys(prev => (prev.includes(event.key) ? prev : [...prev, event.key]));
    } else if (event.command === 'delete') {
      setTableUsers(prev => prev.filter(u => String(u.id) !== event.key));
      // Real Gemini-caught bug (PR #333): deleting a row via this
      // per-row command, without also dropping its key from
      // selectedUserKeys, left a stale selection behind -- the bulk-action
      // bar kept showing a count that included a row no longer in the
      // table at all (or, worse, kept showing itself as "selected" once a
      // later row happened to reuse that same key from a fresh reload).
      setSelectedUserKeys(prev => prev.filter(k => k !== event.key));
      addToast({ type: 'warning', message: `Deleted user #${event.key}`, priority: 'low' });
    } else if (event.command === 'view') {
      addToast({ type: 'info', message: `Viewing user #${event.key} (simulated)`, priority: 'low' });
    }
  });

  // <DataTable editable>'s own validation schema (issue #545) -- real
  // per-field messages, not the createPermissiveTableSchema escape hatch,
  // since a flagship demo should show what schema-driven editing actually
  // buys a consumer over a hand-rolled inline-edit table (AG Grid/MUI X
  // Community neither validate on the way in at all).
  const userEditSchema = z.object({
    id: z.number(),
    name: z.string().min(1, 'Name is required'),
    email: z.string().email('Enter a valid email address'),
    role: z.string().min(1, 'Role is required'),
    status: z.enum(['Active', 'Pending', 'Inactive']),
    score: z.coerce.number().min(0, 'Score cannot be negative').max(100, 'Score cannot exceed 100'),
  });

  const columns: Column<DemoUser>[] = [
    // editable: false (issue #545) -- a synthetic primary key is exactly
    // the realistic case for "read-only even while this row is being
    // edited": every other column here is editable by default.
    { key: 'id', title: 'ID', width: 60, sortable: true, editable: false },
    // Pinned left (issue #341) -- freezes User Name in place while ID and
    // every column to its right scroll away underneath it horizontally.
    // Deliberately NOT the first column (`id` isn't pinned) to demonstrate
    // that a pinned column doesn't have to be declared first for it to
    // render flush against the grid's own left edge -- DataTable.tsx's
    // `displayColumns` reorders pinned columns to the visual edges
    // regardless of their position in `columns`.
    { key: 'name', title: 'User Name', width: 140, sortable: true, resizable: true, pinned: 'left' },
    // No declared width -- demonstrates DataTable's own "auto" column
    // model directly: every OTHER column here has an explicit width and
    // renders at exactly that value; this one has none, so it's the
    // column that flex-grows to absorb whatever space the others don't
    // use, the same way a lone `flex-grow: 1` item would. A natural
    // real-world fit too -- an email address is the one field here with
    // genuinely variable, hard-to-predict length.
    { key: 'email', title: 'Email Address', sortable: true, resizable: true },
    { key: 'role', title: 'Role Level', width: 110, sortable: true },
    {
      key: 'status',
      title: 'Status',
      width: 110,
      sortable: true,
      // Uses toolcrib's own <Badge size="sm"> (issue: a hand-rolled fixed-
      // padding/font-size pill here didn't shrink with row density the way
      // every other cell's content does -- at density="compact" its real
      // ~26px height exceeded that density's own ~23px per-row budget,
      // contributing to the same scrollbar-despite-Auto-page-size bug
      // <DataTable>'s own rowCommands buttons had (see
      // DENSITY_ROW_COMMAND_BUTTON_PX's comment in DataTableSlice.tsx).
      // Badge's own size="sm" is already comfortably within every
      // density's budget, so this needs no density-awareness of its own.
      render: ({ value: val }) => (
        <Badge subtheme={val === 'Active' ? 'success' : val === 'Pending' ? 'warning' : 'error'} size="sm">
          {val as string}
        </Badge>
      ),
      // The "default+slot" half of issue #545's design: every OTHER
      // editable column here falls back to the default plain <Input>,
      // demonstrating the trivial case; this one overrides it with a real
      // <Select> bound to userEditSchema's own z.enum(['Active','Pending',
      // 'Inactive']) -- a 3-value enum is exactly the shape a plain text
      // box serves worst.
      // Real, Gemini-caught gap on this exact PR: EditCoGrid only wraps
      // its own DEFAULT <Input> fallback in a proper accessible label --
      // it can't reach into a consumer-supplied editEditor's own JSX to
      // fix a missing one, since that's arbitrary custom content the
      // toolkit doesn't control (the same reason `column.render`'s own
      // output isn't forced to be accessible either). The fix has to be
      // here, in the editor actually being written.
      // StatusEditEditor is a real function component (module scope,
      // above), but it must be RENDERED as JSX here, not passed and
      // invoked directly -- a real, Gemini-caught defect: EditCoGrid.tsx
      // calls `col.editEditor(context)` as a plain function while
      // building <Form>'s own children, which runs BEFORE <Form>'s
      // context provider is active. `editEditor: StatusEditEditor`
      // invoked StatusEditEditor's body (including its
      // useOptionalFormContext() call) directly, in that too-early
      // window, so the Hook always saw no provider and `status`'s own
      // validation error could never actually display -- silently
      // broken, no error, nothing but a component that looked fine and
      // never worked. Wrapping in an arrow that returns JSX defers
      // StatusEditEditor's own execution until React actually renders
      // that element, by which point <Form>'s provider is real. See
      // editEditor's own updated doc comment in DataTable.tsx for the
      // general contract this is now documenting for the next case.
      editEditor: context => <StatusEditEditor {...context} />,
    },
    // Pinned right, the mirror case -- freezes Score at the grid's own
    // right edge while every column to its left scrolls away underneath it.
    { key: 'score', title: 'Score', width: 90, sortable: true, pinned: 'right' },
  ];

  // --- Catalog (issue #624) -------------------------------------------
  // One live demo per manifest component, keyed by its manifest name, for
  // the single Catalog page (demo/Catalog.tsx renders the catalog
  // card around each from the generated manifest). These are the same demo
  // blocks the old per-topic tabs rendered -- moved, not rewritten -- with
  // the multi-component cards (Newer Primitives, the
  // accessibility utilities, Date/Time/Rating) split apart so each
  // component owns its own entry. A component missing from this map shows
  // as an amber "no demo yet" outline on the shadow board rather than
  // silently disappearing.
  const componentDemos: Record<string, EntryDemo> = {
    // Layout Primitives
    AccessibleIcon: (
      <VStack gap="sm">
        <Text size="xs" weight="semibold" tone="secondary">Accessible Name for a Decorative Icon (`&lt;AccessibleIcon&gt;`)</Text>
        <HStack gap="sm" align="center">
          <AccessibleIcon label="Verified account">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--ai-color-success, #10b981)" strokeWidth="2.5" aria-hidden="true">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </AccessibleIcon>
          <Text as="span" size="sm">Jane Doe</Text>
        </HStack>
        <Text size="xs" tone="secondary">
          The checkmark is purely decorative to a sighted user — <code>AccessibleIcon</code> marks it <code>aria-hidden</code> and gives screen readers the "Verified account" text instead, without an extra visible label crowding the row.
        </Text>
      </VStack>
    ),
    AspectRatio: (
      <VStack gap="sm">
        <Text size="xs" weight="semibold" tone="secondary">Fixed Width-to-Height Ratio (`&lt;AspectRatio&gt;`)</Text>
        <div style={{ maxWidth: '12rem' }}>
          <AspectRatio ratio={16 / 9}>
            <div style={{ width: '100%', height: '100%', borderRadius: 'var(--ai-radius-md)', background: 'var(--ai-color-primary, #3b82f6)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ai-color-on-primary, #fff)', fontSize: '0.75rem' }}>
              16:9
            </div>
          </AspectRatio>
        </div>
        <Text size="xs" tone="secondary">
          Stays 16:9 regardless of the parent's width — resize the window to see it hold, the way a video thumbnail or card image needs to.
        </Text>
      </VStack>
    ),
    Block: (
      <VStack gap="md">
        <Text>
          A themed surface: <code>background</code>/<code>padding</code>/<code>radius</code>/<code>border</code> resolve to theme tokens, and <code>subtheme</code> resolves the same way <code>&lt;Badge&gt;</code>'s does. Like every toolcrib component it takes no <code>style</code>/<code>className</code>; for layout, reach for <code>VStack</code>/<code>HStack</code>/<code>Grid</code>.
        </Text>
        <HStack gap="md" wrap>
          <Block background="container" padding="md" radius="md">Container + padding + radius</Block>
          <Block background="surface" padding="md" radius="md" border>Surface + border</Block>
          <Block padding="md" radius="md" subtheme="success">Subtheme (soft)</Block>
          <Block padding="md" radius="md" subtheme="warning" appearance="solid">Subtheme (solid)</Block>
          <Block padding="md" radius="sm" subtheme="info" edge>Status edge: info</Block>
          <Block padding="md" radius="sm" subtheme="success" edge>Status edge: success</Block>
          <Block padding="md" radius="sm" subtheme="error" edge border>Status edge + border: error</Block>
        </HStack>
      </VStack>
    ),
    Text: (
      <VStack gap="md">
        <Text>
          Paragraph and inline text on the theme&apos;s own size ramp and palette. Nothing is hand-typed: every size, tone and weight is a token, and the Theme Editor&apos;s <em>Text Size Ramp</em> moves them all together.
        </Text>
        <VStack gap="xs">
          <Text size="xl" weight="semibold">xl, semibold</Text>
          <Text size="lg">lg — body copy</Text>
          <Text size="md">md</Text>
          <Text size="sm" tone="secondary">sm, secondary tone</Text>
          <Text size="xs" tone="secondary" mono>xs, mono — BIN-A1-07</Text>
        </VStack>
        <Text size="sm">
          Inline: <Text as="span" weight="bold">bold</Text>, <Text as="span" subtheme="error">error</Text>,{' '}
          <Text as="span" subtheme="success">success</Text>, <Text as="span" variant="primary">primary</Text>.
        </Text>
      </VStack>
    ),
    Kbd: (
      <VStack gap="md">
        <Text>
          Keyboard key and shortcut hints on a semantic <code>&lt;kbd&gt;</code>. A combination uses the HTML spec&apos;s nested form, one key cap per key.
        </Text>
        <HStack gap="md" wrap align="center">
          <Kbd>Esc</Kbd>
          <Kbd keys={['Ctrl', 'K']} />
          <Kbd keys={['⌘', 'Shift', 'P']} />
          <Kbd size="sm">Enter</Kbd>
          <Kbd overrides={{ bottomEdge: setTo({ appearance: 'flat' }) }}>Tab</Kbd>
        </HStack>
        <Text size="sm" tone="secondary">
          Press <Kbd size="sm">?</Kbd> for help. The Theme Editor&apos;s <em>Keyboard Key Appearance</em> switches every key between raised and flat.
        </Text>
      </VStack>
    ),
    CopyButton: (
      <VStack gap="md">
        <Text>
          Copies a string, shows a themed &quot;Copied&quot; state that resets, announces it politely, and shows an error state when the clipboard write fails. <code>useClipboard()</code> gives the same state to a custom trigger.
        </Text>
        <HStack gap="md" wrap align="center">
          <CopyButton value="sk-demo-1234" />
          <CopyButton value="sk-demo-1234" variant="primary">Copy key</CopyButton>
          <CopyButton value="sk-demo-1234" variant="ghost" size="sm" />
          <CopyButton iconOnly aria-label="Copy API key" value={() => 'sk-demo-1234'} />
          <CopyButton value="sk-demo-1234" toast timeout={4000}>Copy with toast</CopyButton>
        </HStack>
      </VStack>
    ),
    Content: {
      pageFrame: (
        <>
          This page's own playground is a <code>&lt;Content&gt;</code>: its <code>&lt;Content.Grow&gt;</code> is the scroll region you're reading, filling the space the event-log <code>&lt;Splitter&gt;</code> leaves it.
        </>
      ),
    },
    Grid: (
      <VStack gap="md">
        <Text>Responsive grid containers that consume <code>--ai-margin-gap</code> spacing without pixel calculations.</Text>
        <Grid columns={2} gap="md">
          <div style={{ background: 'var(--ai-color-surface-container)', padding: '1rem', borderRadius: 'var(--ai-radius-sm)', textAlign: 'center', fontWeight: 'var(--ai-font-weight-semibold)' }}>
            Grid Column 1
          </div>
          <div style={{ background: 'var(--ai-color-surface-container)', padding: '1rem', borderRadius: 'var(--ai-radius-sm)', textAlign: 'center', fontWeight: 'var(--ai-font-weight-semibold)' }}>
            Grid Column 2
          </div>
          <div style={{ background: 'var(--ai-color-surface-container)', padding: '1rem', borderRadius: 'var(--ai-radius-sm)', textAlign: 'center', fontWeight: 'var(--ai-font-weight-semibold)' }}>
            Grid Column 3
          </div>
          <div style={{ background: 'var(--ai-color-surface-container)', padding: '1rem', borderRadius: 'var(--ai-radius-sm)', textAlign: 'center', fontWeight: 'var(--ai-font-weight-semibold)' }}>
            Grid Column 4
          </div>
        </Grid>
      </VStack>
    ),
    HStack: { seeAlso: 'VStack', note: <>The same demo lays out an <code>HStack</code> row inside the <code>VStack</code>.</> },
    Separator: { seeAlso: 'Avatar', note: <>A vertical <code>&lt;Separator decorative&gt;</code> divides the avatar row.</> },
    Toolbar: (
      <>
        <VStack gap="md">
          <Text>Toolbars with explicit <code>Left</code>, <code>Center</code>, and <code>Right</code> slots prevent AI from writing ad-hoc flex styles.</Text>
          <div style={{ background: 'var(--ai-color-surface-container)', padding: '0.75rem 1rem', borderRadius: 'var(--ai-radius-md)' }}>
            <Toolbar>
              <Toolbar.Left>
                <strong>Toolbar Title Left</strong>
              </Toolbar.Left>
              <Toolbar.Center>
                <Button size="sm" variant="outline">Center Tab 1</Button>
                <Button size="sm" variant="outline">Center Tab 2</Button>
              </Toolbar.Center>
              <Toolbar.Right>
                <Button size="sm" variant="primary" icon={<Zap size="1em" />}>Action Right</Button>
              </Toolbar.Right>
            </Toolbar>
          </div>
        </VStack>
      </>
    ),
    UIGroup: (
      <VStack gap="md">
        <VStack gap="sm">
          <Text size="xs" weight="semibold" tone="secondary">3-Button Connected Group with Glyphs</Text>
          <UIGroup>
            <Button variant="outline" icon={<ChevronLeft size="1em" />} onClick={() => addToast({ type: 'info', message: 'Left toolbar button clicked!', priority: 'low' })}>Prev</Button>
            <Button variant="outline" icon={<Pause size="1em" />} onClick={() => addToast({ type: 'info', message: 'Center toolbar button clicked!', priority: 'low' })}>Pause</Button>
            <Button variant="outline" icon={<ChevronRight size="1em" />} onClick={() => addToast({ type: 'info', message: 'Right toolbar button clicked!', priority: 'low' })}>Next</Button>
          </UIGroup>
        </VStack>

        <VStack gap="sm">
          <Text size="xs" weight="semibold" tone="secondary">Search Input Toolbar Group</Text>
          {/* display:'grid' (not a plain block div) —
              UIGroup is inline-flex, which shrinks to
              content in normal block flow regardless
              of a block parent's width; a grid item
              stretches to fill its track by default
              (justify-items:stretch), which works
              against an inline-flex child too. */}
          <div style={{ display: 'grid', width: '100%' }}>
            <UIGroup>
              <Input placeholder="Search records..." />
              <Button variant="primary" icon={<Search size="1em" />} onClick={() => addToast({ type: 'success', message: 'Search executed!', priority: 'high' })}>Search</Button>
            </UIGroup>
          </div>
        </VStack>
        <VStack gap="sm">
          <Text size="xs" weight="semibold" tone="secondary">Group Containing a Popup Trigger (wrapper-div squaring)</Text>
          {/* Regression coverage, live: Modal/Popup/
              AlertDialog all wrap their own `trigger`
              in an internal div (for flex-stretch
              inside a row like this one), which
              UIGroup's own direct-child CSS can't
              reach through — the actual Button here
              sits two DOM layers below that
              selector's reach. Squares correctly
              anyway via UIGroupContext, which
              propagates through that wrapper the
              same way useTargetDocument()/useNonce()
              already reach components nested inside
              a portal. See e2e/uiGroup.spec.ts for
              the real-browser assertion this exists
              to back up visually. */}
          <UIGroup>
            <Button variant="outline" icon={<ChevronLeft size="1em" />}>Prev</Button>
            <Popup
              id="uigroup-popup-demo"
              trigger={<Button variant="outline" icon={<Settings size="1em" />} aria-label="Options" title="Options" />}
              placement="bottom-start"
            >
              <div style={{ padding: '0.75rem', fontSize: '0.8125rem' }}>Popup content</div>
            </Popup>
            <Button variant="outline" icon={<ChevronRight size="1em" />}>Next</Button>
          </UIGroup>
        </VStack>

        <VStack gap="sm">
          <Text size="xs" weight="semibold" tone="secondary">Mixed Controls at a Standardized `size` (`&lt;Button&gt;`, `&lt;Input&gt;`, `&lt;Select&gt;` — same font-size + padding scale, so they line up regardless of which component renders each one)</Text>
          <VStack gap="sm">
            <UIGroup>
              <Button size="sm" variant="outline">sm</Button>
              <Input size="sm" placeholder="Small input" />
              {/* VisuallyHidden label, not just `placeholder` -- Select's
                  trigger renders role="combobox", which (unlike
                  role="button") doesn't derive its accessible name
                  from visible content (axe: button-name). */}
              <VisuallyHidden>
                <Label htmlFor="showcase-select-sm">Small select</Label>
              </VisuallyHidden>
              <Select id="showcase-select-sm" size="sm" options={[{ label: 'Small', value: 'sm' }]} placeholder="Small select" />
            </UIGroup>
            <UIGroup>
              <Button size="lg" variant="outline">lg</Button>
              <Input size="lg" placeholder="Large input" />
              <VisuallyHidden>
                <Label htmlFor="showcase-select-lg">Large select</Label>
              </VisuallyHidden>
              <Select id="showcase-select-lg" size="lg" options={[{ label: 'Large', value: 'lg' }]} placeholder="Large select" />
            </UIGroup>
          </VStack>
        </VStack>
      </VStack>
    ),
    VisuallyHidden: (
      <VStack gap="sm">
        <Text size="xs" weight="semibold" tone="secondary">Screen-Reader-Only Text (`&lt;VisuallyHidden&gt;`)</Text>
        <HStack gap="sm" align="center">
          <span aria-hidden="true" style={{ width: '0.5rem', height: '0.5rem', borderRadius: '50%', background: 'var(--ai-color-error, #ef4444)', display: 'inline-block' }} />
          <Text as="span" size="sm">3</Text>
          <VisuallyHidden>3 unread notifications</VisuallyHidden>
        </HStack>
        <Text size="xs" tone="secondary">
          The dot and "3" are enough visually; the hidden text fills in the meaning ("3 unread notifications") for anyone not reading the badge by eye.
        </Text>
      </VStack>
    ),
    VStack: (
      <VStack gap="md">
        <Text>Self-spacing flex containers that automatically apply theme <code>--ai-margin-gap</code> spacing.</Text>
        {/* Demo chrome (background/padding/radius) lives on
            plain wrapper divs, not VStack/HStack — they're
            pure layout primitives with no styled-box
            concept of their own. */}
        <div style={{ background: 'var(--ai-color-surface-container)', padding: '1rem', borderRadius: 'var(--ai-radius-md)' }}>
          <VStack gap="md">
            <div style={{ background: 'var(--ai-color-surface)', padding: '0.75rem', borderRadius: 'var(--ai-radius-sm)', fontWeight: 'var(--ai-font-weight-semibold)' }}>VStack Item 1</div>
            <div style={{ background: 'var(--ai-color-surface)', padding: '0.75rem', borderRadius: 'var(--ai-radius-sm)', fontWeight: 'var(--ai-font-weight-semibold)' }}>VStack Item 2</div>
            <div style={{ background: 'var(--ai-color-surface)', padding: '0.75rem', borderRadius: 'var(--ai-radius-sm)' }}>
              <HStack justify="between">
                <Text as="span" weight="semibold">HStack Left Item</Text>
                <Button size="sm" variant="primary">HStack Right Action</Button>
              </HStack>
            </div>
          </VStack>
        </div>
      </VStack>
    ),

    // Containers
    Alert: (
      <VStack gap="sm">
        <Alert>
          <Alert.Description>Scheduled maintenance tonight from 02:00 to 03:00 UTC.</Alert.Description>
        </Alert>
        <Alert subtheme="success" action={<Button size="sm" variant="outline" onClick={() => addToast({ type: 'info', message: 'Opening the report', priority: 'low' })}>View report</Button>}>
          <Alert.Title>Import complete</Alert.Title>
          <Alert.Description>250 records were added to the directory.</Alert.Description>
        </Alert>
        {trialAlertShown ? (
          <Alert id="demo-trial-alert" subtheme="warning" onDismiss={() => setTrialAlertShown(false)}>
            <Alert.Title>Your trial ends in 3 days</Alert.Title>
            <Alert.Description>Add a payment method to keep your projects.</Alert.Description>
          </Alert>
        ) : (
          <div>
            <Button size="sm" variant="ghost" onClick={() => setTrialAlertShown(true)}>
              Show the dismissed alert again
            </Button>
          </div>
        )}
        <Alert subtheme="error">
          <Alert.Title>Upload failed</Alert.Title>
          <Alert.Description>The file is larger than 2 MB.</Alert.Description>
        </Alert>
      </VStack>
    ),
    AppShell: {
      pageFrame: (
        <>
          This whole page is an <code>&lt;AppShell layout="sidebar-left"&gt;</code>: the header with the Theme Designer button, the navigation rail on the left, and the main area holding this page and the live event log.
        </>
      ),
    },
    Card: (
      // A fixed-height box stands in for the stretched grid row this demo
      // used to sit in -- layout="auto" fills 100% of its parent, so it
      // needs a parent with a real height to fill.
      <div style={{ height: '16rem' }}>
        <Card layout="auto">
          <Card.Header>Adaptive Card (`layout="auto"`)</Card.Header>
          <Card.Content layout="auto">
            <VStack gap="md">
              <Text>
                When <code>layout="auto"</code> is passed to <code>&lt;Card&gt;</code> and <code>&lt;Card.Content&gt;</code>, the card automatically fills 100% of its parent bounding box and configures flex box layout for child elements.
              </Text>
              <div style={{ flex: 1, background: 'var(--ai-color-surface-container)', borderRadius: 'var(--ai-radius-md)', padding: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ai-color-text-muted)', fontWeight: 'var(--ai-font-weight-semibold)' }}>
                Auto-Filling Bounding Box Area
              </div>
            </VStack>
          </Card.Content>
          <Card.Footer>
            <span>Adaptive Status: Active</span>
            <Card.Actions>
              <Button size="sm" variant="outline" icon={<Sparkles size="1em" />} onClick={() => addToast({ type: 'info', message: 'Card Action button clicked!', priority: 'medium' })}>Action</Button>
            </Card.Actions>
          </Card.Footer>
        </Card>
      </div>
    ),
    CardSimple: (
      <VStack gap="md">
        <Text>
          Same visual result as slot-based <code>&lt;Card&gt;</code>, without composing <code>Header</code>/<code>Content</code>/<code>Footer</code> manually — useful when the AI just needs a quick single-purpose card.
        </Text>
        <CardSimple
          title="Quick Stats"
          subtitle="Updated just now"
          footer={<Text as="span" size="xs" tone="secondary">Auto-refreshes every 30s</Text>}
          actions={<Button size="sm" variant="outline" onClick={() => addToast({ type: 'info', message: 'Refreshed!' })}>Refresh</Button>}
        >
          <VStack gap="md">
            <div style={{ fontSize: '2rem', fontWeight: 'var(--ai-font-weight-black)' }}>1,204</div>
            <Text tone="secondary" size="md">Active Sessions</Text>
          </VStack>
        </CardSimple>
      </VStack>
    ),
    Collapsible: (
      <VStack gap="sm">
        <Text size="xs" weight="semibold" tone="secondary">Single Disclosure Panel (`&lt;Collapsible&gt;`)</Text>
        <Collapsible trigger="Show advanced options">
          <Text>Content revealed on demand — for a single panel. See the Accordion above for a data-driven set of several.</Text>
        </Collapsible>
      </VStack>
    ),
    DeferredContent: (
      <VStack gap="sm">
        <Text size="xs" weight="semibold" tone="secondary">Defer Off-Screen Content (`&lt;DeferredContent&gt;`)</Text>
        <VStack gap="sm">
          <Text size="sm" tone="secondary">
            Each row below is wrapped in its own <code>&lt;DeferredContent&gt;</code> — scroll the list and the browser skips layout/paint for rows currently off-screen, resuming automatically as they scroll into view. Best for long lists/grids of many content-sized (not flex-fill) repeated items.
          </Text>
          {/* tabIndex -- rows are plain text, no focusable descendant of their own (axe: scrollable-region-focusable). */}
          <div tabIndex={0} style={{ height: '11.25rem', overflowY: 'auto', border: '0.0625rem solid var(--ai-color-border, #e5e7eb)', borderRadius: 'var(--ai-radius-md)' }}>
            {Array.from({ length: 40 }, (_, i) => (
              <DeferredContent key={i} estimatedHeight={44}>
                <div
                  style={{
                    padding: '0.625rem 0.875rem',
                    borderBottom: '0.0625rem solid var(--ai-color-border, #f3f4f6)',
                    background: i % 2 === 0 ? 'transparent' : 'var(--ai-color-surface-container)',
                    fontSize: '0.8125rem',
                  }}
                >
                  Deferred row #{i + 1}
                </div>
              </DeferredContent>
            ))}
          </div>
        </VStack>
      </VStack>
    ),
    ScrollArea: (
      <VStack gap="sm">
        <Text size="xs" weight="semibold" tone="secondary">Themed Custom Scrollbar (`&lt;ScrollArea&gt;`)</Text>
        <ScrollArea maxHeight="8rem" overrides={{ thumb: setTo({ step: 'lg' }) }}>
          <VStack gap="xs">
            {Array.from({ length: 20 }, (_, i) => (
              <div key={i} style={{ padding: '0.375rem 0.625rem', fontSize: '0.8125rem', borderBottom: '0.0625rem solid var(--ai-color-border, #f3f4f6)' }}>
                Row {i + 1}
              </div>
            ))}
          </VStack>
        </ScrollArea>
        <Text size="xs" weight="semibold" tone="secondary">Horizontal (`orientation="horizontal"`)</Text>
        <ScrollArea orientation="horizontal" type="always" maxHeight="3rem">
          <HStack gap="sm">
            {Array.from({ length: 30 }, (_, i) => (
              <div key={i} style={{ flexShrink: 0, padding: '0.375rem 0.625rem', fontSize: '0.8125rem', border: '0.0625rem solid var(--ai-color-border, #f3f4f6)', borderRadius: 'var(--ai-radius-sm, 0.25rem)' }}>
                Item {i + 1}
              </div>
            ))}
          </HStack>
        </ScrollArea>
      </VStack>
    ),
    Sidebar: (
      <VStack gap="md">
        <Text>
          This page's own left-hand navigation is a real <code>&lt;Sidebar&gt;</code> inside <code>&lt;AppShell.Sidebar&gt;</code> — the same component shown here again in a bounded box, isolated from that live grouping/routing logic, so its own collapse toggle and item states are easier to try in isolation.
        </Text>
        <div style={{ height: '14rem', border: '0.0625rem solid var(--ai-color-border, #e5e7eb)', borderRadius: 'var(--ai-radius-md)', overflow: 'hidden', display: 'flex' }}>
          <Sidebar
            items={SIDEBAR_ITEMS}
            activeId={sidebarActiveId}
            aria-label="Example navigation"
            onItemClick={id => setSidebarActiveId(id)}
          />
          <div style={{ flex: 1, padding: '0.75rem', fontSize: '0.8125rem', color: 'var(--ai-color-text-muted)' }}>
            Active: <strong style={{ color: 'var(--ai-color-text)' }}>{SIDEBAR_ITEMS.find(i => i.id === sidebarActiveId)?.label}</strong>
          </div>
        </div>
      </VStack>
    ),
    Splitter: (
      <VStack gap="sm">
        <Text size="sm" tone="secondary">
          Drag the handle, or focus it and use the arrow keys. The live event log at the bottom of this page is the same component in <code>orientation="vertical"</code>.
        </Text>
        <div style={{ height: '10rem', border: '0.0625rem solid var(--ai-color-border, #e5e7eb)', borderRadius: 'var(--ai-radius-md)', overflow: 'hidden', display: 'flex' }}>
          <Splitter id="catalog-splitter-demo" orientation="horizontal" initialSplit={40}>
            <Splitter.Panel>
              <div style={{ padding: '0.75rem', fontSize: '0.8125rem' }}>Left pane</div>
            </Splitter.Panel>
            <Splitter.Panel>
              <div style={{ padding: '0.75rem', fontSize: '0.8125rem' }}>Right pane</div>
            </Splitter.Panel>
          </Splitter>
        </div>
      </VStack>
    ),

    // Overlays
    AlertDialog: (
      <VStack gap="sm" align="start">
        <Text size="xs" weight="semibold" tone="secondary">Blocking Confirmation (`&lt;AlertDialog&gt;`)</Text>
        <AlertDialog trigger={<Button variant="danger" icon={<Trash2 size="1em" />}>Delete Record</Button>} aria-label="Delete confirmation">
          <AlertDialog.Header>Delete this record?</AlertDialog.Header>
          <AlertDialog.Body>This action cannot be undone. Unlike Modal, clicking outside this dialog will not dismiss it.</AlertDialog.Body>
          <AlertDialog.Footer>
            <AlertDialog.Actions>
              <AlertDialog.Cancel />
              <AlertDialog.Action onClick={() => addToast({ type: 'success', message: 'Record deleted' })}>Delete</AlertDialog.Action>
            </AlertDialog.Actions>
          </AlertDialog.Footer>
        </AlertDialog>
      </VStack>
    ),
    CommandPalette: (
      <VStack gap="md" align="start">
        <Text>
          Fuzzy-searchable action launcher, hosted inside toolcrib's own <code>Modal</code> (never <code>cmdk</code>'s own <code>Command.Dialog</code>). Mounted once near the app root (see the top of this file's <code>App</code> component) — try <Kbd keys={[navigator.platform.includes('Mac') ? '⌘' : 'Ctrl', 'K']} /> from anywhere on this page, or the button below.
        </Text>
        <Button variant="outline" icon={<Command size="1em" />} onClick={() => aiBus.openCommandPalette('global-command-palette')}>
          Open Command Palette
        </Button>
      </VStack>
    ),
    ContextMenu: (
      <VStack gap="sm" align="start">
        <Text size="xs" weight="semibold" tone="secondary">Right-Click Menu (`&lt;ContextMenu&gt;`)</Text>
        <ContextMenu
          items={[
            { value: 'copy', label: 'Copy', icon: '📋', onClick: () => addToast({ type: 'info', message: 'Copied', priority: 'low' }) },
            { value: 'rename', label: 'Rename', icon: '✏️', onClick: () => addToast({ type: 'info', message: 'Rename selected', priority: 'low' }) },
            { isSeparator: true, value: 'sep', label: '' },
            { value: 'delete', label: 'Delete', icon: '🗑️', onClick: () => addToast({ type: 'warning', message: 'Deleted', priority: 'medium' }) },
          ]}
        >
          <div style={{ padding: '1.25rem', border: '0.0625rem dashed var(--ai-color-border, #d1d5db)', borderRadius: 'var(--ai-radius-md, 0.375rem)', textAlign: 'center', fontSize: '0.8125rem', color: 'var(--ai-color-text-muted)' }}>
            Right-click this area
          </div>
        </ContextMenu>
      </VStack>
    ),
    Drawer: (
      <VStack gap="md" align="start">
        <Text>Side drawer sliding in from screen edge with backdrop and light dismiss.</Text>
        <Alert subtheme="info" action={<Button size="sm" variant="outline" onClick={() => aiBus.openDrawer('theme-editor-panel')}>Open the Theme Designer</Button>}>
          <Alert.Title>Hosted under a custom title bar?</Alert.Title>
          <Alert.Description>
            In a frameless window, such as Electron with its own title bar, set the Viewport setting in the Theme Designer: Auto follows the title bar overlay and device safe areas, and its Top Inset sets a minimum for windows that report none (a fully custom frame can use Manual). Drawers, modals, toasts and anchored popups then stay below the title bar instead of underneath it. App code can read the result with <code>useViewportInsets()</code>.
          </Alert.Description>
        </Alert>
        <Drawer
          id="demo-drawer"
          title="Application Details Drawer"
          trigger={<Button variant="secondary">Open Drawer</Button>}
        >
          <Text>This drawer is decoupled and easily controlled by AI.</Text>
          {/* Regression coverage for a real bug: Tooltip's exit
              animation used to bubble an animationend event up
              through this Drawer's own (React-tree, portal-
              spanning) onAnimationEnd handler and close the
              drawer just from hovering then un-hovering this
              button. Drawer now leaves exit timing to its Base UI
              Dialog instead of an onAnimationEnd handler of its
              own, so nothing a nested element bubbles can reach
              it. */}
          <Tooltip content="Hover then un-hover — must not close the drawer">
            <Button variant="outline">Hover me (regression check)</Button>
          </Tooltip>
          <Button variant="danger" onClick={() => aiBus.closeDrawer('demo-drawer')}>Close Drawer</Button>
        </Drawer>
      </VStack>
    ),
    DropdownMenu: (
      <VStack gap="sm" align="start">
        <Text size="xs" weight="semibold" tone="secondary">Contextual Action Menu (`&lt;DropdownMenu&gt;`)</Text>
        <DropdownMenu
          trigger={<Button variant="outline" icon={<Settings size="1em" />} trailingIcon={<ChevronDown size="1em" />}>User Actions Menu</Button>}
          items={[
            { value: 'profile', label: 'View Profile', icon: '👤', onClick: () => addToast({ type: 'info', message: 'View Profile selected', priority: 'medium' }) },
            { value: 'settings', label: 'Account Settings', icon: '⚙️', onClick: () => addToast({ type: 'info', message: 'Settings selected', priority: 'low' }) },
            { isSeparator: true, value: 'sep1', label: '' },
            { value: 'logout', label: 'Log Out', icon: '🚪', onClick: () => addToast({ type: 'warning', message: 'User logged out', priority: 'high' }) },
          ]}
        />
      </VStack>
    ),
    HoverCard: (
      <VStack gap="sm" align="start">
        <Text size="xs" weight="semibold" tone="secondary">Rich Hover Preview (`&lt;HoverCard&gt;`)</Text>
        <HoverCard
          id="demo-hovercard"
          openDelay={150}
          content={
            <VStack gap="xs">
              <Text weight="semibold" size="sm">Jane Doe</Text>
              <Text size="xs" tone="secondary">Senior Engineer · Joined 2022</Text>
              <Button size="sm" variant="outline" onClick={() => addToast({ type: 'info', message: 'Opened profile', priority: 'low' })}>View profile</Button>
            </VStack>
          }
        >
          <Link href="#profile">@janedoe</Link>
        </HoverCard>
        <Text size="xs" tone="secondary">
          Hover the username — unlike <code>Tooltip</code>, the card can hold a real, clickable <code>Button</code>; it doesn't dismiss on pointer-down. Keyboard focus on the link opens it too, but the card's content isn't in the Tab order (use <code>Popup</code> instead if this needs to be keyboard-reachable).
        </Text>
      </VStack>
    ),
    Modal: (
      <VStack gap="md" align="start">
        <Text>Modal dialog with complete focus lock out (`aria-modal`) and background lockout.</Text>
        <Modal trigger={<Button variant="primary">Open Modal Dialog</Button>} aria-label="Confirm Account Action">
          <Modal.Header>Confirm Account Action</Modal.Header>
          <Modal.Body>
            Are you sure you want to perform this action? Keyboard navigation (Tab) is trapped safely inside this dialog.
            <div style={{ marginTop: '0.75rem' }}>
              <Modal trigger={<Button variant="outline">Open Nested Modal</Button>} aria-label="Nested Confirmation">
                <Modal.Header>Nested Confirmation</Modal.Header>
                <Modal.Body>
                  Both this dialog and its parent default to the same Z_INDEX.MODAL tier — real stacking here depends on portal/DOM order, not a distinct numeric value per nesting depth.
                </Modal.Body>
                <Modal.Footer>
                  <Modal.Actions>
                    <Modal.CloseButton />
                  </Modal.Actions>
                </Modal.Footer>
              </Modal>
            </div>
          </Modal.Body>
          <Modal.Footer>
            <Modal.Actions>
              <UIGroup>
                <Modal.CloseButton />
                <Button variant="danger" onClick={() => { addToast({ type: 'success', message: 'Action confirmed!' }); }}>Confirm</Button>
              </UIGroup>
            </Modal.Actions>
          </Modal.Footer>
        </Modal>
      </VStack>
    ),
    Popup: (
      <VStack gap="md" align="start">
        <Text>Anchored contextual popup container with light dismiss.</Text>
        <Popup
          id="demo-popup"
          trigger={<Button variant="outline">Toggle Popup Menu</Button>}
        >
          <VStack gap="sm">
            <strong style={{ fontSize: '0.875rem' }}>Account Quick Info</strong>
            <Text size="md">User: john_doe@example.com</Text>
            <Text size="xs" tone="secondary">Role: Administrator</Text>
            <Button size="sm" variant="primary" onClick={() => aiBus.closePopup('demo-popup')}>Dismiss</Button>
          </VStack>
        </Popup>
      </VStack>
    ),
    Tooltip: (
      <VStack gap="sm" align="start">
        <Text size="xs" weight="semibold" tone="secondary">Hover Tooltip (`&lt;Tooltip&gt;`)</Text>
        <Tooltip content="Accessible Tooltip with HSV Styling">
          <Button variant="secondary" icon={<Info size="1em" />}>Hover For Tooltip</Button>
        </Tooltip>
      </VStack>
    ),
    TooltipGroup: (
      <VStack gap="sm" align="start">
        <Text size="xs" weight="semibold" tone="secondary">Grouped Tooltips (`&lt;TooltipGroup&gt;`): hover one, then sweep across</Text>
        <TooltipGroup>
          <HStack gap="sm">
            {['Bold', 'Italic', 'Underline', 'Strikethrough'].map(label => (
              <Tooltip key={label} content={`${label} (grouped)`}>
                <Button variant="secondary">{label}</Button>
              </Tooltip>
            ))}
          </HStack>
        </TooltipGroup>
      </VStack>
    ),
    Viewer: { seeAlso: 'Gallery', note: <>Click any thumbnail there to open it.</> },
    ViewerContent: { seeAlso: 'Gallery', note: <><code>Viewer</code> composes it inside a <code>Modal</code>.</> },

    // Data Display
    Accordion: (
      <VStack gap="sm">
        <Text size="xs" weight="semibold" tone="secondary">Expandable Accordion (`&lt;Accordion&gt;`)</Text>
        <Accordion
          defaultValue="faq-1"
          items={[
            { value: 'faq-1', title: 'Why build on Base UI primitives?', content: 'Base UI primitives handle WAI-ARIA roles, focus trapping, keyboard navigation, and light-dismiss while Toolcrib handles slots, HSV theming, and event bus dispatching.' },
            { value: 'faq-2', title: 'How does Event Bus integration work?', content: 'Every primitive action automatically emits strongly-typed events to aiBus (e.g. accordion:opened, menu:item_selected, slider:changed).' },
          ]}
        />
      </VStack>
    ),
    Avatar: (
      <VStack gap="sm">
        <Text size="xs" weight="semibold" tone="secondary">User Avatars with Fallback (`&lt;Avatar&gt;`)</Text>
        <HStack gap="sm" align="center">
          <Avatar fallback="XS" alt="Small avatar example" size="sm" />
          <Avatar fallback="JD" alt="Jane Doe" size="md" />
          <Avatar fallback="AS" alt="Alex Smith" size="lg" />
          <Separator orientation="vertical" decorative />
          <Avatar src="https://broken-image-url.example/none.png" fallback="404" alt="Broken image" />
        </HStack>
      </VStack>
    ),
    Badge: (
      <>
        <VStack gap="sm">
          <HStack gap="sm" wrap>
            <Badge subtheme="info">Info</Badge>
            <Badge subtheme="success">Active</Badge>
            <Badge subtheme="warning">Pending</Badge>
            <Badge subtheme="error">Failed</Badge>
            <Badge subtheme="success" icon="✓" size="sm">Verified</Badge>
          </HStack>
          {/* size="sm" vs. size="md", isolated from icon presence --
              the row above only ever paired size="sm" with an icon,
              so it couldn't demonstrate the two independently. */}
          <HStack gap="sm" wrap align="center">
            <Badge size="sm">Small</Badge>
            <Badge size="md">Medium</Badge>
            <Badge size="sm" icon="✓">Small + Icon</Badge>
            <Badge size="md" icon="✓">Medium + Icon</Badge>
          </HStack>
          {/* variant (identity color, for a branded/labeled
              badge that isn't a status) + appearance
              (soft/solid/outline "hollow" style) — both
              orthogonal to subtheme's own 4 status colors. */}
          <HStack gap="sm" wrap align="center">
            <Badge variant="primary">Primary</Badge>
            <Badge variant="secondary">Secondary</Badge>
            <Badge subtheme="success" appearance="solid">Solid</Badge>
            <Badge subtheme="warning" appearance="outline">Outline</Badge>
            <Badge variant="primary" appearance="solid">Solid Primary</Badge>
            <Badge variant="secondary" appearance="outline">Outline Secondary</Badge>
          </HStack>
        </VStack>
      </>
    ),
    BarChart: (
      <>
        <BarChart
          title="Quarterly revenue vs. cost"
          categories={['Q1', 'Q2', 'Q3', 'Q4']}
          series={[
            { label: 'Revenue', values: [420, 510, 480, 610] },
            { label: 'Cost', values: [310, 340, 360, 390] },
          ]}
        />
      </>
    ),
    Breadcrumb: (
      <VStack gap="md">
        <Text>
          Wraps <code>react-aria-components</code>'s <code>Breadcrumbs</code>. Middle items collapse into a <code>&lt;DropdownMenu&gt;</code> automatically once the trail overflows its container — narrow the browser window to see it happen.
        </Text>
        <Breadcrumb>
          <Breadcrumb.Item href="#" onClick={() => addToast({ type: 'info', message: 'Navigated to Home', priority: 'low' })}>Home</Breadcrumb.Item>
          <Breadcrumb.Item href="#" onClick={() => addToast({ type: 'info', message: 'Navigated to Products', priority: 'low' })}>Products</Breadcrumb.Item>
          <Breadcrumb.Item href="#" onClick={() => addToast({ type: 'info', message: 'Navigated to Electronics', priority: 'low' })}>Electronics</Breadcrumb.Item>
          <Breadcrumb.Item href="#" onClick={() => addToast({ type: 'info', message: 'Navigated to Laptops', priority: 'low' })}>Laptops</Breadcrumb.Item>
          <Breadcrumb.Item>Current Model</Breadcrumb.Item>
        </Breadcrumb>
      </VStack>
    ),
    Carousel: (
      <VStack gap="md">
        <Text>
          Wraps <code>embla-carousel-react</code> — drag/swipe it directly, or use the arrows/dots. Looping, with a 4-second autoplay.
        </Text>
        <Carousel slides={CAROUSEL_SLIDES} loop autoplay={{ delayMs: 4000 }} />
        <Text>
          Non-looping, no autoplay: the arrows stop at the ends and stay focusable (<code>aria-disabled</code>).
        </Text>
        <div data-ai-testid="carousel-finite">
          <Carousel slides={CAROUSEL_SLIDES} />
        </div>
      </VStack>
    ),
    DataTable: (
      // A fixed-height box: this Card (layout="auto") and the DataTable
      // inside it (containerHeight="auto") flex-fill their parent, which
      // used to be the whole tab panel. On one long page, the box is what
      // gives them a real height to fill.
      <div style={{ height: '42rem', display: 'flex', flexDirection: 'column' }}>
        <Card layout="auto">
          <Card.Header>
            <Toolbar>
              <Toolbar.Left>
                <span>Acme Analytics — Team Directory ({tableUsers.length} Rows, Adaptive Rem Height)</span>
              </Toolbar.Left>
              <Toolbar.Right>
                {/* DataTable already supports this today via
                    pagination={false} -- see the continuousScroll
                    state's own comment. This switch is the only
                    new demo wiring; the toolkit itself needed no
                    change. */}
                <Switch label="Continuous Scroll" checked={continuousScroll} onChange={setContinuousScroll} />
                {/* Off by default -- this table already has an
                    explicit checkbox column for selection, so a
                    plain row click ALSO selecting it is
                    redundant, and became an actual conflict once
                    rowCommands added an "Edit" trigger to the
                    same row (clicking to edit shouldn't also
                    flip selection). disableRowClickSelection is
                    the toolkit's own existing prop for this; this
                    switch just surfaces it as a live toggle. */}
                <Switch label="Click Row to Select" checked={rowClickToSelect} onChange={setRowClickToSelect} />
              </Toolbar.Right>
            </Toolbar>
          </Card.Header>
          <Card.Content layout="auto" paddingMode="sm">
            <DataTable
              id="demo-users-table"
              data={tableUsers}
              columns={columns}
              pagination={!continuousScroll}
              defaultPageSize={15}
              pageSizeOptions={[5, 10, 15, 25, 50]}
              containerHeight="auto"
              quickFilter
              densitySelector
              // Column show/hide (issue #340).
              columnVisibility
              // Real CSV export (issue #338) -- this used to be a
              // hand-rolled button in renderToolbarExtra below that
              // only showed a toast, no actual file. csvExport
              // renders its own built-in toolbar button, so the
              // fake one is gone; renderToolbarExtra now carries
              // only Reload Data, which has no toolkit-native
              // equivalent.
              csvExport
              csvExportFileName="users.csv"
              // Reload Data used to live in this Card's own header
              // Toolbar, in a separate row above the table entirely
              // -- moved into the same row search/density/
              // bulk-actions already share, per direct feedback
              // ("put the command buttons in the toolbar with
              // search"). No longer wrapped in <UIGroup> -- that
              // was for the segmented look of two adjacent buttons
              // (this one + the old fake Export CSV button); with
              // just Reload Data left, a plain <Button> is enough.
              //
              // Icon-only + title/aria-label (not a visible
              // label), matching the built-in toolbar-right
              // buttons right next to it (density/Export CSV/
              // Columns, issue #591/#595) -- this button sits in
              // the exact same connected row, so leaving it as
              // the one remaining icon+text control here would
              // reproduce the original #584/#591 "one button
              // doesn't match its siblings" look this whole
              // toolbar was already fixed for.
              // A constant "Reload Data" label now, not the old
              // state-dependent "Load Data"/"Reload Data" text --
              // that distinction only mattered as VISIBLE text;
              // once icon-only, a refresh icon reads the same
              // regardless of whether the table has ever loaded
              // (it (re)fetches from source either way), and a
              // constant name also avoids colliding with the
              // emptyState's own "Load Data" button below (both
              // visible at once while empty -- the two used to
              // be told apart by the toolbar button's 🔄 emoji
              // prefix, which no longer exists now that it's
              // icon-only; e2e/nav.ts's loadDemoTableData()
              // updated to match).
              renderToolbarExtra={() => (
                <Button size="sm" variant="outline" aria-label="Reload Data" title="Reload Data" icon={<RefreshCw size="1em" />} onClick={loadTableUsers} />
              )}
              rowKey={rec => rec.id}
              editable
              editSchema={userEditSchema}
              // Controlled -- the "Edit" trigger lives in
              // rowCommands below (direct visual feedback: a
              // separate synthetic column broke the co-grid's
              // own column alignment with the main table), and
              // rowCommands can only reach this via the same
              // controlled-state path its own "delete" handler
              // already uses, not CellContext.startEditingRow.
              editingKeys={editingUserKeys}
              onEditingKeysChange={setEditingUserKeys}
              onRowEditSave={(record, _index, next) => {
                // A real update (not a simulated toast-only
                // change) -- same "found via direct feedback
                // that a toast-only version left it unclear
                // whether the button was doing anything at all"
                // reasoning renderBulkActions' own delete button
                // below already applies.
                setTableUsers(prev => prev.map(u => (u.id === record.id ? { ...u, ...next } : u)));
                addToast({ type: 'success', message: `Saved ${next.name}`, priority: 'low' });
              }}
              onRowEditCancel={record => addToast({ type: 'info', message: `Discarded changes to ${record.name}`, priority: 'low' })}
              onRowClick={rec => addToast({ type: 'info', message: `Clicked ${rec.name}`, priority: 'low' })}
              rowCommands={[
                // Folded in alongside view/delete (direct visual
                // feedback) -- reuses rowCommands' own already-
                // correct button rendering/alignment instead of
                // a hand-rolled button in a separate column.
                // isVisible hides it once the row is already
                // being edited (its co-grid row's own Save/
                // Cancel are the way out of that state instead).
                // isDisabled, not isVisible -- direct feedback
                // ("when a row is in edit, do not hide the edit
                // command, just disable it to maintain layout"):
                // hiding it entirely shifted View/Delete's own
                // position depending on whether Edit was showing.
                { id: 'edit', label: 'Edit', icon: '✏️', isDisabled: record => editingUserKeys.includes(String(record.id)) },
                { id: 'view', label: 'View', icon: '👁️' },
                { id: 'delete', label: 'Delete', icon: '🗑️' },
              ]}
              rowSubtheme={rec =>
                rec.status === 'Inactive'
                  // Preset form: one of the four semantic subthemes.
                  ? 'error'
                  : rec.score >= 90
                  // Custom Partial<SubthemeColors> slice form: an
                  // arbitrary "top performer" highlight the four
                  // presets don't cover.
                  ? { background: 'rgba(139, 92, 246, 0.12)', border: 'rgba(139, 92, 246, 0.4)', color: 'rgb(109, 40, 217)' }
                  : undefined
              }
              selectable
              disableRowClickSelection={!rowClickToSelect}
              selectedKeys={selectedUserKeys}
              onSelectionChange={setSelectedUserKeys}
              renderBulkActions={(keys, actions) => (
                <>
                {/* Falls out of composing the already-independent
                    selection/editing key-sets (issue #545 section
                    6) -- zero new DataTable-level prop needed
                    beyond the startEditingRows action already
                    threaded through here. */}
                <Button size="sm" variant="outline" icon={<Pencil size="1em" />} onClick={() => actions.startEditingRows(keys)}>
                  Edit Selected
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  icon={<Trash2 size="1em" />}
                  onClick={() => {
                    // A REAL delete (not a simulated toast) --
                    // found via direct feedback that a
                    // toast-only version left it unclear whether
                    // the button was doing anything at all.
                    // Deleting every row reaches the SAME
                    // <DataTable>'s own emptyState below (no
                    // separate empty-only instance any more --
                    // see e2e/interactive-sweep.spec.ts's own
                    // comment on what that requires of the sweep
                    // itself), and "Reload Data" above restores
                    // the full set afterward.
                    setTableUsers(prev => prev.filter(u => !keys.includes(String(u.id))));
                    addToast({ type: 'warning', message: `Deleted ${keys.length} user(s)`, priority: 'medium' });
                    setSelectedUserKeys([]);
                  }}
                >
                  Delete Selected
                </Button>
                </>
              )}
              emptyState={
                <EmptyState>
                  <EmptyState.Icon>👥</EmptyState.Icon>
                  <EmptyState.Title>No team members to show</EmptyState.Title>
                  <EmptyState.Description>Load the demo dataset, or reload it if you've deleted everyone.</EmptyState.Description>
                  <EmptyState.Action>
                    <Button size="sm" variant="primary" icon={<Download size="1em" />} onClick={loadTableUsers}>Load Data</Button>
                  </EmptyState.Action>
                </EmptyState>
              }
            />
          </Card.Content>
        </Card>
      </div>
    ),
    EmptyState: (
      <>
        <EmptyState>
          <EmptyState.Icon>📭</EmptyState.Icon>
          <EmptyState.Title>No results found</EmptyState.Title>
          <EmptyState.Description>Try adjusting your search or filters, or create a new record.</EmptyState.Description>
          <EmptyState.Action>
            <Button variant="primary" onClick={() => addToast({ type: 'info', message: 'Create new record clicked' })}>Create Record</Button>
          </EmptyState.Action>
        </EmptyState>
      </>
    ),
    Filmstrip: (
      <VStack gap="md">
        <Text>
          Shares <code>&lt;TabStrip&gt;</code>'s own overflow-scroll detection and active-indicator theming — narrow the window to see the scroll arrows appear.
        </Text>
        <Filmstrip
          items={FILMSTRIP_ITEMS}
          defaultActiveId={FILMSTRIP_ITEMS[0].id}
          onChange={id => addToast({ type: 'info', message: `Selected ${id}`, priority: 'low' })}
        />
      </VStack>
    ),
    Gallery: (
      <VStack gap="md">
        <Text>
          Click any thumbnail to open the fullscreen <code>&lt;Viewer&gt;</code> lightbox (composes <code>&lt;ViewerContent&gt;</code> inside <code>&lt;Modal&gt;</code>) — arrow keys navigate, click the image to zoom, Escape closes only the viewer. Thumbnails defer via the same <code>&lt;DeferredContent&gt;</code> used elsewhere in this demo, not a second lazy-render mechanism.
        </Text>
        <Gallery items={GALLERY_ITEMS} columns="auto-fit" />
      </VStack>
    ),
    Heatmap: (
      <>
        <Heatmap
          title="Support tickets by day and hour"
          width={980}
          rows={['Mon', 'Tue', 'Wed', 'Thu', 'Fri']}
          columns={['9am', '11am', '1pm', '3pm', '5pm']}
          values={[
            [8, 14, 22, 18, 9],
            [6, 12, 19, 20, 11],
            [5, 10, 16, 15, 8],
            [9, 16, 24, 21, 12],
            [7, 11, 15, 13, 6],
          ]}
          formatValue={v => `${v} tickets`}
        />
        <ScaleLegend min={5} max={24} formatValue={v => `${v} tickets`} />
      </>
    ),
    LineChart: (
      <VStack gap="md">
        <LineChart
          title="Weekly signups over time"
          categories={['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5', 'Wk 6']}
          series={[
            { label: 'Free tier', values: [120, 145, 160, 210, 240, 260] },
            { label: 'Paid tier', values: [30, 42, 55, 60, 78, 95] },
          ]}
        />
        <LineChart
          title="Weekly signups by tier, stacked"
          variant="area"
          width={980}
          categories={['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5', 'Wk 6']}
          series={[
            { label: 'Free tier', values: [120, 145, 160, 210, 240, 260] },
            { label: 'Paid tier', values: [30, 42, 55, 60, 78, 95] },
          ]}
        />
      </VStack>
    ),
    Link: (
      <VStack gap="md">
        <Text>
          Colors itself from <code>--ai-color-primary-readable</code>/<code>-secondary-readable</code> — the theme's own hue, nudged for WCAG AA contrast rather than a fixed browser blue/purple. A plain hand-written <code>&lt;a&gt;</code> anywhere in this page picks up the same link/visited colors ambiently, with no class needed.
        </Text>
        <HStack gap="lg" wrap align="center">
          <Link href="#">Default (primary)</Link>
          <Link href="#" variant="secondary">Secondary variant</Link>
          <Link href="#" subtheme="error">Delete account (subtheme)</Link>
          <Link href="https://example.com" target="_blank">
            Opens in new tab (auto rel=&quot;noopener noreferrer&quot;)
          </Link>
        </HStack>
      </VStack>
    ),
    PieChart: (
      <>
        <PieChart
          title="Traffic by source"
          innerRadius={0.6}
          legendPosition="side"
          data={[
            { label: 'Organic search', value: 420 },
            { label: 'Direct', value: 210 },
            { label: 'Referral', value: 140 },
            { label: 'Social', value: 95 },
            { label: 'Email', value: 60 },
          ]}
        />
      </>
    ),
    Fieldset: (
      <VStack gap="lg">
        <Text>
          A labelled group of fields on a real <code>&lt;fieldset&gt;</code> and legend, so "Shipping address" is announced as a group instead of being a <code>&lt;div&gt;</code> with a heading. <code>disabled</code> disables every field inside, whatever the control: flip the switch to see inputs, selects, checkboxes and the date field all go inert together.
        </Text>
        <Switch label="Disable the group" checked={fieldsetDisabled} onChange={setFieldsetDisabled} />
        <Fieldset legend="Shipping address" disabled={fieldsetDisabled}>
          <Input name="fieldset-street" aria-label="Street" placeholder="Street" />
          <Input name="fieldset-city" aria-label="City" placeholder="City" />
          <Select
            name="fieldset-country"
            aria-label="Country"
            options={[
              { label: 'United States', value: 'us' },
              { label: 'United Kingdom', value: 'uk' },
            ]}
          />
          <DatePicker name="fieldset-delivery" aria-label="Delivery date" />
          <Checkbox name="fieldset-gift" label="This is a gift" />
        </Fieldset>
      </VStack>
    ),
    Meter: (
      <VStack gap="lg">
        <Text>
          A value within a known range, not a task getting done: it has no "complete", and a high reading can be good or bad. That is what separates it from <code>&lt;Progress&gt;</code>. <code>optimum</code> says which end is good, and <code>low</code>/<code>high</code> mark where the bands change.
        </Text>
        <VStack gap="md">
          <Meter aria-label="Disk usage" label="Disk usage (high is bad)" showValue value={meterValue} low={60} high={85} optimum={20} />
          <Meter aria-label="Password strength" label="Password strength (high is good)" showValue value={meterValue} low={30} high={70} optimum={100} />
          <Meter aria-label="Quota used" label="No bands: primary colour" showValue value={meterValue} size="sm" />
        </VStack>
        <HStack gap="sm">
          <Button size="sm" variant="outline" onClick={() => setMeterValue(v => Math.max(0, v - 10))}>-10</Button>
          <Button size="sm" variant="outline" onClick={() => setMeterValue(v => Math.min(100, v + 10))}>+10</Button>
        </HStack>
      </VStack>
    ),
    VuMeter: (
      <VStack gap="lg">
        <Text>
          A live level meter for a moving value: a scale filled green, amber, red by position, with an optional peak hold, backlog band, limit mark, alarm LED and readout. Unlike <code>&lt;Meter&gt;</code>, it is built for fast-changing data. Peak hold falls back to the current level on the first update after 3 s; it does not decay on a timer.
        </Text>
        <VStack gap="md">
          <VuMeter label="Input level" level={meterValue / 100} holdPeak live mark={0.8} value={`${meterValue}%`} />
          <VuMeter label="Queue depth" level={meterValue / 100} pressure={0.4} led={meterValue > 85} zone={meterValue > 85 ? 'error' : 'ok'} value="1.2k pkt/s" />
          <VuMeter label="Share of traffic" kind="share" size="sm" level={meterValue / 100} mark={0.5} />
        </VStack>
        <HStack gap="sm">
          <Button size="sm" variant="outline" onClick={() => setMeterValue(v => Math.max(0, v - 10))}>-10</Button>
          <Button size="sm" variant="outline" onClick={() => setMeterValue(v => Math.min(100, v + 10))}>+10</Button>
        </HStack>
      </VStack>
    ),
    Progress: (
      <VStack gap="sm">
        <Text size="xs" weight="semibold" tone="secondary">Determinate Progress Bar (`&lt;Progress&gt;`)</Text>
        <VStack gap="sm">
          <Progress id="demo-upload" aria-label="Upload progress" value={progressValue} subtheme="success" />
          <UIGroup>
            <Button size="sm" variant="outline" onClick={() => setProgressValue(v => Math.max(0, v - 10))}>-10%</Button>
            <Button size="sm" variant="outline" onClick={() => setProgressValue(v => Math.min(100, v + 10))}>+10%</Button>
          </UIGroup>
          {/* size="sm"/"md"/"lg" (bar thickness), isolated from the
              interactive default-size bar above. */}
          <Progress value={progressValue} size="sm" aria-label="Small progress bar" />
          <Progress value={progressValue} size="md" aria-label="Medium progress bar" />
          <Progress value={progressValue} size="lg" aria-label="Large progress bar" />
        </VStack>
      </VStack>
    ),
    ScaleLegend: { seeAlso: 'Heatmap', note: <>It renders the heatmap's color scale.</> },
    Skeleton: (
      <HStack gap="sm" align="center">
        <Skeleton shape="circle" width="2.5rem" height="2.5rem" />
        <VStack gap="xs">
          <Skeleton shape="text" width="9rem" />
          <Skeleton shape="text" width="6rem" />
        </VStack>
      </HStack>
    ),
    Sparkline: (
      <HStack gap="md" align="center">
        <Text as="span" size="sm" tone="secondary">Active users, last 7 periods</Text>
        <Sparkline values={[7200, 7400, 7350, 7800, 8050, 8200, 8420]} title="Active users trend, last 7 periods" />
      </HStack>
    ),
    Stat: (
      <VStack gap="md">
        <Text size="sm" tone="secondary">
          One metric: label, value, and how it moved. The change is read out in words ("Up 12.4% vs last week"), not just coloured, and <code>upIsGood</code> says which way is good news, so churn going down reads as green. Numbers format through <code>Intl</code> with the <code>locale</code>.
        </Text>
        <Grid columns={3} gap="md">
          <Stat label="Revenue" value={2020000} format={{ style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 }} delta={0.124} deltaLabel="vs last week" trend={[1.62, 1.7, 1.65, 1.78, 1.9, 1.85, 2.02]} />
          <Stat label="Churn" value={0.019} format={{ style: 'percent', maximumFractionDigits: 1 }} delta={-0.005} deltaFormat={{ style: 'percent', maximumFractionDigits: 1 }} upIsGood={false} deltaLabel="vs last month" trend={[2.6, 2.4, 2.5, 2.2, 2.1, 2.0, 1.9]} />
          <Stat label="Plan" value="Pro" />
        </Grid>
        <Grid columns={3} gap="md">
          <Stat label="Conversion rate" value={0.038} format={{ style: 'percent', maximumFractionDigits: 1 }} delta={-0.003} deltaFormat={{ style: 'percent', maximumFractionDigits: 1 }} deltaLabel="vs last week" />
          <Stat label="Open tickets" value={128} delta={0} />
          <Stat label="Gewicht (de-DE)" value={1234.5} locale="de-DE" format={{ style: 'unit', unit: 'kilogram' }} delta={12} deltaFormat={{ maximumFractionDigits: 0 }} />
        </Grid>
      </VStack>
    ),
    Spinner: (
      <HStack gap="md" align="center">
        <Spinner size="sm" />
        <Spinner size="md" subtheme="info" />
        <Spinner size="lg" subtheme="success" />
      </HStack>
    ),
    Stepper: (
      <VStack gap="md">
        <Text>
          Built on the same Tabs primitive as <code>&lt;TabStrip&gt;</code>. The "Confirm" step blocks forward navigation until the Profile step's own form reports valid — try clicking ahead before filling in a display name.
        </Text>
        <Stepper steps={STEPPER_STEPS} />
      </VStack>
    ),
    TabStrip: (
      <VStack gap="sm">
        <Text size="sm" tone="secondary">
          Arrow keys move between tabs. Each <code>TabStrip.Panel</code> is matched to its strip by <code>groupId</code>, so panels can live anywhere in the tree.
        </Text>
        <TabStrip id="catalog-tabstrip-demo" items={[{ id: 'details', label: 'Details' }, { id: 'activity', label: 'Activity' }, { id: 'settings', label: 'Settings' }]} />
        <TabStrip.Panel groupId="catalog-tabstrip-demo" value="details">
          <Block background="container" padding="md" radius="md">Order #1042 — 3 items, shipped to Portland.</Block>
        </TabStrip.Panel>
        <TabStrip.Panel groupId="catalog-tabstrip-demo" value="activity">
          <Block background="container" padding="md" radius="md">Shipped yesterday · Paid Monday · Placed last week.</Block>
        </TabStrip.Panel>
        <TabStrip.Panel groupId="catalog-tabstrip-demo" value="settings">
          <Block background="container" padding="md" radius="md">Email me when this order changes.</Block>
        </TabStrip.Panel>
      </VStack>
    ),
    Tree: (
      <VStack gap="md">
        <Text>
          Full WAI-ARIA Treeview keyboard nav (arrows, Home/End, type-ahead) comes for free — try clicking an item, then using the arrow keys.
        </Text>
        <div style={{ height: '14rem', overflowY: 'auto', border: '0.0625rem solid var(--ai-color-border, #e5e7eb)', borderRadius: 'var(--ai-radius-md)', padding: '0.5rem' }}>
          <Tree
            items={TREE_ITEMS}
            defaultExpandedIds={['src', 'components']}
            defaultSelectedId="card-tsx"
            onSelectChange={id => id && addToast({ type: 'info', message: `Selected ${id}`, priority: 'low' })}
          />
        </div>
      </VStack>
    ),

    // Form Controls
    Button: (
      <>
        <VStack gap="sm">
          <HStack gap="sm" wrap>
            <Button variant="primary" icon={<Rocket size="1em" />} trailingIcon={<ArrowRight size="1em" />} onClick={() => addToast({ type: 'info', message: 'Primary Button clicked!', priority: 'medium' })}>Primary Launch</Button>
            <Button variant="secondary" icon={<Settings size="1em" />} onClick={() => addToast({ type: 'info', message: 'Secondary Button clicked!', priority: 'low' })}>Secondary Settings</Button>
            <Button variant="outline" icon={<Zap size="1em" />} onClick={() => addToast({ type: 'info', message: 'Outline Button clicked!', priority: 'medium' })}>Outline Action</Button>
            <Button variant="danger" icon={<Trash2 size="1em" />} onClick={() => addToast({ type: 'error', message: 'Danger Button clicked!', priority: 'urgent' })}>Delete Record</Button>
            <Button variant="ghost" icon={<Star size="1em" />} onClick={() => addToast({ type: 'info', message: 'Ghost Button clicked!', priority: 'low' })}>Favorite</Button>
            <Button subtheme="success" icon={<CheckCircle2 size="1em" />} onClick={() => addToast({ type: 'success', message: 'Success Subtheme Button clicked!', priority: 'medium' })}>Success Verified</Button>
            <Button subtheme="warning" icon={<AlertTriangle size="1em" />} onClick={() => addToast({ type: 'warning', message: 'Warning Subtheme Button clicked!', priority: 'high' })}>Warning Alert</Button>
            <Button subtheme="info" icon={<Info size="1em" />} onClick={() => addToast({ type: 'info', message: 'Info Subtheme Button clicked!', priority: 'medium' })}>Info Details</Button>
          </HStack>
          {/* size="sm"/"md"/"lg", isolated from variant/subtheme --
              nothing above demonstrated the size prop at all. */}
          <HStack gap="sm" wrap align="center">
            <Button size="sm" variant="outline">Small</Button>
            <Button size="md" variant="outline">Medium</Button>
            <Button size="lg" variant="outline">Large</Button>
          </HStack>
          {/* Every subtheme on the two text-on-neutral variants (#1057): the
              axe test scans this matrix in light and dark mode. */}
          <HStack gap="sm" wrap align="center" data-ai-testid="button-subtheme-matrix">
            {(['error', 'success', 'warning', 'info'] as const).map(name => (
              <React.Fragment key={name}>
                <Button variant="outline" subtheme={name}>Outline {name}</Button>
                <Button variant="ghost" subtheme={name}>Ghost {name}</Button>
              </React.Fragment>
            ))}
          </HStack>
        </VStack>
      </>
    ),
    Calendar: (
      <VStack gap="sm">
        <Text size="xs" weight="semibold" tone="secondary">Inline Grid (`&lt;Calendar&gt;`) &amp; Time (`&lt;TimeField&gt;`)</Text>
        <Text size="sm" tone="secondary">
          <code>Calendar</code> is <code>DatePicker</code>'s own popover content, also usable standalone (inline, no popover) — paired here with <code>TimeField</code> for a full appointment slot. <code>minValue</code> demonstrates a real cutoff date (issue #377): every day before today is disabled, not just visually greyed out.
        </Text>
        {/* minValue={today(...)} (issue #377) -- react-aria-components' own
            min-date mechanism, already forwarded by this toolkit's Calendar
            (see CalendarProps.minValue's own JSDoc), just never demonstrated
            here before. defaultValue is `today` too, not a fixed literal like
            this page's other Calendar/DatePicker examples used to be (direct
            feedback: those must always open on the real current month, not a
            hardcoded date that silently drifts into the past) -- computing both
            from `today` also means defaultValue can never fall behind minValue
            itself as real time passes. */}
        <Calendar
          aria-label="Appointment date"
          minValue={today(getLocalTimeZone())}
          defaultValue={today(getLocalTimeZone())}
          onChange={value => addToast({ type: 'info', message: `Calendar date: ${value.toString()}`, priority: 'low' })}
        />
        <TimeField
          name="demoMeetingTime"
          label="Meeting Time"
          defaultValue={new Time(14, 30)}
          onChange={value => addToast({ type: 'info', message: `Meeting time: ${value?.toString() ?? '(cleared)'}`, priority: 'low' })}
        />
      </VStack>
    ),
    Combobox: (
      <>
        <Grid columns={2} gap="lg">
          <VStack gap="sm">
            <Text size="xs" weight="semibold" tone="secondary">Async Server Search (`onSearch`)</Text>
            <Text size="sm" tone="secondary">
              Type a name below — each keystroke is debounced 300ms, then resolved against a simulated 200ms server round-trip over Acme Analytics' own 250-person team directory (the same dataset the DataTable demo uses). The listbox, filtering, and keyboard navigation are hand-built on top of <code>Popover</code> purely for anchored positioning.
            </Text>
            <Combobox
              placeholder="Search users..."
              aria-label="Search users"
              searchDebounceMs={300}
              onSearch={async (query) => {
                await new Promise(resolve => setTimeout(resolve, 200));
                if (!query) return [];
                const q = query.toLowerCase();
                return dummyUsers
                  .filter(u => u.name.toLowerCase().includes(q))
                  .slice(0, 8)
                  .map(u => ({ label: `${u.name} (${u.email})`, value: String(u.id) }));
              }}
              onChange={(value) => {
                if (value) addToast({ type: 'info', message: `Selected user #${value}`, priority: 'low' });
              }}
            />
          </VStack>

          <VStack gap="sm">
            <Text size="xs" weight="semibold" tone="secondary">Multi-Select Tags (`multiple`)</Text>
            <Text size="sm" tone="secondary">
              Same component, <code>multiple</code> mode — selections render as removable chips instead of filling the input, the listbox stays open between picks, and Backspace on an empty query removes the last chip. <code>chipColor</code> colors chips per value — backend skills here use the <code>secondary</code> variant.
            </Text>
            <Combobox
              multiple
              placeholder="Add skills..."
              aria-label="Skills"
              defaultValue={['react', 'typescript', 'postgres']}
              chipColor={(value) => (['node', 'graphql', 'postgres', 'docker'].includes(value) ? { variant: 'secondary' } : undefined)}
              options={[
                { label: 'React', value: 'react' },
                { label: 'TypeScript', value: 'typescript' },
                { label: 'Node.js', value: 'node' },
                { label: 'GraphQL', value: 'graphql' },
                { label: 'PostgreSQL', value: 'postgres' },
                { label: 'Docker', value: 'docker' },
              ]}
              onChange={(value) => {
                addToast({ type: 'info', message: `Skills: ${(value as string[]).join(', ') || '(none)'}`, priority: 'low' });
              }}
            />
          </VStack>
        </Grid>
      </>
    ),
    DatePicker: (
      <VStack gap="sm">
        <Text size="xs" weight="semibold" tone="secondary">Popover Calendar (`&lt;DatePicker&gt;`)</Text>
        <Text size="sm" tone="secondary">
          Backed by <code>@internationalized/date</code>'s <code>CalendarDate</code>, not a raw JS <code>Date</code> — correct across timezones/DST by construction. Hosted in toolcrib's own <code>&lt;Popup&gt;</code>, not a react-aria-components popover.
        </Text>
        <DatePicker
          name="demoMeetingDate"
          label="Meeting Date"
          defaultValue={today(getLocalTimeZone())}
          onChange={value => addToast({ type: 'info', message: `Meeting date: ${value?.toString() ?? '(cleared)'}`, priority: 'low' })}
        />
      </VStack>
    ),
    DateRangePicker: (
      <VStack gap="sm">
        <Text size="sm" tone="secondary">
          Type into either end, or open the calendar and click a start then an end day. One Form-bound <code>{'{ start, end }'}</code> value, never an end before its start.
        </Text>
        <DateRangePicker
          name="demoTripDates"
          label="Trip Dates"
          defaultValue={{ start: today(getLocalTimeZone()), end: today(getLocalTimeZone()).add({ days: 4 }) }}
          onChange={value => addToast({ type: 'info', message: value ? `Trip: ${value.start.toString()} to ${value.end.toString()}` : 'Trip dates cleared', priority: 'low' })}
        />
      </VStack>
    ),
    FileUpload: (
      <VStack gap="sm">
        <Text size="sm" tone="secondary">
          Drop a few images (or click to browse) — max 4 files, 2 MB each. The upload transport below is entirely simulated (staged progress ticks, ~20% chance of a failure to show the Retry action) since toolcrib takes no opinion on the backend protocol: <code>onUpload</code> is just a consumer-supplied <code>(file, onProgress) =&gt; Promise&lt;void&gt;</code>.
        </Text>
        <div style={{ maxWidth: '28rem' }}>
          <FileUpload
            accept="image/*"
            maxFiles={4}
            maxSizeBytes={2 * 1024 * 1024}
            onUpload={(file, onProgress) =>
              new Promise<void>((resolve, reject) => {
                let pct = 0;
                const tick = () => {
                  pct += 20;
                  onProgress(Math.min(pct, 100));
                  if (pct < 100) {
                    setTimeout(tick, 250);
                  } else if (Math.random() < 0.2) {
                    reject(new Error('Simulated network error'));
                  } else {
                    addToast({ type: 'success', message: `${file.name} uploaded`, priority: 'low' });
                    resolve();
                  }
                };
                setTimeout(tick, 250);
              })
            }
          />
        </div>
      </VStack>
    ),
    Form: (
      <>
        <Form
          id="profile-form"
          schema={userProfileSchema}
          initialValues={{ username: '', email: '', country: '', role: 'editor', contactPref: 'email', startDate: today(getLocalTimeZone()), notifications: true, agreeTerms: false }}
          onSubmit={values => {
            addToast({ type: 'success', message: `User ${values.username} created successfully! (Contact: ${values.contactPref})` });
          }}
        >
          <FormField name="username" label="Username" helperText="Unique username handle">
            <Input placeholder="johndoe" />
          </FormField>

          <FormField name="email" label="Email Address">
            <Input type="email" placeholder="john@example.com" />
          </FormField>

          <FormField name="country" label="Country" helperText="Type to filter the list">
            <Combobox options={COUNTRY_OPTIONS} placeholder="Search countries..." />
          </FormField>

          <FormField name="role" label="Role Level">
            <Select
              options={[
                { label: 'Administrator', value: 'admin' },
                { label: 'Content Editor', value: 'editor' },
                { label: 'Viewer Only', value: 'viewer' },
              ]}
            />
          </FormField>

          <FormField name="contactPref" label="Preferred Contact Method">
            <RadioGroup
              name="contactPref"
              direction="horizontal"
              options={[
                { label: 'Email', value: 'email' },
                { label: 'SMS Text', value: 'sms' },
                { label: 'Phone Call', value: 'phone' },
              ]}
            />
          </FormField>

          <FormField name="startDate" label="Start Date" helperText="Zod-validated via z.instanceof(CalendarDate) — the same DatePicker as the standalone demo below, now wired into this form's own validation and submit values">
            {/* aria-label, not label -- FormField already
                renders "Start Date" visibly above; DatePicker's
                own `label` would render a second, visually
                duplicate one since its composite date-segment
                structure can't pick up FormField's plain
                htmlFor association the way a single <input id>
                can. */}
            <DatePicker aria-label="Start Date" />
          </FormField>

          <FormField name="notifications">
            <Switch name="notifications" label="Enable Email Notifications" />
          </FormField>

          <FormField name="agreeTerms">
            <Checkbox name="agreeTerms" label="I agree to terms and conditions" />
          </FormField>

          <FormField name="bio" label="Short Bio (Optional)">
            <Textarea placeholder="Tell us about yourself..." />
          </FormField>

          <FormError />

          <Card.Actions>
            <SubmitButton>Save Profile</SubmitButton>
          </Card.Actions>
        </Form>
      </>
    ),
    Input: (
      <VStack gap="sm">
        <Text size="xs" weight="semibold" tone="secondary">Input Sections (`leadingSection` / `trailingSection`, password reveal)</Text>
        <VStack gap="sm">
          <Input aria-label="Search people" placeholder="Search people..." leadingSection={<Search size="1em" />} clearable value={inputSectionsQuery} onChange={e => setInputSectionsQuery(e.target.value)} />
          <Input aria-label="Price" placeholder="0.00" leadingSection="$" trailingSection="USD" inputMode="decimal" />
          <div style={{ display: 'grid', width: '100%' }}>
            <UIGroup>
              <Input aria-label="Website" placeholder="acme" leadingSection="https://" trailingSection=".com" />
              <Button variant="outline">Check</Button>
            </UIGroup>
          </div>
          <Input aria-label="Password" type="password" placeholder="Password" autoComplete="new-password" />
        </VStack>
      </VStack>
    ),
    Label: (
      <VStack gap="sm" align="start">
        <Text size="xs" weight="semibold" tone="secondary">Standalone Form Label (`&lt;Label&gt;`)</Text>
        <Label htmlFor="demo-remember-me">
          {/* Native on purpose: this demo shows Label wrapping any control. */}
          {/* eslint-disable-next-line toolcrib-internal/prefer-toolcrib-component */}
          <input id="demo-remember-me" type="checkbox" />
          <span>Remember me on this device</span>
        </Label>
        <Text size="xs" tone="secondary">
          Same component <code>FormField</code>'s own label uses internally — clicking the text toggles the checkbox, without hand-rolling the wrapping/`htmlFor` association.
        </Text>
      </VStack>
    ),
    Listbox: (
      <>
        <Grid columns={2} gap="lg">
          <VStack gap="sm">
            <Text size="xs" weight="semibold" tone="secondary">Keyboard-Navigable Picker with a Custom `render` Slot</Text>
            <Text size="sm" tone="secondary">
              Extracted from <code>&lt;Combobox&gt;</code>'s own internals — Listbox owns no keyboard state itself, so the input below drives <code>activeIndex</code> and <code>aria-activedescendant</code> the same way Combobox already does internally.
            </Text>
            <Input
              value={listboxQuery}
              placeholder="Filter teammates..."
              clearable
              aria-controls="demo-listbox-team"
              aria-activedescendant={listboxActiveIndex !== undefined ? `demo-listbox-team-option-${listboxActiveIndex}` : undefined}
              onChange={e => {
                setListboxQuery(e.target.value);
                setListboxActiveIndex(undefined);
              }}
              onKeyDown={e => {
                const filtered = TEAM_MEMBERS.filter(m => m.label.toLowerCase().includes(listboxQuery.toLowerCase()));
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setListboxActiveIndex(i => Math.min(filtered.length - 1, (i ?? -1) + 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setListboxActiveIndex(i => Math.max(0, (i ?? 0) - 1));
                } else if (e.key === 'Enter' && listboxActiveIndex !== undefined) {
                  e.preventDefault();
                  const opt = filtered[listboxActiveIndex];
                  if (opt) {
                    setListboxSelected(opt.value);
                    setListboxQuery('');
                    setListboxActiveIndex(undefined);
                    addToast({ type: 'info', message: `Assigned to ${opt.label}`, priority: 'low' });
                  }
                }
              }}
            />
            <div style={{ background: 'var(--ai-color-surface-container)', borderRadius: 'var(--ai-radius-md)' }}>
              <Listbox
                id="demo-listbox-team"
                options={TEAM_MEMBERS.filter(m => m.label.toLowerCase().includes(listboxQuery.toLowerCase()))}
                activeIndex={listboxActiveIndex}
                selectedValues={listboxSelected ? [listboxSelected] : []}
                aria-label="Teammates"
                onSelect={opt => {
                  setListboxSelected(opt.value);
                  setListboxQuery('');
                  setListboxActiveIndex(undefined);
                  addToast({ type: 'info', message: `Assigned to ${opt.label}`, priority: 'low' });
                }}
              />
            </div>
          </VStack>

          <VStack gap="sm">
            <Text size="xs" weight="semibold" tone="secondary">Click-Only Multi-Select (`multiSelectable`, no input)</Text>
            <Text size="sm" tone="secondary">
              No keyboard state needed when there's no search box driving it — each click just toggles membership in <code>selectedValues</code>, the shape a "Visible Columns" quick-picker needs.
            </Text>
            <div style={{ background: 'var(--ai-color-surface-container)', borderRadius: 'var(--ai-radius-md)' }}>
              <Listbox
                id="demo-listbox-columns"
                options={TABLE_COLUMN_OPTIONS}
                selectedValues={visibleColumns}
                multiSelectable
                aria-label="Visible table columns"
                onSelect={opt => {
                  setVisibleColumns(cols =>
                    cols.includes(opt.value) ? cols.filter(c => c !== opt.value) : [...cols, opt.value]
                  );
                }}
              />
            </div>
            <Text size="xs" tone="secondary">
              Visible: {visibleColumns.length ? visibleColumns.join(', ') : '(none)'}
            </Text>
          </VStack>
        </Grid>
      </>
    ),
    Pagination: (
      <VStack gap="sm">
        <Text>
          Same controlled/uncontrolled contract as <code>DataTable</code>'s own paging (<code>page</code>/<code>defaultPage</code>/<code>onPageChange</code>), usable anywhere a page needs paging without a table attached.
        </Text>
        <Pagination
          totalItems={80}
          pageSize={10}
          page={paginationPage}
          onPageChange={page => setPaginationPage(page)}
        />
        <Text size="xs" tone="secondary">Current page: {paginationPage}</Text>
        {/* size="md"/"lg" -- the row above only ever demonstrated
            the default size="sm". All three stay in sync since
            they're bound to the same controlled page state. */}
        <VStack gap="sm">
          <Pagination
            totalItems={80}
            pageSize={10}
            size="md"
            page={paginationPage}
            onPageChange={page => setPaginationPage(page)}
          />
          <Pagination
            totalItems={80}
            pageSize={10}
            size="lg"
            page={paginationPage}
            onPageChange={page => setPaginationPage(page)}
          />
        </VStack>
      </VStack>
    ),
    RadioGroup: { seeAlso: 'Form', note: <>The profile form's "Preferred Contact Method" field.</> },
    RangeCalendar: (
      <VStack gap="sm">
        <Text size="sm" tone="secondary">
          Click a start day, then an end day (or use the arrow keys and Enter). The two ends take the primary fill; the days between are tinted.
        </Text>
        <RangeCalendar
          name="demoBookingRange"
          aria-label="Booking range"
          defaultValue={{ start: today(getLocalTimeZone()).add({ days: 2 }), end: today(getLocalTimeZone()).add({ days: 6 }) }}
          onChange={value => addToast({ type: 'info', message: `Booked ${value.start.toString()} to ${value.end.toString()}`, priority: 'low' })}
        />
      </VStack>
    ),
    RangeSlider: (
      <VStack gap="sm">
        <Text size="xs" weight="semibold" tone="secondary">Two-Thumb Range (`&lt;RangeSlider&gt;`) — ${priceRange[0]} to ${priceRange[1]}</Text>
        <RangeSlider aria-label="Price" min={0} max={1000} step={10} minStepsBetweenThumbs={5} value={priceRange} onChange={setPriceRange} />
        <Text size="xs" weight="semibold" tone="secondary">Vertical with detents (`orientation="vertical"`, `overrides=&#123;&#123; detents: setTo(&#123; mode: 'on' &#125;) &#125;&#125;`)</Text>
        <div style={{ height: '10rem' }}>
          <RangeSlider aria-label="Comfort band" orientation="vertical" min={0} max={12} step={1} defaultValue={[4, 9]} overrides={{ detents: setTo({ mode: 'on' }) }} />
        </div>
      </VStack>
    ),
    CheckboxGroup: (
      <VStack gap="md">
        <Text size="sm" tone="secondary">
          One array-valued field for a set of checkboxes. The value lists checked options in their listed order; with <code>maxSelected</code>, the unchecked boxes lock at the limit until one is unchecked.
        </Text>
        <Grid columns={2} gap="md">
          <CheckboxGroup
            label="Toppings (pick up to 2)"
            maxSelected={2}
            defaultValue={['cheese']}
            options={[
              { value: 'cheese', label: 'Cheese' },
              { value: 'olives', label: 'Olives' },
              { value: 'peppers', label: 'Peppers', helperText: 'Mild' },
              { value: 'anchovies', label: 'Anchovies', helperText: 'Out of stock', disabled: true },
            ]}
          />
          <CheckboxGroup
            label="Notify me on"
            direction="horizontal"
            defaultValue={['mon', 'fri']}
            options={['mon', 'tue', 'wed', 'thu', 'fri'].map(d => ({ value: d, label: d[0].toUpperCase() + d.slice(1) }))}
          />
        </Grid>
      </VStack>
    ),
    Checkbox: (
      <VStack gap="sm" align="start">
        <Text size="sm" tone="secondary">
          Outside a <code>Form</code> it keeps its own state (<code>defaultChecked</code>); inside one, <code>name</code> binds it to the field. <code>onChange</code> gets the new <code>boolean</code>, the same as <code>Switch</code>.
        </Text>
        <Checkbox label="Email me a receipt" defaultChecked onChange={on => addToast({ type: 'info', message: `Receipt ${on ? 'on' : 'off'}`, priority: 'low' })} />
        <Checkbox label="Keep me signed in" />
      </VStack>
    ),
    Switch: (
      <VStack gap="sm" align="start">
        <Text size="sm" tone="secondary">
          The same binding rules as <code>Checkbox</code>, for a setting that takes effect immediately. <code>onChange</code> gets the new <code>boolean</code> directly.
        </Text>
        <Switch label="Dark sidebar" onChange={on => addToast({ type: 'info', message: `Dark sidebar ${on ? 'on' : 'off'}`, priority: 'low' })} />
        <Switch label="Auto-save drafts" defaultChecked />
      </VStack>
    ),
    Textarea: (
      <VStack gap="sm">
        <Text size="sm" tone="secondary">
          Multi-line text with the same sizes and theme slice as <code>Input</code>, so the two line up in one form.
        </Text>
        <Textarea aria-label="Release notes" placeholder="What changed in this release?" rows={4} />
        <Textarea aria-label="Payload (JSON)" font="mono" rows={3} defaultValue={'{ "id": 42, "status": "shipped" }'} />
        <Grid columns={2} gap="md">
          <Textarea aria-label="Small note" size="sm" placeholder={'size="sm"'} />
          <Textarea aria-label="Large note" size="lg" placeholder={'size="lg"'} />
        </Grid>
        <Text size="sm" tone="secondary">
          <code>autosize</code> grows the field between <code>minRows</code> and <code>maxRows</code>; <code>showCount</code> with <code>maxLength</code> adds a "12 / 280" counter.
        </Text>
        <Textarea aria-label="Comment" autosize minRows={2} maxRows={6} placeholder="Grows as you type, then scrolls" />
        <Textarea aria-label="Bio" showCount maxLength={280} defaultValue="Hello" />
      </VStack>
    ),
    FormField: { seeAlso: 'Form', note: <>Every field in the profile form: each wraps one control with its label, helper text and error.</> },
    FormError: { seeAlso: 'Form', note: <>The profile form's summary banner, above Save Profile, shown whenever the form has validation errors.</> },
    SubmitButton: { seeAlso: 'Form', note: <>The profile form's Save Profile button, disabled while the form submits.</> },
    OTPField: (
      <VStack gap="md">
        <Text size="sm" tone="secondary">
          Type, paste a whole code into any cell, or let the phone autofill it from an SMS (<code>autocomplete=&quot;one-time-code&quot;</code>). Backspace steps back; <code>onComplete</code> fires once every cell is filled.
        </Text>
        <Grid columns={2} gap="md">
          <OTPField label="Verification code" onComplete={code => addToast({ type: 'success', message: `Code ${code} entered`, priority: 'low' })} />
          <OTPField label="PIN" length={4} mask />
        </Grid>
        <OTPField label="Invite code" length={5} mode="alphanumeric" />
      </VStack>
    ),
    NumberField: (
      <VStack gap="md">
        <Text size="sm" tone="secondary">
          Steppers, arrow keys (Home/End jump to the limits), min/max clamping on commit, and <code>Intl.NumberFormat</code> display. The value stays a plain number: the percent field below holds <code>0.15</code>, and inside a <code>Form</code> the schema gets a real <code>number</code>.
        </Text>
        <Grid columns={3} gap="md">
          <NumberField label="Quantity" defaultValue={1} min={1} max={99} />
          <NumberField label="Price" defaultValue={24.99} formatOptions={{ style: 'currency', currency: 'USD' }} min={0} />
          <NumberField label="Discount" defaultValue={0.15} step={0.05} min={0} max={1} formatOptions={{ style: 'percent' }} />
        </Grid>
        <NumberField label="Gewicht (de-DE)" locale="de-DE" defaultValue={1250.5} formatOptions={{ style: 'unit', unit: 'kilogram', maximumFractionDigits: 1 }} />
      </VStack>
    ),
    Rating: (
      <VStack gap="sm">
        <Text size="xs" weight="semibold" tone="secondary">Star Rating (`&lt;Rating&gt;`)</Text>
        <Text size="sm" tone="secondary">
          Built on a real radio group — keyboard operability and <code>aria-checked</code> semantics, not a row of clickable spans.
        </Text>
        <Rating
          name="demoRating"
          aria-label="Star rating"
          value={ratingValue}
          onChange={value => {
            setRatingValue(value);
            addToast({ type: 'info', message: `Rated ${value} of 5`, priority: 'low' });
          }}
        />
        <Text size="xs" tone="secondary">Read-only (fractional fill):</Text>
        <Rating readOnly value={3.5} />
      </VStack>
    ),
    Select: { seeAlso: 'Form', note: <>The profile form's "Role Level" field.</> },
    Slider: (
      <VStack gap="sm">
        <Text size="xs" weight="semibold" tone="secondary">Interactive Range Slider (`&lt;Slider&gt;`)</Text>
        <Slider aria-label="Interactive range slider" defaultValue={65} onChange={val => addToast({ type: 'info', message: `Slider value changed to ${val}%`, priority: 'low' })} />
        <Text size="xs" weight="semibold" tone="secondary">Fader cap with detents (`overrides=&#123;&#123; thumb: setTo(&#123; shape: 'cap', size: 'md' &#125;), detents: setTo(&#123; mode: 'on' &#125;) &#125;&#125;`)</Text>
        <Slider aria-label="Stepped fader" min={0} max={10} step={1} defaultValue={4} overrides={{ thumb: setTo({ shape: 'cap', size: 'md' }), detents: setTo({ mode: 'on' }) }} />
        <Text size="xs" weight="semibold" tone="secondary">Vertical (`orientation="vertical"`): fills its container's height</Text>
        <HStack gap="lg">
          <div style={{ height: '10rem' }}>
            <Slider aria-label="Channel 1 fader" orientation="vertical" defaultValue={70} overrides={{ thumb: setTo({ shape: 'cap', size: 'md' }) }} />
          </div>
          <div style={{ height: '10rem' }}>
            <Slider aria-label="Channel 2 fader" orientation="vertical" min={0} max={8} step={1} defaultValue={3} overrides={{ thumb: setTo({ shape: 'cap', size: 'md' }), detents: setTo({ mode: 'on' }) }} />
          </div>
          <div style={{ height: '10rem' }}>
            <Slider aria-label="Channel 3 level" orientation="vertical" defaultValue={40} />
          </div>
        </HStack>
      </VStack>
    ),
    ThemeEditor: (
      <VStack gap="sm">
        <Text size="sm" tone="secondary">
          The editor lives in the drawer behind the 🎨 button in this page's header, where it restyles the whole page live.
        </Text>
        <div>
          <Button variant="outline" onClick={() => aiBus.openDrawer('theme-editor-panel')}>Open the Theme Designer</Button>
        </div>
      </VStack>
    ),
    TimeField: { seeAlso: 'Calendar', note: <>Paired with the inline calendar for a full appointment slot.</> },
    Toggle: (
      <VStack gap="sm">
        <Text size="xs" weight="semibold" tone="secondary">Toggle & Connected ToggleGroup (`&lt;Toggle&gt;` / `&lt;ToggleGroup&gt;`)</Text>
        <VStack gap="sm">
          <Toggle name="favorite" onPressedChange={pressed => addToast({ type: 'info', message: `Favorite ${pressed ? 'enabled' : 'disabled'}`, priority: 'low' })}>⭐ Favorite</Toggle>
          <ToggleGroup
            name="text-align"
            type="single"
            defaultValue="left"
            options={[
              { value: 'left', label: '◀ Left' },
              { value: 'center', label: '● Center' },
              { value: 'right', label: '▶ Right' },
            ]}
            onChange={val => addToast({ type: 'info', message: `Alignment: ${val}`, priority: 'low' })}
          />
        </VStack>
      </VStack>
    ),
    ToggleGroup: { seeAlso: 'Toggle', note: <>The connected alignment group under the single toggle.</> },
  };

  // The infrastructure every component is wired into -- the "what you get
  // out of the box" half of the Catalog.
  const systemAreas: SystemArea[] = [
    {
      id: 'theme',
      title: 'Theme engine',
      summary: <>Every color is derived from one base hue through HSV harmonies, and text colors are computed to meet WCAG contrast targets rather than picked by hand. Themes can be saved, restored, exported and imported, rendered server-side, and edited live by end users.</>,
      parts: ['ThemeProvider', 'useTheme', 'ThemeEditor', 'presetThemes', 'themePersistence', 'themeFileTransfer', 'serverThemeCSS', 'livingColor'],
      demo: (
        <VStack gap="sm">
          <div>
            <Button variant="outline" onClick={() => aiBus.openDrawer('theme-editor-panel')}>Open the Theme Designer</Button>
          </div>
          <VStack gap="sm">
            <div
              className="ai-living-accent"
              style={{
                padding: 'var(--ai-padding-md, 0.5rem)',
                borderRadius: 'var(--ai-radius-md, 0.375rem)',
                color: 'var(--ai-color-on-primary, #ffffff)',
                textAlign: 'center',
                fontSize: '0.875rem',
              }}
            >
              .ai-living-accent
            </div>
            <div
              className="ai-living-glow"
              style={{
                padding: 'var(--ai-padding-md, 0.5rem)',
                borderRadius: 'var(--ai-radius-md, 0.375rem)',
                textAlign: 'center',
                fontSize: '0.875rem',
              }}
            >
              .ai-living-glow
            </div>
          </VStack>
        </VStack>
      ),
    },
    {
      id: 'styling',
      title: 'Styling model',
      summary: <>No component accepts <code>className</code> or <code>style</code>. Visual changes go through typed <code>overrides</code> resolved against each component's theme slice, subthemes and color variants, and <code>StyleDomainProvider</code> for a whole subtree, so an AI can't restyle one instance into drifting from the rest.</>,
      parts: ['overrides', 'ThemeSlice', 'useSliceOverrides', 'StyleDomainProvider', 'subtheme', 'colorVariant', 'controlSize', 'radius', 'padding', 'shadow', 'typography'],
      demo: (
        <Grid columns={2} gap="lg">
          <Card overrides={{ spacing: setTo({ step: 'sm' }), headerPaint: setTo({ paint: 'tone' }) }}>
            <Card.Header>Per-Instance Override (`overrides`)</Card.Header>
            <Card.Content>
              <Text>
                This Card passes <code>overrides={'{'}{'{'} padding: 'sm', headerStyle: 'subtle-bg' {'}'}{'}'}</code> — a sparse CSS-variable patch applied only to this Card's own root node, leaving every other Card (and the global Theme Editor's Card slice) untouched.
              </Text>
            </Card.Content>
          </Card>

          <StyleDomainProvider subtheme="error">
            <Card>
              <Card.Header>Style Domain (`&lt;StyleDomainProvider&gt;`)</Card.Header>
              <Card.Content>
                <Text>
                  This Card sets no <code>overrides.subtheme</code> of its own — its error-coloured border comes entirely from the ancestor <code>&lt;StyleDomainProvider subtheme="error"&gt;</code> wrapping it, via React Context (not CSS inheritance, so it still reaches components that render through a portal).
                </Text>
              </Card.Content>
            </Card>
          </StyleDomainProvider>
        </Grid>
      ),
    },
    {
      id: 'font-size',
      title: 'Font size ladder',
      summary: <>One master font size drives a five-step ladder (<code>--ai-font-size-xs</code> to <code>-xl</code>); the Text ramp and the control sizes are read from it. Every row below comes from <code>fontDegrees</code> at the current master font size.</>,
      parts: ['FONT_RATIOS', 'fontSizeVariables', 'fontDegrees', 'masterFontSize'],
      demo: (
        <VStack gap="sm">
          {fontDegrees(typographyState.masterFontSize.value).map((row) => (
            <div key={row.name} style={{ display: 'flex', gap: 'var(--ai-space-md)', alignItems: 'baseline' }}>
              <code>{row.name}</code>
              <strong>{row.px}</strong>
              <span style={{ fontSize: `var(${row.name})` }}>{row.sample}</span>
            </div>
          ))}
        </VStack>
      ),
    },
    {
      id: 'layout',
      title: 'Layout domains',
      summary: <>Components know where they sit. Inside a <code>UIGroup</code> or a <code>Splitter</code> panel they square off the right corners automatically, and overlays stack on a managed z-index scale instead of ad-hoc numbers.</>,
      parts: ['UIGroup', 'LayoutDomainContext', 'useCornerSquaring', 'zIndex', 'zIndexStack', 'responsive'],
    },
    {
      id: 'event-bus',
      title: 'Event bus',
      summary: <>A strongly-typed <code>aiBus</code> connects components that have no parent-child relationship: open any modal, drawer or palette by id, fire toasts, and observe every interaction. The live monitor at the bottom of this page is subscribed to all of it.</>,
      parts: ['aiBus', 'useAIEvent', 'useAnyAIEvent', 'useInteractionAnalytics'],
      demo: (
        <HStack gap="sm" wrap>
          <Button variant="outline" onClick={() => aiBus.openCommandPalette('global-command-palette')}>aiBus.openCommandPalette(…)</Button>
          <Button variant="outline" onClick={() => aiBus.openDrawer('theme-editor-panel')}>aiBus.openDrawer(…)</Button>
          <Button variant="outline" onClick={() => aiBus.showToast('Sent over the bus', 'info')}>aiBus.showToast(…)</Button>
        </HStack>
      ),
    },
    {
      id: 'observers',
      title: 'Shared observers',
      summary: <>Resize, visibility and DOM-mutation tracking share one pooled observer per kind, instead of every component creating its own. <code>DataTable</code>'s adaptive height and <code>DeferredContent</code>'s off-screen skipping both run on it.</>,
      parts: ['getObserverManager','useAdaptiveSize', 'useMutationObserver', 'useInView', 'useViewportSize'],
    },
    {
      id: 'forms',
      title: 'Form engine',
      summary: <>A Zod schema drives validation, touched-state and error display, and <code>onSubmit</code> receives the schema's parsed output (coerced numbers, transformed values), not raw field strings.</>,
      parts: ['Form', 'FormField', 'FormError', 'useFormContext', 'SubmitButton'],
      demo: (
        <VStack gap="md">
          <Text>
            The <code>Form</code> component provides automatic Zod 4 schema validation, field registration, error layout, and touched field tracking without prop-drilling.
          </Text>
          <VStack gap="sm">
            <div style={{ padding: '0.75rem', background: 'var(--ai-color-surface-container)', borderRadius: 'var(--ai-radius-sm)' }}>
              <strong>Strongly-Typed Event Bus:</strong> Form submission and error states automatically emit <code>form:submitted</code> and <code>form:errored</code> events.
            </div>
            <div style={{ padding: '0.75rem', background: 'var(--ai-color-surface-container)', borderRadius: 'var(--ai-radius-sm)' }}>
              <strong>Theme Spacing:</strong> Every <code>&lt;FormField&gt;</code> automatically applies <code>marginBottom: var(--ai-margin-gap)</code>.
            </div>
          </VStack>
        </VStack>
      ),
    },
    {
      id: 'toasts',
      title: 'Toast subsystem',
      summary: <>Stacked, swipe-dismissable, priority-aware notifications, fired from anywhere with <code>useToastActions()</code> or over the event bus. <code>useToast()</code> also exposes the live list, for components that render it.</>,
      parts: ['useToastActions', 'useToast', 'aiBus.showToast', 'aiBus.showToastPromise', 'ToastSlice'],
      demo: (
        <VStack gap="md">
          <Text>Dispatch notifications via <code>useToastActions()</code> or cross-tree via <code>aiBus.emit('toast:shown', ...)</code>.</Text>
          <UIGroup>
            <Button variant="primary" onClick={() => aiBus.showToast('Informational message', 'info')}>
              Fire Info Toast
            </Button>
            <Button subtheme="success" onClick={() => aiBus.showToast('Success notification!', 'success', 'high')}>
              Fire Success Toast
            </Button>
            <Button subtheme="warning" onClick={() => aiBus.showToast('Warning: Check parameters', 'warning', 'high')}>
              Fire Warning Toast
            </Button>
            <Button subtheme="error" onClick={() => aiBus.showToast('Critical System Failure', 'error', 'urgent')}>
              Fire Urgent Error Toast
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                addToast({
                  type: 'error',
                  message: 'Connection lost',
                  sticky: true,
                  actions: [{ label: 'Retry', onClick: () => addToast({ type: 'success', message: 'Reconnected!' }) }],
                })
              }
            >
              Fire Sticky Toast w/ Action
            </Button>
          </UIGroup>
          <UIGroup>
            <Button
              variant="secondary"
              onClick={() =>
                aiBus.showToastPromise(new Promise<string>(resolve => setTimeout(() => resolve('report.pdf'), 1500)), {
                  loading: 'Saving report…',
                  success: file => `Saved ${file}`,
                  error: 'Save failed',
                })
              }
            >
              Save (promise toast)
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                aiBus
                  .showToastPromise(new Promise<never>((_, reject) => setTimeout(() => reject(new Error('network timeout')), 1500)), {
                    loading: 'Uploading…',
                    success: 'Uploaded',
                    error: e => `Upload failed: ${(e as Error).message}`,
                  })
                  // The helper returns the promise; handle the rejection like any caller would.
                  .catch(() => {})
              }
            >
              Upload (fails)
            </Button>
          </UIGroup>

          <HStack gap="sm">
            {/* Native <label>, not <span> -- this Select's own
                trigger renders as role="combobox", which
                (unlike role="button") doesn't derive its
                accessible name from visible content, only from
                an aria-label/aria-labelledby or an associated
                <label> (axe: button-name). */}
            <label htmlFor="toast-anchor-select" style={{ fontWeight: 'var(--ai-font-weight-semibold)', fontSize: '0.875rem' }}>Toast Anchor Position:</label>
            <Select
              id="toast-anchor-select"
              defaultValue="top-right"
              onChange={val => setAnchor(val as any)}
              options={[
                { label: 'Top Right', value: 'top-right' },
                { label: 'Top Left', value: 'top-left' },
                { label: 'Bottom Right', value: 'bottom-right' },
                { label: 'Bottom Left', value: 'bottom-left' },
                { label: 'Top Center', value: 'top-center' },
                { label: 'Bottom Center', value: 'bottom-center' },
              ]}
            />
          </HStack>
        </VStack>
      ),
    },
    {
      id: 'motion',
      title: 'Motion',
      summary: <>Shared animation tokens and presets drive every enter/exit and state transition, and all of it honors the user's reduced-motion preference. Overlays play real exit animations before they unmount.</>,
      parts: ['animation', 'animationKeyframes', 'reducedMotion'],
    },
    {
      id: 'resilience',
      title: 'Resilience',
      summary: <>A render crash in one widget shows a fallback instead of taking down the page, and long off-screen content skips layout and paint until it's scrolled into view.</>,
      parts: ['AIErrorBoundary', 'DeferredContent'],
      demo: (
        <VStack gap="sm">
          <Text size="xs" weight="semibold" tone="secondary">Catch Render Crashes (`&lt;AIErrorBoundary&gt;`)</Text>
          <VStack gap="sm">
            <Text size="sm" tone="secondary">
              Wraps a subtree so a render error there shows a fallback instead of crashing the whole page — the same boundary <code>Modal</code>/<code>Drawer</code>/<code>AlertDialog</code> already wrap their own content in internally. It also emits <code>error:boundary</code> on the bus (see this card's top-right toast — that subscription is separate from the log panel below, forwarding just this one event as a real app would).
            </Text>
            <div style={{ background: 'var(--ai-color-surface-container)', padding: '0.75rem', borderRadius: 'var(--ai-radius-md)' }}>
              <AIErrorBoundary componentName="ShowcaseWidget" fallback={(error, reset) => (
                <VStack gap="sm">
                  <Text subtheme="error" size="sm">⚠️ {error.message}</Text>
                  <Button size="sm" variant="outline" onClick={() => { setFlakyTriggerKey(0); reset(); }}>Reset</Button>
                </VStack>
              )}>
                <Flaky triggerKey={flakyTriggerKey} />
              </AIErrorBoundary>
            </div>
            <Button size="sm" variant="danger" onClick={() => setFlakyTriggerKey(k => k + 1)}>💥 Trigger Error</Button>
          </VStack>
        </VStack>
      ),
    },
    {
      id: 'data-virtualization',
      title: 'Data virtualization',
      summary: <>A <code>&lt;DataTable&gt;</code> whose <code>data</code> is an async data source and whose <code>pagination</code> is off scrolls across the whole result set without holding it: the scrollbar spans every row, blocks of rows are fetched once scrolling settles, a bounded cache releases the least recently used, and rows not loaded yet show as placeholders.</>,
      parts: ['DataTable', 'DataTableDataSource'],
      demo: (
        <div data-testid="virtualized-demo" style={{ height: '28rem', display: 'flex', flexDirection: 'column' }}>
          <Card layout="auto">
            <Card.Header>
              <span>100,000 rows behind a fake 150ms server — drag the scrollbar anywhere</span>
            </Card.Header>
            <Card.Content layout="auto" paddingMode="sm">
              <DataTable
                id="demo-virtualized-table"
                data={serverRowsSource}
                columns={serverColumns}
                rowKey={row => row.id}
                pagination={false}
                containerHeight="auto"
                quickFilter
              />
            </Card.Content>
          </Card>
        </div>
      ),
    },
    {
      id: 'environment',
      title: 'Environment integration',
      summary: <>One provider wires everything up. Plug in your router, localize every built-in string, pass a CSP nonce for injected styles, render into another document (an iframe or pop-out window), and render the theme on the server.</>,
      parts: ['ToolcribProvider', 'RouterAdapter', 'LocaleContext', 'nonceContext', 'targetDocumentContext', 'serverThemeCSS'],
    },
  ];


  return (
    <EventLogProvider>
      <RouterAdapterProvider adapter={HASH_ROUTER}>
        <HashRouterBridge />
      </RouterAdapterProvider>
      {/* Mounted once, near the root — same "render it once, it works from
          anywhere" shape as <ToastContainer>. Its own Cmd/Ctrl+K listener
          registers itself on mount; items are the data-driven array built
          above. Also directly openable via aiBus.openCommandPalette(id),
          demonstrated by the button in its Catalog entry. */}
      <CommandPalette id="global-command-palette" items={commandPaletteItems} />
      <AppShell layout="sidebar-left">
      {/* Top Header Bar */}
      <AppShell.Header>
        <HStack gap="sm">
          <img
            src={toolcribIcon}
            alt="Toolcrib"
            width={56}
            height={56}
            style={{ borderRadius: 'var(--ai-radius-md, 0.375rem)', flexShrink: 0 }}
          />
          <div>
            <h1 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 'var(--ai-font-weight-black)' }}>Toolcrib</h1>
            <Text size="xs" tone="secondary">
              React UI Component Package Tailored for AI Consumption
              {/* Only useful once this is actually deployed (the GitHub
                  Pages build, via deploy-demo.yml) -- a local dev server
                  has `git status` one command away, but the deployed page
                  has no local checkout to compare against, so there's no
                  other way to tell "am I looking at the latest push" short
                  of this. `commitHash` (module scope, above) is 'unknown'
                  in a real Vite build/dev with no .git (vite.config.ts's
                  own fallback), or undefined entirely outside a Vite
                  build (the Next.js fixture copy, where the bare
                  __COMMIT_HASH__ token this reads was never replaced) --
                  hide the link for both, not just one. */}
              {commitHash && commitHash !== 'unknown' && (
                <>
                  {' · '}
                  <Link href={`https://github.com/escape-llc/toolcrib/commit/${commitHash}`} target="_blank">
                    {commitHash}
                  </Link>
                </>
              )}
            </Text>
          </div>
        </HStack>

        {/* Back in a single UIGroup (was briefly split into a plain
            wrapping row to fix narrow-viewport overflow) — the trigger is
            now an icon-only glyph instead of a full text label, so the
            whole merged pill+button cluster is narrow enough to actually
            fit next to the title at most widths, and AppShell.Header's own
            flexWrap (see its own comment) still drops this whole cluster
            to a second line as a unit on the rare width where it doesn't.
            The label moves to a Tooltip so it's still discoverable, not
            lost. */}
        <UIGroup>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.5rem 0.875rem',
              background: 'var(--ai-color-surface-container, #f9fafb)',
              border: '0.0625rem solid var(--ai-color-border, #d1d5db)',
              fontSize: '0.875rem',
              color: 'var(--ai-color-text-muted, #6b7280)',
            }}
          >
            <Tooltip content="Current theme base color">
              <span
                role="img"
                aria-label="Theme base color swatch"
                style={{
                  display: 'inline-block',
                  width: '1rem',
                  height: '1rem',
                  borderRadius: 'var(--ai-radius-sm, 0.25rem)',
                  border: '0.0625rem solid var(--ai-color-border, #d1d5db)',
                  background: 'var(--ai-color-base)',
                  flexShrink: 0,
                }}
              />
            </Tooltip>
            <span>
              Harmony: <strong style={{ color: 'var(--ai-color-text)' }}>{parameters.harmonyMode}</strong> | Mode: <strong style={{ color: 'var(--ai-color-text)' }}>{parameters.isDarkMode ? 'Dark 🌙' : 'Light ☀️'}</strong> | Master Font: <strong style={{ color: 'var(--ai-color-text)' }}>{typographyState.masterFontSize.value}px</strong>
            </span>
          </div>
          <Drawer
            id="theme-editor-panel"
            title="🎨 OOTB Theme Designer"
            trigger={
              // squareCorners="left" set explicitly, not left to UIGroup's
              // usual automatic CSS: that CSS only reaches its own direct
              // children, and this Button sits two wrappers deep (Drawer's
              // own trigger div, then Tooltip's own trigger span) — both
              // wrappers correctly stretch/report the squared radius
              // themselves (confirmed via a real browser run), but neither
              // is the visible element, so the squaring had no visible
              // effect and the button's own natural corners showed instead.
              <Tooltip content="OOTB Theme Designer" side="bottom">
                <Button variant="primary" squareCorners="left" aria-label="Open Theme Designer">🎨</Button>
              </Tooltip>
            }
            width="26rem"
          >
            <ThemeEditor />
          </Drawer>
        </UIGroup>
      </AppShell.Header>

      {/* Primary nav rail -- <Sidebar> in its real, intended context (see
          AppShell.Sidebar's own doc comment), not the bounded demo box
          on the Navigation & Structure tab. Selecting a group jumps
          activeTab to that group's first tab; activeGroup itself is
          derived from activeTab (see its own comment above), so this
          stays in sync regardless of how the route changes -- a sidebar
          link, a <CommandPalette> "go to" command, back/forward, or the
          (now shorter, per-group) <TabStrip> below. Each item is a real
          link to its page's route, so it also opens in a new tab. */}
      <AppShell.Sidebar>
        <Sidebar
          items={NAV_GROUPS.map(g => ({ id: g.id, label: g.label, icon: g.icon, href: routeHref({ page: g.tabIds[0] as Route['page'] }) }))}
          activeId={activeGroup.id}
          aria-label="Primary navigation"
        />
      </AppShell.Sidebar>

      {/* Main Content Area with Resizable Splitter */}
      <AppShell.Main>
        {/* Splitter doesn't forward a ref of its own -- this wrapper exists
            solely so mainSplitterContainerRef (above) can measure its real
            height for the event-log collapse fix. No other styling
            purpose; height:100%/width:100% just pass through what
            AppShell.Main already gives Splitter directly today. */}
        <div ref={mainSplitterContainerRef} style={{ height: '100%', width: '100%' }}>
        <Splitter id={MAIN_SPLITTER_ID} orientation="vertical" initialSplit={MAIN_SPLITTER_INITIAL_SPLIT} minSize={measuredMinSize}>
          {/* Top Panel: Interactive Component Playground */}
          {/* <Content> fills the Splitter.Panel and establishes the flex
              domain; unlike a plain div (or VStack, which doesn't declare
              squareCorners and would leak it onto the DOM — confirmed via
              a real browser run), it explicitly declares and consumes
              squareCorners, so Panel's corner-squaring cloneElement()
              forwards correctly. */}
          <Splitter.Panel squareCorners="bottom">
            <Content>
              {/* Scoped to the active sidebar group's own tabIds, not the
                  full list of 12 -- the sidebar handles top-level
                  navigation now, so this only needs to disambiguate
                  between the (at most 3) tabs within whichever group is
                  selected. Stays mounted even for a solo-tab group
                  (display:none, not conditional rendering) so its own
                  tab:changed broadcast effect keeps firing on every
                  activeTab change regardless of group size -- an
                  unmount/remount here would risk missing exactly the
                  broadcast TabStrip.Panel elsewhere in the tree depends
                  on to know a new tab is active. */}
              <div style={{ display: activeGroup.tabIds.length > 1 ? undefined : 'none' }}>
                <TabStrip
                  id="main-demo"
                  activeId={activeTab}
                  onChange={setActiveTab}
                  items={activeGroup.tabIds.map(id => ({ id, label: TAB_DEFS[id].label }))}
                />
              </div>

              {/*
                <Content.Grow> is the scrollable container for the active
                tab. No `key={activeTab}` trick needed anymore to force the
                fade-in animation on switch — each <TabStrip.Panel> below
                mounts/unmounts on its own (it returns null while inactive)
                and carries its own animation, so a fresh mount already
                replays it without any help from this wrapper. This
                component's only job is providing the scrollable flex
                region within <Content>'s domain; it has no idea which tab
                is active, on purpose.
              */}
              <Content.Grow data-testid="main-content-scroll">
                {/* Tab 1: Overview & Architecture */}
                <TabStrip.Panel groupId="main-demo" value="overview" fill>
                  <VStack gap="lg">
                    <Card>
                      <Card.Header>🧰 Welcome to the crib</Card.Header>
                      <Card.Content>
                        <VStack gap="md">
                          <Text>
                            A tool crib is the room on a shop floor where every tool has a place on the board, a part number, and a spec. <code>Toolcrib</code> is that room for React apps built with AI: {CATALOG_COMPONENT_NAMES.length} tools and {systemAreas.length} fixtures that come out themed, accessible and typed. An agent assembling a UI picks proven tools off the board instead of machining its own, and gets the same result every time.
                          </Text>
                          <Text>
                            It isn't a black box you install and hope for the best. <code>toolcrib init</code> vendors the whole crib into your repo as reviewable patches: every file is yours to read, patch or fork, and <code>toolcrib merge</code> brings in updates the same way.
                          </Text>
                        </VStack>
                      </Card.Content>
                    </Card>

                    <Card>
                      <Card.Header>🗺️ How the crib is laid out</Card.Header>
                      <Card.Content>
                        <Grid columns={3} gap="sm">
                          <CardSimple title="🔧 Shadow board" overrides={{ spacing: setTo({ step: 'sm' }) }}>
                            <VStack gap="sm">
                              <Text size="sm">Every tool in its outline, grouped by drawer: layout, containers, overlays, data display, form controls. Open one for its full bin.</Text>
                              <Link href={routeHref({ page: 'catalog' })}>Go to the shadow board</Link>
                            </VStack>
                          </CardSimple>
                          <CardSimple title="🔌 Fixtures" overrides={{ spacing: setTo({ step: 'sm' }) }}>
                            <VStack gap="sm">
                              <Text size="sm">What every tool plugs into: the theme engine, the event bus, the form engine, toasts, motion. An app built from the tools inherits all of it.</Text>
                              <Link href={routeHref({ page: 'catalog', system: 'theme' })}>Start with the theme engine</Link>
                            </VStack>
                          </CardSimple>
                          <CardSimple title="📦 Kits" overrides={{ spacing: setTo({ step: 'sm' }) }}>
                            <VStack gap="sm">
                              <Text size="sm">Tools pre-assembled for a common job: a live analytics dashboard, and wireframes of the page layouts you'll build most.</Text>
                              <Link href={routeHref({ page: 'kits' })}>Open the kits</Link>
                            </VStack>
                          </CardSimple>
                        </Grid>
                      </Card.Content>
                    </Card>

                    <Card>
                      <Card.Header>🏷️ Reading a bin</Card.Header>
                      <Card.Content>
                        <VStack gap="sm">
                          <Text>Every tool's page has two cards: the tool itself, live, then its Spec Sheet with everything <em>about</em> it.</Text>
                          <ul style={{ paddingLeft: '1.25rem', margin: 0 }}>
                            <li><strong>Part number</strong>: drawer code and position (<code>FC-05</code>, <code>FX-02</code>), the same on the board and the page.</li>
                            <li><strong>The tool itself</strong>: the first card, running for real.</li>
                            <li><strong>Pick ticket</strong>: the exact import line to take it off the shelf, on the right of the Spec Sheet header.</li>
                            <li><strong>States</strong>: the tool in each state it can be in (default, focused, disabled, invalid), one card each.</li>
                            <li><strong>Placards</strong>: what pairs well with the tool, and the mistake it exists to prevent with what to do instead.</li>
                            <li><strong>Props</strong> and <strong>Slots</strong>: the contract, each with type, default and meaning, generated from the source.</li>
                            <li><strong>Blueprint</strong>: the demo's own code, straight from this app.</li>
                          </ul>
                        </VStack>
                      </Card.Content>
                    </Card>

                    <Card>
                      <Card.Header>🌐 Out on the job</Card.Header>
                      <Card.Content>
                        <VStack gap="md">
                          <Text>
                            Two real, deployed products built entirely from the crib: fully client-side PWAs, no backend, no code shared with this demo.
                          </Text>
                          <Grid columns={2} gap="sm">
                            <CardSimple title="📰 feed-farmer-pwa" overrides={{ spacing: setTo({ step: 'sm' }) }}>
                              <VStack gap="md">
                                <Text size="sm">
                                  An RSS/Atom feed reader: Zod-driven forms, the event bus, <code>Tree</code>, <code>CommandPalette</code>, <code>Combobox</code>, the live Theme Editor, <code>UIGroup</code>, <code>Skeleton</code>, and the responsive breakpoint framework.
                                </Text>
                                <Link href="https://escape-llc.github.io/feed-farmer-pwa/" target="_blank">Live demo ↗</Link>
                              </VStack>
                            </CardSimple>
                            <CardSimple title="🏢 founders-desk" overrides={{ spacing: setTo({ step: 'sm' }) }}>
                              <VStack gap="md">
                                <Text size="sm">
                                  A personal command center: <code>Tree</code> + <code>TabStrip</code> + <code>Splitter</code> for a notebook, <code>DataTable</code> + a bar chart + <code>DatePicker</code> for a ledger, and <code>CommandPalette</code> quick-open across both.
                                </Text>
                                <Link href="https://escape-llc.github.io/founders-desk/" target="_blank">Live demo ↗</Link>
                              </VStack>
                            </CardSimple>
                          </Grid>
                        </VStack>
                      </Card.Content>
                    </Card>

                    <Card>
                      <Card.Header>🛡️ Why a crib?</Card.Header>
                      <Card.Content>
                        <VStack gap="md">
                          <Text>
                            An AI generating UI from scratch doesn't fail because it doesn't know React. It fails because nothing stops it from machining the same part a slightly different, slightly broken way each time. The crib puts a guard on each of those spots without taking the keys away from you.
                          </Text>
                          <StyleDomainProvider subtheme="info">
                            <Grid columns={2} gap="sm">
                              {[
                                {
                                  icon: '🎨',
                                  title: 'Every finish comes from the theme',
                                  body: <>No hand-picked hex colors or pixel values. Every size is <code>rem</code> and every color resolves through the HSV-derived theme, so one change (a preset, a slider) reaches every tool at once.</>,
                                },
                                {
                                  icon: '🪟',
                                  title: 'Guards on the dangerous tools',
                                  body: <>A hand-rolled modal is easy to get 90% right and ship without a real focus trap, light dismiss or correct stacking. Overlays, menus and form controls sit on proven accessible primitives, and where none exists (<code>Combobox</code>, <code>Listbox</code>, <code>Filmstrip</code>) they're hand-built to the WAI-ARIA Authoring Practices.</>,
                                },
                                {
                                  icon: '🔌',
                                  title: 'One wiring loom',
                                  body: <>No callbacks threaded through five layers to let two distant parts talk. The typed <code>aiBus</code> event bus carries it: open a modal, fire a toast or react to a change from anywhere.</>,
                                },
                                {
                                  icon: '♿',
                                  title: 'Tested at the bench',
                                  body: <>Focus rings, keyboard paths and live regions are built in once and shared, not remembered per call site. Every page of this demo is scanned for WCAG 2.1 AA violations in light and dark mode on every change.</>,
                                },
                                {
                                  icon: '👻',
                                  title: 'Every tool labeled',
                                  body: <>Agents guess at props that don't exist. Full TypeScript types plus a generated component manifest mean the real API is always there to read, never hallucinated.</>,
                                },
                                {
                                  icon: '🔓',
                                  title: 'Your shop, your keys',
                                  body: <>Vendored into your repo, not locked in a package. Per-instance <code>overrides</code> and style domains give fine control without a raw <code>style</code>/<code>className</code> escape hatch.</>,
                                },
                              ].map(item => (
                                <CardSimple key={item.title} title={<>{item.icon} {item.title}</>} overrides={{ spacing: setTo({ step: 'sm' }) }}>
                                  <Text size="sm">{item.body}</Text>
                                </CardSimple>
                              ))}
                            </Grid>
                          </StyleDomainProvider>
                        </VStack>
                      </Card.Content>
                    </Card>

                    <Card>
                      <Card.Header>📏 Shop rule: stay in theme</Card.Header>
                      <Card.Content>
                        <VStack gap="sm">
                          <Text>
                            No tool takes <code>style</code> or <code>className</code>. That's a type error, not a convention, so a call site that tries simply doesn't compile. When a tool needs a different look, work down the ladder and stop at the first rung that holds:
                          </Text>
                          <ol style={{ paddingLeft: '1.25rem', margin: 0 }}>
                            <li>the tool's own props (<code>variant</code>, <code>size</code>, <code>subtheme</code>, <code>appearance</code>);</li>
                            <li><code>overrides</code>, for tools with a theme slice;</li>
                            <li>a style domain: <code>&lt;StyleDomainProvider subtheme="…"&gt;</code> tints a whole area, like the Fixtures board;</li>
                            <li>themed stock: <code>Block</code> for a surface, <code>Text</code> for words, <code>VStack</code>/<code>HStack</code>/<code>Grid</code> for layout;</li>
                            <li>a change to the theme itself, so it applies everywhere;</li>
                            <li>only then a raw element, and even its style reads the theme's <code>var(--ai-*)</code> variables.</li>
                          </ol>
                          <Text size="sm" tone="secondary">
                            The crib ships lint rules that hold the line in your own code too: <code>prefer-toolcrib-component</code> flags a raw <code>&lt;button&gt;</code> where a tool exists, and <code>no-literal-style-values</code> flags a hard-coded color or pixel size.
                          </Text>
                        </VStack>
                      </Card.Content>
                    </Card>

                    <Card>
                      <Card.Header>🎨 The finish: one color, a whole palette</Card.Header>
                      <Card.Content>
                        <VStack gap="md">
                          <Text>
                            A whole theme grows from a <em>single</em> base color plus a <strong>harmony mode</strong>: analogous hues for a cohesive look, complementary or triadic for deliberate contrast. The primary, secondary, accent and quaternary colors and the status subthemes (info, success, warning, error) all derive from that one decision. Open the Theme Designer and try it.
                          </Text>
                          <ul style={{ paddingLeft: '1.25rem', margin: 0 }}>
                            <li><strong>Readable text is computed, not chosen.</strong> Text on a filled color is picked by real WCAG contrast math, so a vivid primary never produces unreadable white-on-bright text.</li>
                            <li><strong>Themed text is nudged, not guessed.</strong> Colored text on a neutral surface is adjusted (value, then saturation, never hue) until it meets its contrast target, and stays recognizably the theme's color.</li>
                            <li><strong>It all scales.</strong> Every size is <code>rem</code>, so the Master Font Size slider scales the whole UI in real time.</li>
                          </ul>
                          <Text size="sm" tone="secondary">
                            The fixtures board has the details: the theme engine, the styling model, motion, and the rest.
                          </Text>
                        </VStack>
                      </Card.Content>
                    </Card>
                  </VStack>
                </TabStrip.Panel>

                {/* Catalog (issue #624): the shadow board index, or one
                    component's / Systems area's page, picked by the route.
                    Replaces the ten per-topic component tabs. */}
                <TabStrip.Panel groupId="main-demo" value="catalog" fill>
                  <Catalog
                    demos={componentDemos}
                    systems={systemAreas}
                    featured={FEATURED_DEMOS}
                    entry={route.page === 'catalog' ? route.entry : undefined}
                    system={route.page === 'catalog' ? route.system : undefined}
                  />
                </TabStrip.Panel>

                {/* Kits: pre-assembled combinations for common jobs -- a
                    composed dashboard, then the layout wireframes. */}
                <TabStrip.Panel groupId="main-demo" value="kits" fill>
                  <VStack gap="lg">
                    <Card>
                      <Card.Header>Kits</Card.Header>
                      <Card.Content>
                        <Text>
                          Pre-assembled combinations of the tools in the Catalog, laid out for a common job. The analytics dashboard below is live components; the wireframes after it show the regions and proportions of common page layouts, with the primitives that build each.
                        </Text>
                      </Card.Content>
                    </Card>

                    {/* Analytics dashboard kit -- the former Charts tab: a
                        filter row, stat tiles, then charts, composed the way
                        a real consumer app would. Every number is invented. */}
                    <section aria-labelledby="kit-analytics-title">
                      <h2 id="kit-analytics-title" style={{ margin: '0 0 0.75rem', fontSize: '1.125rem' }}>Analytics dashboard kit</h2>
                      <VStack gap="lg">
                        <Toolbar>
                          <Toolbar.Left>
                            <Text as="span" weight="semibold" size="lg">📈 Acme Analytics</Text>
                          </Toolbar.Left>
                          <Toolbar.Right>
                            {/* "Export Report", not the shorter "Export" --
                                the Event Log panel's own "Export JSONL" button
                                (a few hundred lines down) is ALWAYS mounted
                                regardless of which tab is active, and
                                Playwright/testing-library's default `name`
                                matching is a substring match, not exact --
                                confirmed directly: `getByRole('button', {name:
                                'Export'})` resolved BOTH buttons at once,
                                since "Export" is a substring of "Export
                                JSONL" too. A more specific name sidesteps the
                                ambiguity instead of relying on every future
                                test remembering `exact: true`. */}
                            <Button size="sm" variant="outline" aria-label="Export Report" title="Export Report" icon={<Download size="1em" />} onClick={() => addToast({ type: 'info', message: 'Report exported!' })} />
                          </Toolbar.Right>
                        </Toolbar>

                        {/* Filter row, above everything it scopes -- per the
                            toolkit's dataviz method, filters are standard UI
                            composed from existing form controls (not a chart
                            component), date range first. Every chart/stat above
                            stays static in this demo (there's no real backing
                            data to refetch against), but the row demonstrates
                            the intended composition and placement. */}
                        <Toolbar>
                          <Toolbar.Left>
                            <div style={{ width: '10rem' }}>
                              <VisuallyHidden>
                                <Label htmlFor="dashboard-date-range">Date range</Label>
                              </VisuallyHidden>
                              <Select
                                id="dashboard-date-range"
                                value={dashboardDateRange}
                                onChange={setDashboardDateRange}
                                options={[
                                  { label: 'Today', value: 'today' },
                                  { label: 'Last 7 days', value: '7d' },
                                  { label: 'Last 30 days', value: '30d' },
                                  { label: 'Last 90 days', value: '90d' },
                                ]}
                              />
                            </div>
                            <div style={{ width: '10rem' }}>
                              <VisuallyHidden>
                                <Label htmlFor="dashboard-dimension">Channel</Label>
                              </VisuallyHidden>
                              <Select
                                id="dashboard-dimension"
                                value={dashboardDimension}
                                onChange={setDashboardDimension}
                                options={[
                                  { label: 'All channels', value: 'all' },
                                  { label: 'Organic search', value: 'organic' },
                                  { label: 'Paid', value: 'paid' },
                                  { label: 'Referral', value: 'referral' },
                                ]}
                              />
                            </div>
                          </Toolbar.Left>
                        </Toolbar>

                        <Grid columns={4} gap="md">
                          <Stat label="Revenue" value={2020000} format={{ style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 }} delta={0.124} trend={[1.62, 1.7, 1.65, 1.78, 1.9, 1.85, 2.02]} />
                          <Stat label="Active users" value={8420} delta={0.046} trend={[7200, 7400, 7350, 7800, 8050, 8200, 8420]} />
                          <Stat label="Conversion rate" value={0.038} format={{ style: 'percent', maximumFractionDigits: 1 }} delta={-0.003} deltaFormat={{ style: 'percent', maximumFractionDigits: 1 }} trend={[4.3, 4.1, 4.2, 3.9, 4.0, 3.85, 3.8]} />
                          <Stat label="Churn" value={0.019} format={{ style: 'percent', maximumFractionDigits: 1 }} delta={-0.005} deltaFormat={{ style: 'percent', maximumFractionDigits: 1 }} upIsGood={false} trend={[2.6, 2.4, 2.5, 2.2, 2.1, 2.0, 1.9]} />

                        </Grid>

                        <Grid columns={2} gap="md">
                          <Card>
                            <Card.Header>Revenue vs. Cost by Quarter</Card.Header>
                            <Card.Content>
                              <BarChart
                                title="Quarterly revenue vs. cost"
                                categories={['Q1', 'Q2', 'Q3', 'Q4']}
                                series={[
                                  { label: 'Revenue', values: [420, 510, 480, 610] },
                                  { label: 'Cost', values: [310, 340, 360, 390] },
                                ]}
                              />
                            </Card.Content>
                          </Card>

                          <Card>
                            <Card.Header>Signups Over Time</Card.Header>
                            <Card.Content>
                              <LineChart
                                title="Weekly signups over time"
                                categories={['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5', 'Wk 6']}
                                series={[
                                  { label: 'Free tier', values: [120, 145, 160, 210, 240, 260] },
                                  { label: 'Paid tier', values: [30, 42, 55, 60, 78, 95] },
                                ]}
                              />
                            </Card.Content>
                          </Card>
                        </Grid>

                        <Card>
                          <Card.Header>Signups by Tier (Stacked Area)</Card.Header>
                          <Card.Content>
                            <LineChart
                              title="Weekly signups by tier, stacked"
                              variant="area"
                              width={980}
                              categories={['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5', 'Wk 6']}
                              series={[
                                { label: 'Free tier', values: [120, 145, 160, 210, 240, 260] },
                                { label: 'Paid tier', values: [30, 42, 55, 60, 78, 95] },
                              ]}
                            />
                          </Card.Content>
                        </Card>

                        <Card>
                          <Card.Header>Support Tickets by Day &amp; Hour</Card.Header>
                          <Card.Content>
                            <Heatmap
                              title="Support tickets by day and hour"
                              width={980}
                              rows={['Mon', 'Tue', 'Wed', 'Thu', 'Fri']}
                              columns={['9am', '11am', '1pm', '3pm', '5pm']}
                              values={[
                                [8, 14, 22, 18, 9],
                                [6, 12, 19, 20, 11],
                                [5, 10, 16, 15, 8],
                                [9, 16, 24, 21, 12],
                                [7, 11, 15, 13, 6],
                              ]}
                              formatValue={v => `${v} tickets`}
                            />
                            <ScaleLegend min={5} max={24} formatValue={v => `${v} tickets`} />
                          </Card.Content>
                        </Card>

                        <Grid columns={2} gap="md">
                          <Card>
                            <Card.Header>Traffic by Source</Card.Header>
                            <Card.Content>
                              <PieChart
                                title="Traffic by source"
                                innerRadius={0.6}
                                legendPosition="side"
                                data={[
                                  { label: 'Organic search', value: 420 },
                                  { label: 'Direct', value: 210 },
                                  { label: 'Referral', value: 140 },
                                  { label: 'Social', value: 95 },
                                  { label: 'Email', value: 60 },
                                ]}
                              />
                            </Card.Content>
                          </Card>

                          {/* The pie chart's table-view twin, per the toolkit's
                              dataviz method -- every chart should have a
                              WCAG-clean equivalent that doesn't depend on color
                              to read the values. */}
                          <Card>
                            <Card.Header>Traffic by Source (table view)</Card.Header>
                            <Card.Content>
                              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                                <thead>
                                  <tr style={{ borderBottom: '0.0625rem solid var(--ai-color-border)' }}>
                                    <th style={{ textAlign: 'left', padding: '0.375rem 0', color: 'var(--ai-color-text-muted)', fontWeight: 'var(--ai-font-weight-semibold, 600)' }}>Source</th>
                                    <th style={{ textAlign: 'right', padding: '0.375rem 0', color: 'var(--ai-color-text-muted)', fontWeight: 'var(--ai-font-weight-semibold, 600)' }}>Sessions</th>
                                    <th style={{ textAlign: 'right', padding: '0.375rem 0', color: 'var(--ai-color-text-muted)', fontWeight: 'var(--ai-font-weight-semibold, 600)' }}>Share</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {[
                                    { label: 'Organic search', value: 420 },
                                    { label: 'Direct', value: 210 },
                                    { label: 'Referral', value: 140 },
                                    { label: 'Social', value: 95 },
                                    { label: 'Email', value: 60 },
                                  ].map(row => {
                                    const total = 420 + 210 + 140 + 95 + 60;
                                    return (
                                      <tr key={row.label} style={{ borderBottom: '0.0625rem solid var(--ai-color-border)' }}>
                                        <td style={{ padding: '0.375rem 0', color: 'var(--ai-color-text)' }}>{row.label}</td>
                                        <td style={{ padding: '0.375rem 0', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{row.value.toLocaleString()}</td>
                                        <td style={{ padding: '0.375rem 0', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{((row.value / total) * 100).toFixed(1)}%</td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </Card.Content>
                          </Card>
                        </Grid>
                      </VStack>
                    </section>

                    <section aria-labelledby="kit-wireframes-title">
                      <h2 id="kit-wireframes-title" style={{ margin: '0 0 0.75rem', fontSize: '1.125rem' }}>Layout wireframes</h2>
                      <VStack gap="lg">
                        <Card>
                          <Card.Header>Common Layout Wireframes</Card.Header>
                          <Card.Content>
                            <VStack gap="md">
                              <Text>
                                Each tile below is an isolated <code>&lt;iframe srcDoc&gt;</code> — a static structural wireframe, deliberately flat-colored and filled with lorem ipsum rather than skinned in the live HSV theme, since a wireframe's job is to communicate regions and proportions, not final finish. The caption under each names the Toolcrib layout primitives that build the real thing.
                              </Text>
                              <HStack gap="md" wrap>
                                {WIREFRAME_LEGEND.map(item => (
                                  <HStack key={item.label} gap="sm">
                                    <div
                                      style={{
                                        width: '0.75rem',
                                        height: '0.75rem',
                                        borderRadius: '0.1875rem',
                                        background: item.color,
                                        flexShrink: 0,
                                      }}
                                    />
                                    <Text as="span" size="xs" tone="secondary">{item.label}</Text>
                                  </HStack>
                                ))}
                              </HStack>
                            </VStack>
                          </Card.Content>
                        </Card>

                        <Grid columns={3} gap="lg">
                          {WIREFRAMES.map(wireframe => (
                            <Card key={wireframe.title}>
                              <Card.Header>{wireframe.title}</Card.Header>
                              <Card.Content>
                                {wireframe.content ? (
                                  <LiveIframe title={`${wireframe.title} wireframe`} height="11.25rem">
                                    {wireframe.content}
                                  </LiveIframe>
                                ) : (
                                  <iframe
                                    title={`${wireframe.title} wireframe`}
                                    srcDoc={wireframe.srcDoc}
                                    sandbox=""
                                    style={{
                                      width: '100%',
                                      height: '11.25rem',
                                      border: '0.0625rem solid var(--ai-color-border, #e5e7eb)',
                                      borderRadius: 'var(--ai-radius-md, 0.375rem)',
                                      display: 'block',
                                    }}
                                  />
                                )}
                                <Text size="xs" tone="secondary" mono>
                                  {wireframe.components}
                                </Text>
                              </Card.Content>
                            </Card>
                          ))}
                        </Grid>
                      </VStack>
                    </section>
                  </VStack>
                </TabStrip.Panel>
              </Content.Grow>
            </Content>
          </Splitter.Panel>

          {/* Bottom Panel: Live Event Bus Monitor */}
          <Splitter.Panel squareCorners="top">
            <Card layout="auto" squareCorners="top">
              {/* Card.Header doesn't forward a ref of its own -- this
                  wrapper exists solely so eventLogToolbarRef (above) can
                  measure the header's real, unclipped height for the
                  collapse fix. Wraps Card.Header ITSELF, not just the
                  <Toolbar> inside it -- a real bug found live, from a
                  real screenshot, in the first version of this fix: that
                  inner placement measured only the Toolbar's own content
                  box (28px), missing Card.Header's own `paddingMode`
                  padding (8px top + 8px bottom) entirely. The collapsed
                  panel landed at exactly that measured 28px, correct by
                  its own math, but Card.Header's real rendered box needed
                  45px (its padding included) -- the panel's own
                  `overflow:hidden` clipped the difference, visible as the
                  toolbar's bottom edge sitting flush against nothing
                  instead of its own normal padding. Confirmed directly
                  (not assumed) via a real Playwright measurement of
                  Card.Header's own getComputedStyle before applying this
                  fix. A plain block div, no styling of its own, so it
                  doesn't change Card.Header's own layout at all. */}
              <div ref={eventLogToolbarRef}>
              <Card.Header paddingMode="sm">
                <Toolbar>
                  <Toolbar.Left>
                    <Text as="span" size="md">⚡ Live AI Event Bus Monitor (`aiBus` Stream)</Text>
                  </Toolbar.Left>
                  <Toolbar.Right>
                    {/* A connected <UIGroup> instead of loose Toolbar.Button
                        siblings — same "3-Button Connected Group with
                        Glyphs" pattern shown in UIGroup's Catalog entry,
                        just applied to a real toolbar instead of a demo
                        card. Plain <Button> (not Toolbar.Button): UIGroup's
                        border-merging CSS targets its own direct children,
                        and each Tooltip passes its child straight through
                        via Base UI's render prop with no wrapper of its own, so
                        the Button stays UIGroup's direct child either way.
                        Icon-only (issue #595 follow-up) -- aria-label only,
                        deliberately NOT title: each button is already
                        wrapped in a real <Tooltip> with its own, much
                        richer hover content, and a native title attribute
                        would show ALONGSIDE that on hover (two competing
                        tooltips) rather than replacing it. aria-label alone
                        gives the accessible NAME; Tooltip's own content is
                        exposed as a description (aria-describedby) on top
                        of that, the same relationship DataTable's own
                        icon-only toolbar buttons have with title, just
                        substituting the richer component for the plainer
                        native attribute here since one already existed. */}
                    <UIGroup>
                      <EventLogExportButton />
                      <EventLogClearButton />
                      <Tooltip content={eventLogCollapsed ? 'Expand the event log panel back to its default height' : 'Collapse the event log panel to give the playground above more vertical space'}>
                        <Button
                          size="sm"
                          variant="outline"
                          // "Expand event log"/"Collapse event log", not
                          // the shorter "Expand"/"Collapse" -- confirmed a
                          // real collision (a Playwright strict-mode
                          // violation) against two OTHER same-page
                          // buttons: each log entry's own per-row payload
                          // toggle (aria-label="Collapse/Expand payload
                          // for <event>") and the JSON payload preview's
                          // own visible "[collapse]"/"[expand]" text link.
                          // The plain "Expand"/"Collapse" this button used
                          // to render as VISIBLE text had the identical
                          // collision risk already, silently masked by
                          // e2e/event-log-splitter-collapse.spec.ts's own
                          // anchored regex (`/^▼ Collapse$/`) matching the
                          // glyph-prefixed full string exactly -- once the
                          // glyph went away (icon-only, issue #598) that
                          // accidental protection went with it.
                          aria-label={eventLogCollapsed ? 'Expand event log' : 'Collapse event log'}
                          icon={eventLogCollapsed ? <ChevronUp size="1em" /> : <ChevronDown size="1em" />}
                          onClick={toggleEventLogCollapsed}
                        />
                      </Tooltip>
                    </UIGroup>
                  </Toolbar.Right>
                </Toolbar>
              </Card.Header>
              </div>
              {/* Always mounted, never conditionally omitted -- an earlier
                  version hid this while `eventLogCollapsed`, which is
                  exactly what let the panel and the button drift out of
                  sync on a manual drag (see `eventLogCollapsed`'s own
                  comment above). Collapsing now only ever changes
                  Splitter's real allocated height for this panel; this
                  content always reflects whatever that height actually is,
                  so there's nothing else for a drag to desync. Splitter's
                  own minSize floor still leaves a couple of percent of
                  viewport height for this panel even fully "collapsed,"
                  same as before -- the difference is that sliver now shows
                  a genuine (scrollable) peek of the real log instead of
                  being hidden. */}
              <Card.Content layout="auto" paddingMode="sm">
                <EventLogList collapsed={eventLogCollapsed} />
              </Card.Content>
            </Card>
          </Splitter.Panel>
        </Splitter>
        </div>
      </AppShell.Main>
      </AppShell>
    </EventLogProvider>
  );
};

export default App;
