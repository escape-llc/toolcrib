// e2e harness for issue #1308 step 6 (laws T82, T85, T86, T87), rendered on the server with renderToString
// (entry-server.tsx) and hydrated by entry-client.tsx. It is served only by e2e/inset-geometry.spec.ts's own Vite
// server and never linked from the demo. Each `scenario` is one page; every element the spec measures has an id.
//  - 'card3':    Card in Card.Content in Card in Card.Content in Card, text in each part (T82);
//  - 'sidebar':  AppShell sidebar-left holding text, three nested Cards and filler Cards so it scrolls (T82, R-5);
//  - 'rows':     marked and unmarked Grid and HStack rows of Cards, a wrapped container, last and first children (T85);
//  - 'widths':   width:100% children and a raw child directly in a gated part (R-2);
//  - 'portal':   a Popup opened from a gated part and one opened from a part with no container (T86);
//  - 'border':   the 'card3' tree in border mode (T83, T85 V5).
import { useEffect, type ReactNode } from 'react';
import { AppShell, Button, Card, Grid, HStack, Popup, setTo, ToolcribProvider, VStack, Content } from '#toolcrib';

export interface HarnessProps {
  /** The named scenarios, or `sidebar-<step>[-plain]` for a sidebar at one density step. */
  scenario: 'card3' | 'sidebar' | 'rows' | 'widths' | 'portal' | 'border' | `sidebar-${string}`;
  nonce?: string;
}

declare global {
  interface Window {
    __insetReady?: boolean;
  }
}

const Ready = () => {
  useEffect(() => {
    window.__insetReady = true;
  }, []);
  return null;
};

/** The same width the spike measured: a 400 px column. */
const Stage = ({ children }: { children: ReactNode }) => (
  <div id="stage" style={{ width: 400 }}>
    {children}
  </div>
);

const Card3 = () => (
  <Stage>
    <Card id="c1">
      <Card.Content id="p1">
        <div id="t1">text one</div>
        <Card id="c2">
          <Card.Content id="p2">
            <div id="t2">text two</div>
            <Card id="c3">
              <Card.Content id="p3">
                <div id="t3">text three</div>
              </Card.Content>
            </Card>
          </Card.Content>
        </Card>
      </Card.Content>
    </Card>
  </Stage>
);

const Sidebar = () => (
  <AppShell layout="sidebar-left">
    <AppShell.Header id="header">header</AppShell.Header>
    <AppShell.Sidebar id="aside">
      <div id="sbt">sidebar text</div>
      <Card id="s1">
        <Card.Content id="sp1">
          <div id="st1">one</div>
          <Card id="s2">
            <Card.Content id="sp2">
              <div id="st2">two</div>
              <Card id="s3">
                <Card.Content id="sp3">
                  <div id="st3">three</div>
                </Card.Content>
              </Card>
            </Card.Content>
          </Card>
        </Card.Content>
      </Card>
      {Array.from({ length: 14 }, (_, i) => (
        <Card key={i} id={`f${i}`}>
          <Card.Content>filler {i}</Card.Content>
        </Card>
      ))}
    </AppShell.Sidebar>
    <AppShell.Main id="main">main</AppShell.Main>
  </AppShell>
);

const absorb = { absorb: true } as object;

