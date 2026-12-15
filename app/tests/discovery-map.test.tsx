import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import {
  CopilotKitProvider,
  useRenderToolCall,
} from "@copilotkit/react-core/v2";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { useDrawnTool } from "@/components/channels/tool-activity";
import { DiscoveryMap } from "@/components/maps/discovery-map";
import { MdeRentalMapTool } from "@/lib/copilot/mde-rental-map-tool";
import type { DiscoveryResult } from "@/lib/mde/discovery-contract";

beforeAll(() => GlobalRegistrator.register());
afterEach(cleanup);
afterAll(() => GlobalRegistrator.unregister());

const record = (id: string, lat?: number): DiscoveryResult => ({
  ref: { provider: "mde", kind: "rental", recordId: id },
  title: `Apartment ${id}`,
  media: [],
  facts: {},
  actions: [],
  ...(lat === undefined
    ? {}
    : { location: { value: { lat, lng: -75.59, precision: "unknown" } } }),
});

test("missing map configuration leaves the grounded list usable without any provider request", () => {
  const { getByText, getByRole, queryByRole } = render(
    <DiscoveryMap
      results={[record("A", 6.2), record("B")]}
      apiKey=""
      mapId=""
    />,
  );
  expect(getByText("1 of 2 listings have coordinates.")).toBeTruthy();
  expect(
    getByText("Map unavailable. Use the location list below."),
  ).toBeTruthy();
  expect(queryByRole("button", { name: "Show map" })).toBeNull();
  const a = getByRole("button", { name: /Apartment A/ });
  fireEvent.click(a);
  expect(a.getAttribute("aria-pressed")).toBe("true");
  expect(
    (getByRole("button", { name: /Apartment B/ }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
});

test("no coordinates means no Google map or fabricated pin", () => {
  const { getByText, queryByRole } = render(
    <DiscoveryMap
      results={[record("A")]}
      apiKey="synthetic"
      mapId="synthetic"
    />,
  );
  expect(getByText("No listings have usable coordinates.")).toBeTruthy();
  expect(queryByRole("button", { name: "Show map" })).toBeNull();
});

test("maps are loaded only when the customer chooses to open them", () => {
  const { getByRole, queryByLabelText } = render(
    <DiscoveryMap
      results={[record("A", 6.2)]}
      apiKey="synthetic"
      mapId="synthetic"
    />,
  );
  expect(getByRole("button", { name: "Show map" })).toBeTruthy();
  expect(queryByLabelText("Interactive Google map")).toBeNull();
});

test("native CopilotKit renders a completed rental tool result, not its model arguments", async () => {
  const id = "8f1a6f3e-0000-4000-8000-000000000001";
  const call = {
    id: "search-map-call",
    type: "function" as const,
    function: {
      name: "searchRentals",
      arguments: JSON.stringify({
        title: "Do not use model coordinates",
        latitude: 0,
        longitude: 0,
      }),
    },
  };
  const answer = JSON.stringify({
    listings: [
      {
        listingId: id,
        ref: { provider: "mde", kind: "rental", recordId: id },
        title: "Actual returned listing",
        location: { latitude: 6.245, longitude: -75.59, accuracy: "unknown" },
      },
    ],
    returned: 1,
    truncated: false,
    mayHaveMore: false,
  });
  function Draw() {
    const isDrawn = useDrawnTool();
    const renderTool = useRenderToolCall();
    return isDrawn("searchRentals")
      ? renderTool({
          toolCall: call,
          toolMessage: {
            id: "answer",
            role: "tool",
            toolCallId: call.id,
            content: answer,
          },
        })
      : null;
  }
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, enabled: false } },
  });
  const tree = render(
    <QueryClientProvider client={client}>
      <CopilotKitProvider>
        <MdeRentalMapTool />
        <Draw />
      </CopilotKitProvider>
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(tree.getByText("Actual returned listing")).toBeTruthy(),
  );
  expect(tree.getByText("1 of 1 listings have coordinates.")).toBeTruthy();
  expect(tree.queryByText("Do not use model coordinates")).toBeNull();
  tree.unmount();
  client.clear();
});
