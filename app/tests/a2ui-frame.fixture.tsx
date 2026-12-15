import type { Message } from "@ag-ui/core";
import {
  CopilotChatConfigurationProvider,
  CopilotKitProvider,
} from "@copilotkit/react-core/v2";
import { QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { ChatTranscript } from "@/components/channels/chat-transcript";
import { TooltipProvider } from "@/components/ui/tooltip";
import { generativeUiProviderOptions, OPENBOT_UI } from "@/lib/copilot/a2ui";
import { SurfaceLifecycle } from "@/lib/copilot/surface-lifecycle";
import { MDE_DISCOVERY_COMPONENTS } from "./mde-discovery-fixture";
import { WatchedQueryClient } from "./watched-query-client";

/**
 * A conversation with interfaces a Bot drew, as a page of its own for a2ui-frame.test.tsx to bundle
 * and load in Chromium. Each interface arrives the way the runtime delivers it, as a
 * `generative-ui-surface` activity, so CopilotKit's own renderer draws its frame around it.
 *
 * `?only=<surface>` draws one of them, under the starter request that asks for a trip budget.
 */
const THREAD = "thread-a2ui-frame";

type Component = Record<string, unknown> & { id: string; component: string };

function surface(surfaceId: string, components: Component[]): Message {
  return {
    id: `activity-${surfaceId}`,
    role: "activity",
    activityType: "generative-ui-surface",
    content: {
      surfaceId,
      target: "chat",
      catalogId: OPENBOT_UI.id,
      status: "ready",
      rejected: [],
      operations: [
        {
          version: "1.0",
          createSurface: {
            surfaceId,
            catalogId: OPENBOT_UI.id,
            dataModel:
              surfaceId === "mde-discovery"
                ? { day: 0 }
                : { transport: 100, lodging: 250, food: 80 },
          },
        },
        { version: "1.0", updateComponents: { surfaceId, components } },
      ],
    },
  };
}

const amount = (key: string, label: string): Component => ({
  id: key,
  component: "TextField",
  label,
  variant: "number",
  value: { "@path": `/${key}` },
});

/** What the trip budget starter draws: everything in one Card. */
const BUDGET: Component[] = [
  { id: "root", component: "Card", child: "body" },
  {
    id: "body",
    component: "Column",
    children: ["title", "caption", "total", "transport", "lodging", "food"],
  },
  {
    id: "title",
    component: "Text",
    text: "Weekend trip budget",
    size: "lg",
    strong: true,
  },
  {
    id: "caption",
    component: "Text",
    text: "Sample amounts, not live prices. Edit each cost to update the total.",
    color: "secondary",
    size: "sm",
  },
  {
    id: "total",
    component: "Text",
    strong: true,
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
  amount("transport", "Transport ($)"),
  amount("lodging", "Lodging ($)"),
  amount("food", "Food ($)"),
];

const SURFACES: Record<string, Component[]> = {
  budget: BUDGET,
  /** A Card that names itself for a screen reader. */
  labelled: [
    {
      id: "root",
      component: "Card",
      child: "line",
      accessibility: { label: "Packing list" },
    },
    { id: "line", component: "Text", text: "Passport, charger, rain jacket." },
  ],
  /** No Card at all: the frame is the only box the interface has. */
  plain: [
    { id: "root", component: "Column", children: ["heading", "line"] },
    {
      id: "heading",
      component: "Text",
      text: "Before you go",
      strong: true,
    },
    {
      id: "line",
      component: "Text",
      text: "Check the forecast and book the train by Thursday.",
      color: "secondary",
    },
  ],
  /** A Card that draws no box of its own. */
  section: [
    { id: "root", component: "Card", variant: "section", child: "line" },
    { id: "line", component: "Text", text: "Saturday: museum, then dinner." },
  ],
};

const REPLAY: Component[] = [
  { id: "root", component: "Column", children: ["broken", "valid"] },
  {
    id: "broken",
    component: "EntityCard",
    title: "QA recovered apartment",
    description: ["Furnished", "Two bedrooms"],
    href: "http://openbot.test/listing",
    image: "http://openbot.test/rejected-photo.svg",
  },
  {
    id: "valid",
    component: "EntityCard",
    title: "QA valid apartment",
    description: "One bedroom",
    image: "http://openbot.test/fixture-photo.svg",
    meta: "COP 2,400,000/month",
  },
];

// Stored native operations from two calls. Do not rewrite the rejected original.
function rentalReplay(corrected: boolean, retired = false): Message {
  const original = {
    version: "1.0",
    createSurface: {
      surfaceId: "mde-replay",
      catalogId: OPENBOT_UI.id,
      components: REPLAY,
    },
  };
  const repair = {
    version: "1.0",
    updateComponents: {
      surfaceId: "mde-replay",
      components: [
        {
          ...REPLAY[1],
          description: "Furnished · Two bedrooms",
          // Both images are local fixtures; this update uses the replacement photo.
          image: "http://openbot.test/fixture-photo.svg",
        },
      ],
    },
  };
  const operations: Record<string, unknown>[] = [original];
  if (corrected || retired) operations.push(repair);
  if (retired) {
    operations.push({
      version: "1.0",
      deleteSurface: { surfaceId: "mde-replay" },
    });
  }
  return {
    id: "activity-mde-replay",
    role: "activity",
    activityType: "generative-ui-surface",
    content: {
      surfaceId: "mde-replay",
      target: "chat",
      catalogId: OPENBOT_UI.id,
      status: "ready",
      rejected: [],
      operations,
    },
  };
}
const STARTER_BY_SURFACE = new Map([
  [
    "mde-discovery",
    "Show the synthetic QA apartments, compare them, and plan two itinerary days.",
  ],
  ["mde-replay", "Show the synthetic QA rental results."],
]);
const SURFACE_BY_NAME = new Map<string, Record<string, Component[]>>([
  ["mde-discovery", { "mde-discovery": MDE_DISCOVERY_COMPONENTS }],
  ["mde-replay", { "mde-replay": REPLAY }],
]);
const requested = new URLSearchParams(location.search).get("only");
const only =
  requested &&
  (SURFACE_BY_NAME.has(requested) || Object.hasOwn(SURFACES, requested))
    ? requested
    : null;
const replacement = new URLSearchParams(location.search).get("replacement");
const replacing =
  only === "mde-replay" &&
  (replacement === "created" || replacement === "retired");
const messages: Message[] = [
  {
    id: "u1",
    role: "user",
    content:
      STARTER_BY_SURFACE.get(only ?? "") ??
      "Build an interactive weekend trip budget in this conversation. Start with transport $100, lodging $200 and food $80.",
  },
  ...Object.entries(SURFACE_BY_NAME.get(only ?? "") ?? SURFACES)
    .filter(([name]) => !only || name === only)
    .map(([name, components]) =>
      name === "mde-replay"
        ? rentalReplay(
            new URLSearchParams(location.search).has("corrected") || replacing,
            replacement === "retired",
          )
        : surface(name, components),
    ),
  ...(replacing
    ? [
        surface("mde-replacement", [
          REPLAY[0],
          {
            ...REPLAY[1],
            description: "Furnished · Two bedrooms",
            image: "http://openbot.test/fixture-photo.svg",
          },
          REPLAY[2],
        ]),
      ]
    : []),
];

const queryClient = new WatchedQueryClient({
  defaultOptions: { queries: { retry: false } },
});

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <QueryClientProvider client={queryClient}>
      <CopilotKitProvider
        runtimeUrl="/api/copilotkit"
        {...generativeUiProviderOptions(true)}
      >
        <SurfaceLifecycle />
        <CopilotChatConfigurationProvider agentId="default" threadId={THREAD}>
          <TooltipProvider>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                height: "100vh",
              }}
            >
              <ChatTranscript messages={messages} restoring={false} />
            </div>
          </TooltipProvider>
        </CopilotChatConfigurationProvider>
      </CopilotKitProvider>
    </QueryClientProvider>,
  );
}
