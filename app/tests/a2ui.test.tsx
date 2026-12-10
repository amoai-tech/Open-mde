import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { CopilotKitProvider } from "@copilotkit/react-core/v2";
import {
  GenerativeUISurface,
  standardUI,
  useGenerativeUIRuntime,
} from "@copilotkit/react-core/v2/generative-ui";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import {
  CARD_DESCRIPTION,
  generativeUiProviderOptions,
  OMITTED_STANDARD_COMPONENTS,
  OPENBOT_UI,
  OPENBOT_UI_THEME,
} from "@/lib/copilot/a2ui";
import { CHART_DESCRIPTION } from "@/lib/copilot/a2ui-chart";
import { NATIVE_UI_GUIDANCE } from "@/lib/copilot/a2ui-guidance";
import {
  SurfaceLifecycle,
  withPartsAppliedApart,
} from "@/lib/copilot/surface-lifecycle";
import { MDE_DISCOVERY_COMPONENTS } from "./mde-discovery-fixture";

beforeAll(() => GlobalRegistrator.register());
afterEach(cleanup);
afterAll(() => GlobalRegistrator.unregister());

const THREAD = "thread-trip";

/** What the runtime commits for a `render_ui` call that targets the "trip" surface. */
function Committed() {
  const runtime = useGenerativeUIRuntime();
  useEffect(() => {
    if (!runtime) return;
    runtime.manager.setActiveThread(THREAD);
    runtime.manager.ingest(THREAD, undefined, {
      surfaceId: "trip",
      target: "trip",
      catalogId: OPENBOT_UI.id,
      status: "ready",
      rejected: [],
      operations: [
        {
          version: "1.0",
          createSurface: {
            surfaceId: "trip",
            catalogId: OPENBOT_UI.id,
            dataModel: { destination: "Paris" },
          },
        },
        {
          version: "1.0",
          updateComponents: {
            surfaceId: "trip",
            components: [
              { id: "root", component: "Card", child: "fields" },
              {
                id: "fields",
                component: "Column",
                children: ["title", "destination"],
              },
              { id: "title", component: "Text", text: "Trip preferences" },
              {
                id: "destination",
                component: "TextField",
                label: "Destination",
                value: { "@path": "/destination" },
              },
            ],
          },
        },
      ],
    });
  }, [runtime]);
  return null;
}

test("the catalog draws a committed surface in OpenBot's tokens", async () => {
  const view = render(
    <CopilotKitProvider {...generativeUiProviderOptions(true)}>
      <Committed />
      <GenerativeUISurface id="trip" />
    </CopilotKitProvider>,
  );
  expect(await view.findByText("Trip preferences")).toBeTruthy();
  const field = view.getByRole("textbox", { name: "Destination" });
  expect((field as HTMLInputElement).value).toBe("Paris");

  // The theme is a stylesheet on the surface root, and it points at the app's own variables, which
  // switch under `.dark` themselves.
  const sheet = view.container.querySelector(".a2ui-surface style");
  expect(sheet?.textContent).toContain("--a2ui-color-accent:var(--primary)");
  expect(sheet?.textContent).toContain("--a2ui-color-surface:var(--card)");
});

test("disabled and unresolved deployments do not send the catalog", () => {
  expect(generativeUiProviderOptions(false)).toEqual({});
  expect(generativeUiProviderOptions(undefined)).toEqual({});
  expect(generativeUiProviderOptions(true).generativeUI).toEqual({
    ui: OPENBOT_UI,
    theme: OPENBOT_UI_THEME,
  });
});

test("the catalog is the standard one, less the omitted components, plus Breakdown and the BI components, and without the gallery", () => {
  expect(OPENBOT_UI.id).toBe("openbot/ui@1");
  const expected = Object.keys(standardUI.manifestComponents).filter(
    (name) =>
      !(OMITTED_STANDARD_COMPONENTS as readonly string[]).includes(name),
  );
  expect([...OPENBOT_UI.components.keys()].sort()).toEqual(
    [...expected, "Breakdown", "KpiCard", "FilterBar", "SourceNote"].sort(),
  );
  expect(expected).toHaveLength(65);
  // The A2UI 1.0 basic components, under their A2UI names.
  for (const name of [
    "Text",
    "Image",
    "Icon",
    "Video",
    "AudioPlayer",
    "Row",
    "Column",
    "List",
    "Card",
    "Tabs",
    "Divider",
    "Modal",
    "Button",
    "CheckBox",
    "TextField",
    "DateTimeInput",
    "ChoicePicker",
    "Slider",
  ])
    expect(OPENBOT_UI.components.has(name)).toBe(true);
  expect(OPENBOT_UI.components.has("Table")).toBe(true);
  expect(OPENBOT_UI.components.has("Chart")).toBe(true);
  // Map needs maplibre-gl; the other three send linked domains to Google's favicon service.
  for (const name of ["Map", "Favicon", "LinkCard", "Citation"])
    expect(OPENBOT_UI.components.has(name)).toBe(false);
  // The gallery components keep their separate per-Bot tool and grant path.
  expect(OPENBOT_UI.components.has("showTable")).toBe(false);
  expect(OPENBOT_UI.components.has("askForm")).toBe(false);
});

