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
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react";
import * as Maps from "@vis.gl/react-google-maps";
import { createContext, useContext, useEffect } from "react";
import { useDrawnTool } from "@/components/channels/tool-activity";
import { TurnInFlightContext } from "@/components/gallery/streaming";
import { DiscoveryMap } from "@/components/maps/discovery-map";
import { MdeRentalMapTool } from "@/lib/copilot/mde-rental-map-tool";
import type { DiscoveryResult } from "@/lib/mde/discovery-contract";

beforeAll(() => GlobalRegistrator.register());
afterEach(() => {
  cleanup();
  mock.restore();
});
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

// Restore namespace spies after each test; never leak a module mock into other tests.
function mapsFixture() {
  const provider = mock(() => {});
  const fitBounds = mock(() => {});
  const panTo = mock(() => {});
  const map = {
    fitBounds,
    panTo,
    setCenter: mock(() => {}),
    setZoom: mock(() => {}),
  };
  let tiles: (() => void) | undefined;
  let failure: (() => void) | undefined;
  const markers = new Map<string, unknown>();
  const MapContext = createContext(false);
  spyOn(Maps, "APIProvider").mockImplementation(({ children, onError }) => {
    useEffect(() => {
      provider();
      failure = () => onError?.(new Error("blocked script"));
    }, [onError]);
    return <>{children}</>;
  });
  spyOn(Maps, "useApiLoadingStatus").mockReturnValue(
    Maps.APILoadingStatus.LOADED,
  );
  // Simulate a map whose provider default registry is not available to the parent.
  spyOn(Maps, "useMap").mockImplementation(() =>
    useContext(MapContext)
      ? (map as unknown as ReturnType<typeof Maps.useMap>)
      : null,
  );
  spyOn(Maps, "Map").mockImplementation(({ children, onTilesLoaded }) => {
    tiles = () =>
      onTilesLoaded?.({} as Parameters<NonNullable<typeof onTilesLoaded>>[0]);
    return <MapContext.Provider value={true}>{children}</MapContext.Provider>;
  });
  spyOn(Maps, "AdvancedMarker").mockImplementation((({
    title,
    position,
    onClick,
  }: React.ComponentProps<typeof Maps.AdvancedMarker>) => {
    if (title) markers.set(title, position);
    return (
      <button
        type="button"
        onClick={() =>
          onClick?.({} as Parameters<NonNullable<typeof onClick>>[0])
        }
      >
        Pin {title}
      </button>
    );
  }) as typeof Maps.AdvancedMarker);
  return {
    provider,
    fitBounds,
    panTo,
    markers,
    tiles: () => tiles?.(),
    fail: () => failure?.(),
  };
}

test("missing map configuration leaves the grounded list usable without any provider request", () => {
  const fixture = mapsFixture();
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
  expect(getByText("Selected")).toBeTruthy();
  expect(fixture.provider).not.toHaveBeenCalled();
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
  const fixture = mapsFixture();
  const { getByRole, queryByLabelText, getByLabelText } = render(
    <DiscoveryMap
      results={[record("A", 6.2), record("B")]}
      apiKey="synthetic"
      mapId="synthetic"
    />,
  );
  expect(queryByLabelText("Interactive Google map")).toBeNull();
  expect(getByRole("button", { name: /Apartment A Location/ })).toBeTruthy();
  expect(fixture.provider).not.toHaveBeenCalled();
  fireEvent.click(getByRole("button", { name: "Show map" }));
  expect(getByLabelText("Interactive Google map")).toBeTruthy();
  expect(fixture.provider).toHaveBeenCalled();
  expect(fixture.markers.get("Apartment A")).toEqual({ lat: 6.2, lng: -75.59 });
  expect(fixture.markers.has("Apartment B")).toBe(false);
  fireEvent.click(getByRole("button", { name: "Pin Apartment A" }));
  expect(
    getByRole("button", { name: /Apartment A Selected/ }).getAttribute(
      "aria-pressed",
    ),
  ).toBe("true");
});