const Rows = () => (
  <Stage>
    {/* a direct container, first: padding kept at the bottom */}
    <Card id="r-first">
      <Card.Content id="rp-first">
        <Card id="rc-first"><Card.Content>x</Card.Content></Card>
        <div id="rt-first">after</div>
      </Card.Content>
    </Card>
    {/* a direct container, last: bottom padding 0 */}
    <Card id="r-last">
      <Card.Content id="rp-last">
        <div id="rt-last">before</div>
        <Card id="rc-last"><Card.Content>x</Card.Content></Card>
      </Card.Content>
    </Card>
    {/* a wrapped container: not absorbed */}
    <Card id="r-wrap">
      <Card.Content id="rp-wrap">
        <div id="rw-div"><Card id="rc-wrap"><Card.Content>x</Card.Content></Card></div>
      </Card.Content>
    </Card>
    {/* a marked Grid row */}
    <Card id="r-grid">
      <Card.Content id="rp-grid">
        <div id="rt-grid">above</div>
        <Grid id="row-grid" columns={2} {...absorb}>
          <Card id="g1"><Card.Content>a</Card.Content></Card>
          <Card id="g2"><Card.Content>b</Card.Content></Card>
        </Grid>
      </Card.Content>
    </Card>
    {/* a marked HStack row of auto Cards */}
    <Card id="r-hstack">
      <Card.Content id="rp-hstack">
        <HStack id="row-hstack" align="stretch" {...absorb}>
          <Card id="h1" layout="auto"><Card.Content>a</Card.Content></Card>
          <Card id="h2" layout="auto"><Card.Content>b</Card.Content></Card>
        </HStack>
      </Card.Content>
    </Card>
    {/* an unmarked Grid row: ordinary child, not gated */}
    <Card id="r-plain">
      <Card.Content id="rp-plain">
        <Grid id="row-plain" columns={2}>
          <Card id="u1"><Card.Content>a</Card.Content></Card>
          <Card id="u2"><Card.Content>b</Card.Content></Card>
        </Grid>
      </Card.Content>
    </Card>
    {/* no container at all */}
    <Card id="r-none">
      <Card.Content id="rp-none"><div id="rt-none">just text</div></Card.Content>
    </Card>
  </Stage>
);

const Widths = () => (
  <Stage>
    <Card id="w-card">
      <Card.Content id="wp">
        <Card id="w-nested"><Card.Content>nested</Card.Content></Card>
        <VStack id="w-vstack"><div>v</div></VStack>
        <Grid id="w-grid"><div>g</div></Grid>
        <Content id="w-content"><div>c</div></Content>
        <div id="w-div">plain</div>
        <div id="w-fixed" style={{ width: 600 }}>fixed 600</div>
      </Card.Content>
    </Card>
  </Stage>
);

const Portal = () => (
  <Stage>
    <Card id="po-gated">
      <Card.Content id="po-part">
        <Card><Card.Content>nested</Card.Content></Card>
        <Popup trigger={<Button id="open-gated">open gated</Button>}><div id="pop-gated">popup content</div></Popup>
      </Card.Content>
    </Card>
    <Card id="po-plain">
      <Card.Content id="po-part-plain">
        <Popup trigger={<Button id="open-plain">open plain</Button>}><div id="pop-plain">popup content</div></Popup>
      </Card.Content>
    </Card>
  </Stage>
);

const SCENARIOS = { card3: Card3, sidebar: Sidebar, rows: Rows, widths: Widths, portal: Portal, border: Card3 };

type DensityStep = 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';

/** A small shell at one density step: `gated` holds a container directly (the gate applies), otherwise only text. */
const DensityShell = ({ step, gated }: { step: DensityStep; gated: boolean }) => (
  <AppShell layout="sidebar-left" overrides={{ density: setTo({ step }) }}>
    <AppShell.Header id="header">header</AppShell.Header>
    <AppShell.Sidebar id="aside">
      <div id="sbt">sidebar text</div>
      {gated ? (
        <Card id="s1">
          <Card.Content id="sp1">one</Card.Content>
        </Card>
      ) : null}
    </AppShell.Sidebar>
    <AppShell.Main id="main">main</AppShell.Main>
  </AppShell>
);

/** `sidebar-<step>` (gated) and `sidebar-<step>-plain` (not gated) for every density step including `none`. */
const densityScenario = (scenario: string): ReactNode | null => {
  const m = /^sidebar-(none|xs|sm|md|lg|xl)(-plain)?$/.exec(scenario);
  return m ? <DensityShell step={m[1] as DensityStep} gated={m[2] === undefined} /> : null;
};

export const Harness = ({ scenario, nonce }: HarnessProps) => {
  const dense = densityScenario(scenario);
  const Scenario = SCENARIOS[scenario as keyof typeof SCENARIOS];
  return (
    <ToolcribProvider
      theme={{
        initialParameters: scenario === 'border' ? {} : { separation: 'surface' as const },
        nonce,
      }}
    >
      {dense ?? <Scenario />}
      <Ready />
    </ToolcribProvider>
  );
};