/*
 * ONE FRAME, NOT A FRAME INSIDE A FRAME. The conversation draws every interface inside a card of its
 * own, and the standard Card is "only for an interactive panel", so a Bot wrapped an interactive
 * answer in a Card: two borders, one inset in the other. Measured on the trip budget, GPT-5.6 Terra
 * did 10 times in 10 and Claude Sonnet 5.5 5 in 5. The Card a Bot is offered now says the
 * conversation frames the interface already, and draws exactly as the standard one does.
 */
test("a Card is the standard one but for its words, which say the conversation already frames an interface", () => {
  const theirs = standardUI.manifestComponents.Card;
  const ours = OPENBOT_UI.manifestComponents.Card;
  if (!theirs || !ours) throw new Error("No Card in the catalog.");
  expect({ ...ours, description: undefined }).toEqual({
    ...theirs,
    description: undefined,
  });
  expect(OPENBOT_UI.components.get("Card")?.component).toBe(
    standardUI.components.get("Card")?.component,
  );
  expect(ours.description).toBe(CARD_DESCRIPTION);
  expect(CARD_DESCRIPTION).toContain(
    "The conversation already draws every interface inside a card of its own",
  );
  expect(CARD_DESCRIPTION).toContain("such as cards in a Grid");
  // And every Bot is told the same in its context, beside the catalog.
  expect(NATIVE_UI_GUIDANCE).toContain(
    "The conversation already shows every interface you draw inside a card of its own, so the top level of a surface needs no Card",
  );
});

/*
 * OpenBot draws the Chart itself, to fix the standard one's display bugs, but a Bot asks for it in
 * exactly the standard words: the same props, the same events, so an answer written for the
 * standard catalog draws unchanged.
 */
test("a Chart takes the standard props and events, and its words add how to chart a figure", () => {
  const theirs = standardUI.manifestComponents.Chart;
  const ours = OPENBOT_UI.manifestComponents.Chart;
  if (!theirs || !ours) throw new Error("No Chart in the catalog.");
  expect({ ...ours, description: undefined }).toEqual({
    ...theirs,
    description: undefined,
  });
  expect(OPENBOT_UI.components.get("Chart")?.component).not.toBe(
    standardUI.components.get("Chart")?.component,
  );
  expect(ours.description).toBe(CHART_DESCRIPTION);
  expect(CHART_DESCRIPTION).toContain(theirs.description ?? "");
  // And every Bot is told, beside the catalog, how the BI components make up an answer.
  for (const name of ["KpiCard", "FilterBar", "SourceNote", "horizontal bar"])
    expect(NATIVE_UI_GUIDANCE).toContain(name);
});

/** The trip budget a starter task asks for: three number fields and a total the Bot computes. */
function Budget() {
  const runtime = useGenerativeUIRuntime();
  useEffect(() => {
    if (!runtime) return;
    const field = (key: string, label: string) => ({
      id: key,
      component: "TextField",
      label,
      variant: "number",
      value: { "@path": `/${key}` },
    });
    runtime.manager.setActiveThread(THREAD);
    runtime.manager.ingest(THREAD, undefined, {
      surfaceId: "budget",
      target: "budget",
      catalogId: OPENBOT_UI.id,
      status: "ready",
      rejected: [],
      operations: [
        {
          version: "1.0",
          createSurface: {
            surfaceId: "budget",
            catalogId: OPENBOT_UI.id,
            dataModel: { transport: 100, lodging: 200, food: 80, note: "" },
          },
        },
        {
          version: "1.0",
          updateComponents: {
            surfaceId: "budget",
            components: [
              { id: "root", component: "Card", child: "fields" },
              {
                id: "fields",
                component: "Column",
                children: [
                  "transport",
                  "lodging",
                  "food",
                  "total",
                  "note",
                  "echo",
                ],
              },
              field("transport", "Transport ($)"),
              field("lodging", "Lodging ($)"),
              field("food", "Food ($)"),
              {
                id: "total",
                component: "Text",
                text: {
                  "@call": "calc",
                  args: {
                    expression: "'Total $' + (transport + lodging + food)",
                    transport: { "@path": "/transport" },
                    lodging: { "@path": "/lodging" },
                    food: { "@path": "/food" },
                  },
                },
              },
              {
                id: "note",
                component: "TextField",
                label: "Note",
                value: { "@path": "/note" },
              },
              {
                id: "echo",
                component: "Text",
                text: {
                  "@call": "calc",
                  args: {
                    expression: "'Note ' + (note + 1)",
                    note: { "@path": "/note" },
                  },
                },
              },
            ],
          },
        },
      ],
    });
  }, [runtime]);
  return null;
}

