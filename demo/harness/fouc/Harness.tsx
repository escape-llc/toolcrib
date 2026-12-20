// e2e harness for issue #1303 (laws T71, T74-T77), rendered on the server with
// renderToString (entry-server.tsx) and hydrated by entry-client.tsx. It is
// served only by e2e/fouc.spec.ts's own Vite server and never linked from the
// demo. `scenario`:
//  - 'all':    every site on the contract's first-paint start list, plus the
//              component sheets that render server side;
//  - 'layout': auto Cards at every nearest-layout-domain position, alone and
//              inside nested Splitters (T77);
//  - 'surface': surface separation with nested Cards and subtheme Alert and
//              Badge, so the dropped-edge and contrast-domain rules have
//              elements to style (T71);
//  - 'replay': Accordion and Collapsible panels open on their first render (#1308 L-no-replay).
import { useEffect, useState, type ReactNode } from 'react';
import { CalendarDate, Time } from '@internationalized/date';
import {
  Accordion,
  Alert,
  Badge,
  Button,
  Card,
  Collapsible,
  Combobox,
  Content,
  DatePicker,
  Grid,
  Link,
  ScrollArea,
  Splitter,
  Stepper,
  TimeField,
  ToolcribProvider,
  UIGroup,
  useToastActions,
  VStack,
  setTo,
} from '#toolcrib';

export interface HarnessProps {
  scenario: 'all' | 'layout' | 'surface' | 'replay';
  nonce?: string;
}

declare global {
  interface Window {
    __foucReady?: boolean;
    __foucSwitchTheme?: () => void;
  }
}

/** Tells the spec that effects have run (only ever on the client). */
const Ready = () => {
  useEffect(() => {
    window.__foucReady = true;
  }, []);
  return null;
};

const FireToast = () => {
  const { addToast } = useToastActions();
  return (
    <Button data-ai-testid="fire-toast" onClick={() => addToast({ type: 'info', message: 'fouc toast', sticky: true })}>
      Fire toast
    </Button>
  );
};

const OPTIONS = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Bravo' },
  { value: 'c', label: 'Charlie' },
];

const All = () => (
  <VStack>
    <Link href="#top">A link</Link>
    <Button>Primary</Button>
    <Button variant="outline">Outline</Button>
    <FireToast />

    <UIGroup data-ai-testid="group-row">
      <Button variant="outline">One</Button>
      <Button variant="outline">Two</Button>
      <Button variant="outline">Three</Button>
    </UIGroup>
    <UIGroup orientation="vertical">
      <Button variant="secondary">Up</Button>
      <Button variant="secondary">Down</Button>
    </UIGroup>

    <div style={{ height: 160 }}>
      <Content>
        <p>Above the growing region</p>
        <Content.Grow>
          {Array.from({ length: 12 }, (_, i) => (
            <p key={i}>Grow line {i}</p>
          ))}
        </Content.Grow>
      </Content>
    </div>

    <div style={{ height: 320 }}>
      <Splitter id="fouc-outer" orientation="horizontal" initialSplit={50}>
        <Splitter.Panel>
          <Splitter id="fouc-inner" orientation="vertical" initialSplit={50}>
            <Splitter.Panel>
              <Card layout="auto">
                <Card.Content>Inner first</Card.Content>
              </Card>
            </Splitter.Panel>
            <Splitter.Panel>
              <Card layout="auto">
                <Card.Content>Inner second</Card.Content>
              </Card>
            </Splitter.Panel>
          </Splitter>
        </Splitter.Panel>
        <Splitter.Panel>
          <Card layout="auto">
            <Card.Content>Outer second</Card.Content>
          </Card>
        </Splitter.Panel>
      </Splitter>
    </div>

    <Accordion
      id="fouc-accordion"
      defaultValue="one"
      items={[
        { value: 'one', title: 'Open section', content: <p>Open content</p> },
        { value: 'two', title: 'Closed section', content: <p>Closed content</p> },
      ]}
    />

    <Collapsible id="fouc-collapsible-open" trigger="Open collapsible" defaultOpen>
      <p>Visible panel</p>
    </Collapsible>
    <Collapsible id="fouc-collapsible-closed" trigger="Closed collapsible">
      <p>Hidden panel</p>
    </Collapsible>

    <Combobox multiple aria-label="Letters" options={OPTIONS} defaultValue={['a', 'b']} />

    <ScrollArea type="always" maxHeight="6rem">
      {Array.from({ length: 15 }, (_, i) => (
        <p key={i}>Scroll line {i}</p>
      ))}
    </ScrollArea>

    <DatePicker aria-label="Day" defaultValue={new CalendarDate(2026, 3, 15)} />
    {/* 24-hour: the space before AM/PM differs between Node's and a browser's
        ICU data, which fails hydration for a reason unrelated to styling. */}
    <TimeField aria-label="Time" hourCycle={24} defaultValue={new Time(9, 30)} />

    <Stepper
      id="fouc-stepper"
      steps={[
        { id: 'first', label: 'First', content: <p>Step one</p> },
        { id: 'second', label: 'Second', content: <p>Step two</p> },
      ]}
    />
  </VStack>
);

