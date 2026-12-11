/**
 * #1289 (2c, surface mode), law N6 (the edge table), the composite containers and the kept items.
 *
 * Contract: issue #1289, owner rulings on the step-0 contract Q7 as amended by "Contract amendment 1" (a container
 * whose edge drops takes a level; a container that keeps its edge takes none; "composite containers (Carousel,
 * Filmstrip, Gallery, Viewer) take `depth + 1` per frame; frames are siblings") and the step 2 ruling 7: identify
 * the painting element by public attributes only. Render the component in surface mode inside a known depth,
 * collect `[data-ai-domain^="surface-"]` and `[data-ai-edge]` in its subtree, and assert:
 *  - containers: every frame is a domain element at `min(depth + 1, 3)` carrying `data-ai-edge="drop"`, and frames
 *    are siblings (none inside another);
 *  - kept items (Kbd, Badge, Stepper, Avatar, VuMeter, FileUpload, CommandPalette's divider): no `data-ai-edge`
 *    and no `surface-N` domain of their own.
 *
 * A frame count cannot be read off these components' public props (a Carousel has frames beyond its slides), so
 * the tests assert "at least one frame, and every frame is right", not an exact count.
 *
 * Misreadings caught: M5 (edge rules too broad: a kept item dropping its edge or taking a level).
 */
import type { ReactElement } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, screen, waitFor } from '@testing-library/react';
import { Carousel } from '../components/Carousel/Carousel';
import { Filmstrip } from '../components/Filmstrip/Filmstrip';
import { Gallery } from '../components/Gallery/Gallery';
import { ViewerContent } from '../components/Viewer/ViewerContent';
import { Viewer } from '../components/Viewer/Viewer';
import { Kbd } from '../components/Kbd/Kbd';
import { Badge } from '../components/Badge/Badge';
import { Stepper } from '../components/Stepper/Stepper';
import { Avatar } from '../components/Avatar/Avatar';
import { VuMeter } from '../components/VuMeter/VuMeter';
import { FileUpload } from '../components/Form/FileUpload';
import { CommandPalette } from '../components/CommandPalette/CommandPalette';
import './testUtils/surfaceCases';
import { EDGE_ATTR, dropsEdge, levelAt, levelCarriers, nestCards, region, subject, subjectRoot, domainOf } from './testUtils/surfaceMode';

// jsdom measures every slide as 0 wide, so embla cannot run here (the pattern of Carousel.test.tsx): a minimal
// fake keeps the markup, which is all this law reads.
// The fake must be one stable object: a new one per render re-fires the component's effects without end.
const embla = vi.hoisted(() => {
  const api = {
    selectedScrollSnap: () => 0,
    canScrollPrev: () => false,
    canScrollNext: () => true,
    scrollSnapList: () => [0, 1],
    scrollNext: () => {},
    scrollPrev: () => {},
    scrollTo: () => {},
    on: () => {},
    off: () => {},
  };
  const ref = () => {};
  return { result: [ref, api] as const };
});
vi.mock('embla-carousel-react', () => ({ default: () => embla.result }));

afterEach(() => cleanup());

const edgeEls = (root: Element) => [root, ...Array.from(root.querySelectorAll('*'))].filter((el) => el.hasAttribute(EDGE_ATTR)) as HTMLElement[];

const IMAGES = [
  { id: 'a', src: 'a.png', alt: 'A' },
  { id: 'b', src: 'b.png', alt: 'B' },
];

interface Composite { name: string; ui: () => ReactElement }
const COMPOSITES: Composite[] = [
  { name: 'Carousel', ui: () => <Carousel slides={[{ id: 's1', content: 'one' }, { id: 's2', content: 'two' }]} /> },
  { name: 'Filmstrip', ui: () => <Filmstrip items={[{ id: 'f1', content: 'one', label: 'One' }, { id: 'f2', content: 'two', label: 'Two' }]} aria-label="Strip" /> },
  { name: 'Gallery', ui: () => <Gallery items={IMAGES.map((i) => ({ id: i.id, thumbnailSrc: i.src, fullSrc: i.src, alt: i.alt }))} /> },
  { name: 'ViewerContent (inline Viewer)', ui: () => <ViewerContent items={IMAGES} /> },
];

describe('N6: composite containers take depth + 1 per frame and drop each frame edge', () => {
  it.each(COMPOSITES.map((c) => [c.name, c] as const))('%s: at depth 0 to 4 every frame is level min(depth + 1, 3) with a dropped edge, and frames are siblings', (_name, c) => {
    const failures: string[] = [];
    for (const d of [0, 1, 2, 3, 4]) {
      const { container, unmount } = render(region(nestCards(d, subject(c.ui()))));
      const root = subjectRoot(container);
      const frames = levelCarriers(root);
      if (frames.length === 0) failures.push(`depth ${d}: no frame carries a surface-N domain`);
      for (const f of frames) {
        if (domainOf(f) !== `surface-${levelAt(d)}`) failures.push(`depth ${d}: a frame is ${domainOf(f)}, want surface-${levelAt(d)}`);
        if (!dropsEdge(f)) failures.push(`depth ${d}: a ${domainOf(f)} frame does not drop its edge`);
        if (frames.some((g) => g !== f && f.contains(g))) failures.push(`depth ${d}: frames are not siblings (a frame sits inside another)`);
      }
      for (const e of edgeEls(root)) if (!frames.includes(e)) failures.push(`depth ${d}: <${e.tagName.toLowerCase()}> drops an edge but is not a level frame`);
      unmount();
    }
    expect(failures, failures.join('\n')).toEqual([]);
  });
});