test("a number field writes a number, so a total the Bot computes adds instead of joining", async () => {
  const view = render(
    <CopilotKitProvider {...generativeUiProviderOptions(true)}>
      <Budget />
      <GenerativeUISurface id="budget" />
    </CopilotKitProvider>,
  );
  expect(await view.findByText("Total $380")).toBeTruthy();

  // As a person changes it: select the amount and type over it.
  const user = userEvent.setup({ document });
  const lodging = view.getByLabelText("Lodging ($)") as HTMLInputElement;
  await user.clear(lodging);
  await user.type(lodging, "250");
  // A string "250" in the data model made this "Total $10025080".
  expect(await view.findByText("Total $430")).toBeTruthy();

  // An emptied field stays empty, so a person can start the amount again.
  await user.clear(lodging);
  expect(lodging.value).toBe("");
  await user.type(lodging, "300");
  expect(await view.findByText("Total $480")).toBeTruthy();

  // Other fields still write text.
  await user.type(view.getByLabelText("Note"), "5");
  expect(await view.findByText("Note 51")).toBeTruthy();
});

/** Source-shaped synthetic results, not live inventory or model output. */
function MdeDiscovery() {
  const runtime = useGenerativeUIRuntime();
  useEffect(() => {
    if (!runtime) return;
    runtime.manager.setActiveThread(THREAD);
    runtime.manager.ingest(THREAD, undefined, {
      surfaceId: "mde-discovery",
      target: "mde-discovery",
      catalogId: OPENBOT_UI.id,
      status: "ready",
      rejected: [],
      operations: [
        {
          version: "1.0",
          createSurface: {
            surfaceId: "mde-discovery",
            catalogId: OPENBOT_UI.id,
            dataModel: { day: 0 },
          },
        },
        {
          version: "1.0",
          updateComponents: {
            surfaceId: "mde-discovery",
            components: MDE_DISCOVERY_COMPONENTS,
          },
        },
      ],
    });
  }, [runtime]);
  return null;
}

test("MDE discovery renders native listing, comparison and interactive itinerary without invented media", async () => {
  const view = render(
    <CopilotKitProvider {...generativeUiProviderOptions(true)}>
      <MdeDiscovery />
      <GenerativeUISurface id="mde-discovery" />
    </CopilotKitProvider>,
  );
  expect(await view.findByText("COP 3,200,000/month")).toBeTruthy();
  const table = view.getByRole("table", { name: "QA rental comparison" });
  expect(table.textContent).toContain("QA apartment A");
  expect(table.textContent).toContain("COP 3,200,000");
  expect(table.textContent).toContain("Unknown");
  expect(table.textContent).toContain("QA apartment B");
  expect(view.container.querySelector("img")).toBeNull();
  expect(await view.findByText("Plaza Botero")).toBeTruthy();
  const user = userEvent.setup({ document });
  await user.click(view.getByRole("tab", { name: "Day 2" }));
  expect(await view.findByText("Guatapé")).toBeTruthy();
  expect(
    view.getByRole("tab", { name: "Day 2" }).getAttribute("aria-selected"),
  ).toBe("true");
  expect(table.textContent).toContain("COP 3,200,000");
  await user.click(view.getByRole("tab", { name: "Day 1" }));
  expect(await view.findByText("Plaza Botero")).toBeTruthy();
});

function badRental() {
  return {
    id: "rental",
    component: "EntityCard",
    title: "QA rental replay",
    description: ["Furnished", "Two bedrooms"],
    href: "https://example.test/listing",
    image: "https://example.test/fixture-photo.jpg",
  };
}

function siblingRental() {
  return {
    id: "sibling",
    component: "EntityCard",
    title: "QA valid sibling",
    description: "One bedroom",
    image: "https://example.test/sibling.jpg",
  };
}

function rentalOperations() {
  return [
    {
      version: "1.0" as const,
      createSurface: {
        surfaceId: "rental-replay",
        catalogId: OPENBOT_UI.id,
        components: [
          { id: "root", component: "Column", children: ["rental", "sibling"] },
          badRental(),
          siblingRental(),
        ],
      },
    },
  ];
}