const ORIENTATIONS = ['horizontal', 'vertical'] as const;

/** The thing under test: an auto Card. */
const Leaf = ({ testId }: { testId: string }) => (
  <Card layout="auto" data-ai-testid={testId}>
    <Card.Content>{testId}</Card.Content>
  </Card>
);

const innerPair = (outer: string, outerSlot: string, inner: (typeof ORIENTATIONS)[number]) => (
  <Splitter id={`nest-${outer}-${inner}-${outerSlot}`} orientation={inner} initialSplit={50}>
    <Splitter.Panel>
      <Leaf testId={`card-nest-${outer}-${outerSlot}-${inner}-first`} />
    </Splitter.Panel>
    <Splitter.Panel>
      <Leaf testId={`card-nest-${outer}-${outerSlot}-${inner}-second`} />
    </Splitter.Panel>
  </Splitter>
);

const Layout = () => (
  <VStack>
    {/* No layout domain at all. */}
    <div style={{ height: 80 }}>
      <Leaf testId="card-none" />
    </div>

    {/* One level: the four possible nearest domains. */}
    {ORIENTATIONS.map(o => (
      <div key={o} style={{ height: 200 }}>
        <Splitter id={`single-${o}`} orientation={o} initialSplit={50}>
          <Splitter.Panel>
            <Leaf testId={`card-single-${o}-first`} />
          </Splitter.Panel>
          <Splitter.Panel>
            <Leaf testId={`card-single-${o}-second`} />
          </Splitter.Panel>
        </Splitter>
      </div>
    ))}

    {/* Two levels: every outer orientation and slot around every inner one. */}
    {ORIENTATIONS.map(outer =>
      ORIENTATIONS.map(inner => (
        <div key={`${outer}-${inner}`} style={{ height: 300 }}>
          <Splitter id={`nest-${outer}-${inner}`} orientation={outer} initialSplit={50}>
            <Splitter.Panel>{innerPair(outer, 'first', inner)}</Splitter.Panel>
            <Splitter.Panel>{innerPair(outer, 'second', inner)}</Splitter.Panel>
          </Splitter>
        </div>
      ))
    )}

    {/* Three levels, the two outer ones of the other orientation. */}
    {ORIENTATIONS.map(inner => {
      const other = inner === 'horizontal' ? 'vertical' : 'horizontal';
      return (
        <div key={inner} style={{ height: 400 }}>
          <Splitter id={`deep-${inner}-a`} orientation={other} initialSplit={60}>
            <Splitter.Panel>
              <Splitter id={`deep-${inner}-b`} orientation={other} initialSplit={60}>
                <Splitter.Panel>
                  <Splitter id={`deep-${inner}-c`} orientation={inner} initialSplit={50}>
                    <Splitter.Panel>
                      <Leaf testId={`card-deep-${inner}-first`} />
                    </Splitter.Panel>
                    <Splitter.Panel>
                      <Leaf testId={`card-deep-${inner}-second`} />
                    </Splitter.Panel>
                  </Splitter>
                </Splitter.Panel>
                <Splitter.Panel>
                  <div>filler</div>
                </Splitter.Panel>
              </Splitter>
            </Splitter.Panel>
            <Splitter.Panel>
              <div>filler</div>
            </Splitter.Panel>
          </Splitter>
        </div>
      );
    })}
  </VStack>
);