test("Fit all pins explicitly refits after panning even with no selected pin", () => {
  const fixture = mapsFixture();
  const tree = render(
    <DiscoveryMap
      results={[record("A", 6.2), record("B", 6.3)]}
      apiKey="synthetic"
      mapId="synthetic"
    />,
  );
  fireEvent.click(tree.getByRole("button", { name: "Show map" }));
  fixture.fitBounds.mockClear();
  fireEvent.click(tree.getByRole("button", { name: "Fit all pins" }));
  expect(fixture.fitBounds).toHaveBeenCalledTimes(1);
  expect(fixture.fitBounds).toHaveBeenCalledWith(
    { north: 6.3, south: 6.2, east: -75.59, west: -75.59 },
    40,
  );
});

test("reselecting a pin or list row recenters even after selection is unchanged", () => {
  const fixture = mapsFixture();
  const tree = render(
    <DiscoveryMap
      results={[record("A", 6.2), record("B", 6.3)]}
      apiKey="synthetic"
      mapId="synthetic"
    />,
  );
  fireEvent.click(tree.getByRole("button", { name: "Show map" }));
  fireEvent.click(tree.getByRole("button", { name: "Pin Apartment A" }));
  fixture.panTo.mockClear();
  fireEvent.click(tree.getByRole("button", { name: /Apartment A Selected/ }));
  expect(fixture.panTo).toHaveBeenCalledWith({ lat: 6.2, lng: -75.59 });
  fixture.panTo.mockClear();
  fireEvent.click(tree.getByRole("button", { name: "Pin Apartment A" }));
  expect(fixture.panTo).toHaveBeenCalledWith({ lat: 6.2, lng: -75.59 });
});

test("Fit all pins uses the short longitude interval across the date line", () => {
  const fixture = mapsFixture();
  const a = {
    ...record("A"),
    location: {
      value: { lat: 6.2, lng: 179.9, precision: "unknown" as const },
    },
  };
  const b = {
    ...record("B"),
    location: {
      value: { lat: 6.3, lng: -179.9, precision: "unknown" as const },
    },
  };
  const tree = render(
    <DiscoveryMap results={[a, b]} apiKey="synthetic" mapId="synthetic" />,
  );
  fireEvent.click(tree.getByRole("button", { name: "Show map" }));
  expect(fixture.fitBounds).toHaveBeenCalledWith(
    { north: 6.3, south: 6.2, west: 179.9, east: -179.9 },
    40,
  );
});

test("a slow map keeps the list available and recovers when tiles finally load", () => {
  const fixture = mapsFixture();
  let timeout: (() => void) | undefined;
  const realTimeout = window.setTimeout.bind(window);
  spyOn(window, "setTimeout").mockImplementation(((
    handler: TimerHandler,
    delay?: number,
    ...args: unknown[]
  ) => {
    if (delay === 15_000 && typeof handler === "function") {
      timeout = () => handler(...args);
      return 0;
    }
    return realTimeout(handler, delay, ...args);
  }) as typeof window.setTimeout);
  const tree = render(
    <DiscoveryMap
      results={[record("A", 6.2)]}
      apiKey="synthetic"
      mapId="synthetic"
    />,
  );
  fireEvent.click(tree.getByRole("button", { name: "Show map" }));
  expect(timeout).toBeDefined();
  act(() => timeout?.());
  expect(tree.getByText(/Map unavailable for now/)).toBeTruthy();
  fireEvent.click(tree.getByRole("button", { name: /Apartment A Location/ }));
  expect(tree.getByText("Selected")).toBeTruthy();
  act(() => fixture.tiles());
  expect(tree.queryByText(/Map unavailable for now/)).toBeNull();
  expect(tree.getByText("Google Maps")).toBeTruthy();
});

test("provider failure leaves the grounded location list usable", () => {
  const fixture = mapsFixture();
  const tree = render(
    <DiscoveryMap
      results={[record("A", 6.2)]}
      apiKey="synthetic"
      mapId="synthetic"
    />,
  );
  fireEvent.click(tree.getByRole("button", { name: "Show map" }));
  act(() => fixture.fail());
  expect(
    tree.getByText("Map unavailable. Use the location list below."),
  ).toBeTruthy();
  expect(tree.queryByLabelText("Interactive Google map")).toBeNull();
  expect(tree.getByText("Reload the page to retry Google Maps.")).toBeTruthy();
  expect(tree.queryByRole("button", { name: "Retry map" })).toBeNull();
  expect(tree.queryByRole("button", { name: "Show map" })).toBeNull();
  expect(fixture.provider).toHaveBeenCalledTimes(1);
  fireEvent.click(tree.getByRole("button", { name: /Apartment A Location/ }));
  expect(tree.getByText("Selected")).toBeTruthy();
});