function rentalUpdate() {
  return {
    version: "1.0" as const,
    updateComponents: {
      surfaceId: "rental-replay",
      components: [{ ...badRental(), description: "Furnished · Two bedrooms" }],
    },
  };
}

type RentalStage = "bad" | "retry" | "corrected" | "repeated";

function RentalReplay({
  stage,
  describe,
}: {
  stage: RentalStage;
  describe: (value: unknown) => void;
}) {
  const runtime = useGenerativeUIRuntime();
  useEffect(() => {
    if (!runtime) return;
    runtime.manager.setActiveThread(THREAD);
    const content = {
      surfaceId: "rental-replay",
      target: "rental-replay",
      catalogId: OPENBOT_UI.id,
      status: stage === "retry" ? ("streaming" as const) : ("ready" as const),
      rejected: [],
      operations:
        stage === "corrected" || stage === "repeated"
          ? [...rentalOperations(), rentalUpdate()]
          : rentalOperations(),
    };
    const before = structuredClone(content);
    runtime.manager.ingest(THREAD, undefined, content);
    expect(content).toEqual(before);
    describe(runtime.manager.describeSurfaces(THREAD));
  }, [runtime, stage, describe]);
  return null;
}

test("MDE keeps live native rejection feedback and corrects the existing surface without losing photos", async () => {
  let description: unknown;
  const describe = (value: unknown) => {
    description = value;
  };
  const surface = (stage: RentalStage) => (
    <CopilotKitProvider {...generativeUiProviderOptions(true)}>
      <SurfaceLifecycle />
      <RentalReplay stage={stage} describe={describe} />
      <GenerativeUISurface id="rental-replay" />
    </CopilotKitProvider>
  );
  const view = render(surface("bad"));
  expect(await view.findByText("QA valid sibling")).toBeTruthy();
  expect(view.queryByText("QA rental replay")).toBeNull();
  expect(description).toEqual({
    "rental-replay": {
      target: "rental-replay",
      rejected: [
        'operation 2: component "rental": description: Expected string, received array',
      ],
    },
  });
  expect(
    view.container.querySelector('img[src="https://example.test/sibling.jpg"]'),
  ).not.toBeNull();

  // A later run opens the existing surface, then appends the corrected component.
  view.rerender(surface("retry"));
  view.rerender(surface("corrected"));
  expect(await view.findByText("Furnished · Two bedrooms")).toBeTruthy();
  expect(view.getByRole("link", { name: /QA rental replay/ })).toBeTruthy();
  expect(
    view.container.querySelector(
      'img[src="https://example.test/fixture-photo.jpg"]',
    ),
  ).not.toBeNull();
  expect(description).toEqual({ "rental-replay": { target: "rental-replay" } });
  expect(view.getAllByText("QA valid sibling")).toHaveLength(1);

  // Repeated delivery is idempotent, including the previously rejected operation.
  view.rerender(surface("repeated"));
  expect(view.getAllByText("Furnished · Two bedrooms")).toHaveLength(1);
  expect(description).toEqual({ "rental-replay": { target: "rental-replay" } });
  view.unmount();

  // Fresh manager: replay the persisted native update, not a fabricated history repair.
  const replay = render(surface("corrected"));
  expect(await replay.findByText("Furnished · Two bedrooms")).toBeTruthy();
  expect(replay.getAllByText("QA rental replay")).toHaveLength(1);
  // An old rejection remains reportable when a fresh manager reconstructs a
  // snapshot without render-call boundaries. Do not suppress this feedback.
  expect(description).toEqual({
    "rental-replay": {
      target: "rental-replay",
      rejected: [
        'operation 2: component "rental": description: Expected string, received array',
      ],
    },
  });
  expect(
    replay.container.querySelector(
      'img[src="https://example.test/fixture-photo.jpg"]',
    ),
  ).not.toBeNull();
});

test("native lifecycle preserves component update payloads and only splits inline creates", () => {
  const update = {
    operations: [
      {
        version: "1.0",
        updateComponents: {
          surfaceId: "rental-replay",
          components: [badRental()],
        },
      },
    ],
  };
  const beforeUpdate = structuredClone(update);
  expect(withPartsAppliedApart(update)).toBe(update);
  expect(update).toEqual(beforeUpdate);
  const content: { operations: unknown[] } = { operations: rentalOperations() };
  const before = structuredClone(content);
  const split = withPartsAppliedApart(content);
  expect(split.operations).toHaveLength(4);
  expect(split.operations[2]).toEqual({
    version: "1.0",
    updateComponents: { surfaceId: "rental-replay", components: [badRental()] },
  });
  expect(content).toEqual(before);
});