const Surface = () => (
  <VStack>
    <Card>
      <Card.Content>
        Level one
        <Card>
          <Card.Content>
            Level two
            <Card>
              <Card.Content>Level three</Card.Content>
            </Card>
          </Card.Content>
        </Card>
      </Card.Content>
    </Card>
    {/* #1308 step 6 (T71): a part whose last child is a marked row of containers, and one holding a wrapped container */}
    <Card>
      <Card.Content>
        <div>Above the row</div>
        <Grid columns={2} {...({ absorb: true } as object)}>
          <Card><Card.Content>Cell one</Card.Content></Card>
          <Card><Card.Content>Cell two</Card.Content></Card>
        </Grid>
      </Card.Content>
    </Card>
    <Card>
      <Card.Content>
        <div><Card><Card.Content>Wrapped</Card.Content></Card></div>
      </Card.Content>
    </Card>
    <Alert subtheme="warning">
      <Alert.Title>Warning title</Alert.Title>
      <Alert.Description>Warning description</Alert.Description>
    </Alert>
    <Card>
      <Card.Content>
        <Badge subtheme="success">On a surface</Badge>
        <Alert subtheme="error">
          <Alert.Title>Nested alert</Alert.Title>
        </Alert>
      </Card.Content>
    </Card>
  </VStack>
);

/** A panel under observation: `data-replay` names it to the spec. */
const Replayed = ({ name, children }: { name: string; children: ReactNode }) => <div data-replay={name}>{children}</div>;

/** #1308 L-no-replay: every way a panel can be open on its first render. */
const Replay = () => {
  const [open, setOpen] = useState(true);
  return (
    <VStack>
      <Replayed name="accordion-default">
        <Accordion id="replay-accordion" defaultValue="one" items={[{ value: 'one', title: 'Accordion default', content: <p>Body</p> }]} />
      </Replayed>
      <Replayed name="accordion-multiple-expand">
        <Accordion
          id="replay-accordion-multiple"
          type="multiple"
          defaultValue="one"
          overrides={{ panel: setTo({ animation: 'expand' }) }}
          items={[{ value: 'one', title: 'Accordion multiple', content: <p>Body</p> }]}
        />
      </Replayed>
      <Replayed name="collapsible-default">
        <Collapsible id="replay-collapsible" trigger="Collapsible default" defaultOpen>
          <p>Body</p>
        </Collapsible>
      </Replayed>
      <Replayed name="collapsible-controlled">
        <Collapsible id="replay-collapsible-controlled" trigger="Collapsible controlled" isOpen={open} onOpenChange={setOpen}>
          <p>Body</p>
        </Collapsible>
      </Replayed>
    </VStack>
  );
};

const SCENARIOS = { all: All, layout: Layout, surface: Surface, replay: Replay };

export const Harness = ({ scenario, nonce }: HarnessProps) => {
  const Scenario = SCENARIOS[scenario];
  return (
    <ToolcribProvider
      theme={{
        // A dark, saturated, non-default theme: an element styled by nothing
        // (or by a fallback) then differs from the themed one.
        initialParameters: {
          isDarkMode: true,
          baseColor: { h: 150, s: 70, v: 40 },
          cornerRadiusMode: 'lg',
          paddingMode: { base: 'sm', lg: 'lg' },
          ...(scenario === 'surface' ? { separation: 'surface' as const } : {}),
        },
        nonce,
      }}
    >
      <Scenario />
      <Ready />
    </ToolcribProvider>
  );
};
