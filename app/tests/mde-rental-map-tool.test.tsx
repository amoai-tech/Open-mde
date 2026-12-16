import {
  afterAll,
  afterEach,
  beforeAll,
  expect,
  mock,
  spyOn,
  test,
} from "bun:test";
import {
  CopilotKitProvider,
  useRenderToolCall,
} from "@copilotkit/react-core/v2";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, waitFor } from "@testing-library/react";
import { useDrawnTool } from "@/components/channels/tool-activity";
import { TurnInFlightContext } from "@/components/gallery/streaming";
import * as DiscoveryMaps from "@/components/maps/discovery-map";
import { MdeRentalMapTool } from "@/lib/copilot/mde-rental-map-tool";

beforeAll(() => GlobalRegistrator.register());
afterEach(() => {
  cleanup();
  mock.restore();
});
afterAll(() => GlobalRegistrator.unregister());

test("integration: native CopilotKit renders grounded rental results and truthful tool outcomes", async () => {
  const realMap = DiscoveryMaps.DiscoveryMap;
  const map = spyOn(DiscoveryMaps, "DiscoveryMap").mockImplementation(realMap);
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
  function Draw({
    content = answer,
    pending = false,
  }: {
    content?: string;
    pending?: boolean;
  }) {
    const isDrawn = useDrawnTool();
    const renderTool = useRenderToolCall();
    return isDrawn("searchRentals")
      ? renderTool({
          toolCall: call,
          toolMessage: pending
            ? undefined
            : {
                id: "answer",
                role: "tool",
                toolCallId: call.id,
                content,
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
  expect(map.mock.lastCall?.[0].results[0]?.location?.value).toEqual({
    lat: 6.245,
    lng: -75.59,
    precision: "unknown",
  });
  const show = (content: string) =>
    tree.rerender(
      <QueryClientProvider client={client}>
        <CopilotKitProvider>
          <MdeRentalMapTool />
          <Draw content={content} />
        </CopilotKitProvider>
      </QueryClientProvider>,
    );
  const original = JSON.parse(answer);
  show(JSON.stringify({ ...original, truncated: true, mayHaveMore: true }));
  await waitFor(() =>
    expect(
      tree.getByText(
        "Some matching rentals may not be shown. Narrow your search for more complete results.",
      ),
    ).toBeTruthy(),
  );
  await waitFor(
    () => {
      expect(tree.getByText("Actual returned listing")).toBeTruthy();
    },
    { timeout: 2000 },
  );

  show(
    JSON.stringify({
      ...original,
      listings: [...original.listings, null],
      returned: 2,
    }),
  );
  await waitFor(() =>
    expect(
      tree.getByText(
        "Showing 1 of 2 returned listings. 1 omitted because their records could not be validated.",
      ),
    ).toBeTruthy(),
  );
  await waitFor(
    () => {
      expect(tree.getByText("Actual returned listing")).toBeTruthy();
    },
    { timeout: 2000 },
  );
  show(
    JSON.stringify({
      listings: [],
      returned: 0,
      truncated: false,
      mayHaveMore: false,
    }),
  );
  await waitFor(() =>
    expect(tree.getByText("No rentals matched this search.")).toBeTruthy(),
  );
  expect(tree.queryByLabelText("Rental search map")).toBeNull();
  for (const malformed of ["null", "42", "[]", "{}", "{"]) {
    show(malformed);
    await waitFor(() =>
      expect(
        tree.getByText("Map results unavailable for this search."),
      ).toBeTruthy(),
    );
    expect(tree.queryByLabelText("Rental search map")).toBeNull();
  }
  show("Malformed map payload");
  await waitFor(() =>
    expect(
      tree.getByText("Map results unavailable for this search."),
    ).toBeTruthy(),
  );
  expect(tree.getByText("Search MDE rentals")).toBeTruthy();
  expect(tree.queryByText(/didn.t work/)).toBeNull();
  show("The vendor reported an error: synthetic failure");
  await waitFor(() =>
    expect(tree.getByText(/Search MDE rentals, didn.t work/)).toBeTruthy(),
  );
  show("Refused. This search is not authorized for this account.");
  await waitFor(() =>
    expect(tree.getByText("Blocked: Search MDE rentals")).toBeTruthy(),
  );
  expect(
    tree.getByText("This search is not authorized for this account."),
  ).toBeTruthy();
  expect(
    tree.queryByText("Map results unavailable for this search."),
  ).toBeNull();
  expect(tree.queryByLabelText("Rental search map")).toBeNull();
  show(JSON.stringify("Refused. Encoded search refusal."));
  await waitFor(() => {
    expect(tree.getByText("Blocked: Search MDE rentals")).toBeTruthy();
    expect(tree.getByText("Encoded search refusal.")).toBeTruthy();
    expect(
      tree.queryByText("Map results unavailable for this search."),
    ).toBeNull();
  });
  show("Refused.");
  await waitFor(() => {
    expect(tree.getByText("Blocked: Search MDE rentals")).toBeTruthy();
    expect(tree.queryByText("Encoded search refusal.")).toBeNull();
    expect(
      tree.queryByText("This search is not authorized for this account."),
    ).toBeNull();
  });
  expect(
    tree.queryByText("Map results unavailable for this search."),
  ).toBeNull();
  const renderPending = (live: boolean) =>
    tree.rerender(
      <QueryClientProvider client={client}>
        <CopilotKitProvider>
          <MdeRentalMapTool />
          <TurnInFlightContext.Provider value={live}>
            <Draw pending />
          </TurnInFlightContext.Provider>
        </CopilotKitProvider>
      </QueryClientProvider>,
    );
  renderPending(true);
  await waitFor(() =>
    expect(tree.getByText("Search MDE rentals")).toBeTruthy(),
  );
  renderPending(false);
  await waitFor(() =>
    expect(tree.getByText("Search MDE rentals, interrupted")).toBeTruthy(),
  );
  tree.unmount();
  client.clear();
});