describe('N6 through Viewer itself: the Modal is level 2 whatever its depth, and the frame inside it is level 3', () => {
  // Contract: owner ruling 2 of 2026-12-11 (portaled overlays take level 2 regardless of trigger depth; their own
  // nested containers step up from that level) and amendment 1 (a composite container's frames take `depth + 1`).
  // `Viewer` is `Modal` around `ViewerContent`, so the panel is level 2 and the frame inside is level 3. Tested
  // through `Viewer`, not `ViewerContent` alone, because `ViewerContent` rendered inline sits at the page's depth.
  it.each([0, 1, 3])('a Viewer opened inside %i Card(s): panel surface-2, every frame in it surface-3 with a dropped edge', async (d) => {
    const { container } = render(
      region(nestCards(d, <Viewer id="v-level" items={IMAGES} isOpen onOpenChange={() => {}} />)),
    );
    await waitFor(() => expect(document.body.querySelector('[role="dialog"]')).not.toBeNull());
    const portaled = levelCarriers(document.body).filter((el) => !container.contains(el));
    expect(portaled.length, 'the panel and at least one frame').toBeGreaterThanOrEqual(2);
    expect(domainOf(portaled[0]), 'the Modal panel comes first in document order').toBe('surface-2');
    const frames = portaled.slice(1);
    for (const f of frames) {
      expect(domainOf(f), 'a frame inside the overlay steps up from level 2').toBe('surface-3');
      expect(dropsEdge(f), 'a frame drops its edge').toBe(true);
    }
    expect(dropsEdge(portaled[0]), 'the panel drops its edge').toBe(true);
  });
});

describe('N6: kept items carry no data-ai-edge and no surface-N domain of their own', () => {
  const KEPT: Composite[] = [
    { name: 'Kbd', ui: () => <Kbd>Ctrl</Kbd> },
    { name: 'Badge', ui: () => <Badge>New</Badge> },
    {
      name: 'Stepper',
      ui: () => <Stepper steps={[{ id: 's1', label: 'One', content: 'first' }, { id: 's2', label: 'Two', content: 'second' }]} />,
    },
    { name: 'Avatar', ui: () => <Avatar fallback="JD" /> },
    { name: 'VuMeter', ui: () => <VuMeter level={0.5} label="Input" /> },
    { name: 'FileUpload (drop zone)', ui: () => <FileUpload /> },
  ];

  it.each(KEPT.map((c) => [c.name, c] as const))('%s: in surface mode, at depth 0 and inside two Cards', (_name, c) => {
    const failures: string[] = [];
    for (const d of [0, 2]) {
      const { container, unmount } = render(region(nestCards(d, subject(c.ui()))));
      const root = subjectRoot(container);
      expect(root.querySelectorAll('*').length, `${c.name} rendered something`).toBeGreaterThan(0);
      const own = levelCarriers(root);
      if (own.length) failures.push(`depth ${d}: carries ${own.map((e) => domainOf(e)).join(', ')} of its own`);
      const edges = edgeEls(root);
      if (edges.length) failures.push(`depth ${d}: ${edges.length} element(s) carry ${EDGE_ATTR}`);
      unmount();
    }
    expect(failures, failures.join('\n')).toEqual([]);
  });

  it('CommandPalette: the palette is a level-2 overlay, and its search divider is a kept line (no edge attribute, no level)', async () => {
    const items = [{ value: 'open', label: 'Open file' }, { value: 'save', label: 'Save file' }];
    const { container } = render(region(<CommandPalette items={items} isOpen />));
    await waitFor(() => expect(screen.getByText('Open file')).toBeInTheDocument());
    const carriers = levelCarriers(document.body).filter((el) => !container.contains(el));
    expect(carriers.map((c) => domainOf(c)), 'only the overlay panel carries a level, and it is level 2').toEqual(['surface-2']);
    const dropped = edgeEls(document.body);
    for (const e of dropped) expect(carriers, 'the only dropped edge is the overlay panel itself').toContain(e);
    const divider = Array.from(document.body.querySelectorAll<HTMLElement>('*')).filter(
      (el) => !carriers.includes(el) && /border-(?:top|bottom)[\w-]*:[^;]*var\(\s*--ai-color-border/.test(el.getAttribute('style') ?? ''),
    );
    expect(divider.length, 'a divider line exists inside the palette').toBeGreaterThan(0);
    for (const el of divider) expect(el.hasAttribute(EDGE_ATTR), 'the divider keeps its line').toBe(false);
  });
});