test("provider auth failure requires reload and keeps the location list", () => {
  const fixture = mapsFixture();
  spyOn(Maps, "useApiLoadingStatus").mockReturnValue(
    Maps.APILoadingStatus.AUTH_FAILURE,
  );
  const tree = render(
    <DiscoveryMap
      results={[record("A", 6.2)]}
      apiKey="synthetic"
      mapId="synthetic"
    />,
  );
  fireEvent.click(tree.getByRole("button", { name: "Show map" }));
  expect(
    tree.getByText("Map unavailable. Use the location list below."),
  ).toBeTruthy();
  expect(tree.queryByLabelText("Interactive Google map")).toBeNull();
  fireEvent.click(tree.getByRole("button", { name: /Apartment A Location/ }));
  expect(tree.getByText("Selected")).toBeTruthy();
  expect(tree.getByText("Reload the page to retry Google Maps.")).toBeTruthy();
  expect(tree.queryByRole("button", { name: "Retry map" })).toBeNull();
  expect(fixture.provider).toHaveBeenCalledTimes(1);
});

test("equivalent result arrays keep selection without unsolicited camera movement", () => {
  const fixture = mapsFixture();
  const results = [record("A", 6.2), record("B", 6.3)];
  const tree = render(
    <DiscoveryMap results={results} apiKey="synthetic" mapId="synthetic" />,
  );
  fireEvent.click(tree.getByRole("button", { name: "Show map" }));
  fireEvent.click(tree.getByRole("button", { name: "Pin Apartment A" }));
  fixture.panTo.mockClear();
  fixture.fitBounds.mockClear();
  tree.rerender(
    <DiscoveryMap
      results={structuredClone(results)}
      apiKey="synthetic"
      mapId="synthetic"
    />,
  );
  expect(
    tree
      .getByRole("button", { name: /Apartment A Selected/ })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  expect(fixture.panTo).not.toHaveBeenCalled();
  expect(fixture.fitBounds).not.toHaveBeenCalled();
  fireEvent.click(tree.getByRole("button", { name: /Apartment A Selected/ }));
  expect(fixture.panTo).toHaveBeenCalledWith({ lat: 6.2, lng: -75.59 });
  tree.rerender(
    <DiscoveryMap
      results={[record("A", 6.4), record("B", 6.3)]}
      apiKey="synthetic"
      mapId="synthetic"
    />,
  );
  expect(tree.queryByText("Selected")).toBeNull();
  tree.rerender(
    <DiscoveryMap
      results={structuredClone(results)}
      apiKey="synthetic"
      mapId="synthetic"
    />,
  );
  expect(tree.queryByText("Selected")).toBeNull();
});

test("a new result page clears old selection and fits all new pins", () => {
  const fixture = mapsFixture();
  const tree = render(
    <DiscoveryMap
      results={[record("A", 6.2), record("B", 6.3)]}
      apiKey="synthetic"
      mapId="synthetic"
    />,
  );
  fireEvent.click(tree.getByRole("button", { name: "Show map" }));
  fireEvent.click(tree.getByRole("button", { name: "Pin Apartment A" }));
  expect(fixture.panTo).toHaveBeenCalled();
  fixture.panTo.mockClear();
  fixture.fitBounds.mockClear();
  tree.rerender(
    <DiscoveryMap
      results={[record("A", 6.2), record("C", 6.4)]}
      apiKey="synthetic"
      mapId="synthetic"
    />,
  );
  expect(tree.queryByText("Selected")).toBeNull();
  expect(fixture.panTo).not.toHaveBeenCalled();
  expect(fixture.fitBounds).toHaveBeenCalledWith(
    { north: 6.4, south: 6.2, east: -75.59, west: -75.59 },
    40,
  );
});

test("integration: native CopilotKit renders grounded rental results and truthful tool outcomes", async () => {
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
  expect(tree.queryByText("Do not use model coordinates")).toBeNull();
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
  expect(tree.getByText("Actual returned listing")).toBeTruthy();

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
  expect(tree.getByText("Actual returned listing")).toBeTruthy();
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
