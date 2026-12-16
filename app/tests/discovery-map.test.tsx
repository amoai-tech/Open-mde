import {
  afterAll,
  afterEach,
  beforeAll,
  expect,
  mock,
  spyOn,
  test,
} from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import * as Maps from "@vis.gl/react-google-maps";
import { createContext, useContext, useEffect } from "react";
import {
  DiscoveryMap,
  MAP_LOAD_TIMEOUT_MS,
} from "@/components/maps/discovery-map";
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
  function useFixtureMap() {
    return useContext(MapContext)
      ? (map as unknown as ReturnType<typeof Maps.useMap>)
      : null;
  }
  spyOn(Maps, "useMap").mockImplementation(useFixtureMap);
  spyOn(Maps, "Map").mockImplementation(({ children, onTilesLoaded }) => {
    useEffect(() => {
      tiles = () =>
        onTilesLoaded?.({} as Parameters<NonNullable<typeof onTilesLoaded>>[0]);
      return () => {
        tiles = undefined;
      };
    }, [onTilesLoaded]);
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
    setCenter: map.setCenter,
    setZoom: map.setZoom,
    markers,
    tiles: () => {
      if (!tiles) throw new Error("Map not mounted");
      tiles();
    },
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
  expect(fixture.setCenter).toHaveBeenCalledWith({ lat: 6.2, lng: -75.59 });
  expect(fixture.setZoom).toHaveBeenCalledWith(15);
  expect(fixture.fitBounds).not.toHaveBeenCalled();
  fireEvent.click(getByRole("button", { name: "Pin Apartment A" }));
  expect(
    getByRole("button", { name: /Apartment A Selected/ }).getAttribute(
      "aria-pressed",
    ),
  ).toBe("true");
});

test("co-located pins use a bounded camera zoom instead of fitting zero-area bounds", () => {
  const fixture = mapsFixture();
  const tree = render(
    <DiscoveryMap
      results={[record("A", 6.2), record("B", 6.2)]}
      apiKey="synthetic"
      mapId="synthetic"
    />,
  );
  fireEvent.click(tree.getByRole("button", { name: "Show map" }));
  expect(fixture.setCenter).toHaveBeenCalledWith({ lat: 6.2, lng: -75.59 });
  expect(fixture.setZoom).toHaveBeenCalledWith(15);
  expect(fixture.fitBounds).not.toHaveBeenCalled();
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
    {
      north: 6.3,
      south: 6.2,
      east: expect.closeTo(-75.5899, 6),
      west: expect.closeTo(-75.5901, 6),
    },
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
    if (delay === MAP_LOAD_TIMEOUT_MS && typeof handler === "function") {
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
  const reload = spyOn(window.location, "reload").mockImplementation(() => {});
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
  expect(
    tree.getByRole("button", { name: "Reload to retry maps" }),
  ).toBeTruthy();
  expect(tree.queryByRole("button", { name: "Retry map" })).toBeNull();
  expect(tree.queryByRole("button", { name: "Show map" })).toBeNull();
  expect(fixture.provider).toHaveBeenCalledTimes(1);
  fireEvent.click(tree.getByRole("button", { name: /Apartment A Location/ }));
  expect(tree.getByText("Selected")).toBeTruthy();
  expect(reload).not.toHaveBeenCalled();
  fireEvent.click(tree.getByRole("button", { name: "Reload to retry maps" }));
  expect(reload).toHaveBeenCalledTimes(1);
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
  expect(
    tree.getByRole("button", { name: "Reload to retry maps" }),
  ).toBeTruthy();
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
    {
      north: 6.4,
      south: 6.2,
      east: expect.closeTo(-75.5899, 6),
      west: expect.closeTo(-75.5901, 6),
    },
    40,
  );
});

test("location list displays the actual price period", () => {
  const tree = render(
    <DiscoveryMap
      results={[
        {
          ...record("A", 6.2),
          price: { value: { amount: 150, currency: "USD", period: "night" } },
        },
      ]}
      apiKey=""
      mapId=""
    />,
  );
  expect(tree.getByText(/USD 150 \/ night/)).toBeTruthy();
});

test("neighborhood coordinates stay in the list without property pins", () => {
  const fixture = mapsFixture();
  const area = record("Area", 6.2);
  if (!area.location?.value) throw new Error("Missing fixture coordinates");
  area.location.value.precision = "neighborhood";
  const tree = render(
    <DiscoveryMap
      results={[area, record("A", 6.3)]}
      apiKey="synthetic"
      mapId="synthetic"
    />,
  );
  fireEvent.click(tree.getByRole("button", { name: "Show map" }));
  expect(fixture.markers.has("Apartment Area")).toBe(false);
  expect(
    tree
      .getByRole("button", { name: /Apartment Area Location/ })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(fixture.markers.has("Apartment A")).toBe(true);
});

test("changed price period resets selection", () => {
  const fixture = mapsFixture();
  const listing: DiscoveryResult = {
    ...record("A", 6.2),
    price: { value: { amount: 150, currency: "USD", period: "night" } },
  };
  const tree = render(
    <DiscoveryMap results={[listing]} apiKey="synthetic" mapId="synthetic" />,
  );
  fireEvent.click(tree.getByRole("button", { name: "Show map" }));
  fireEvent.click(tree.getByRole("button", { name: "Pin Apartment A" }));
  fixture.setCenter.mockClear();
  tree.rerender(
    <DiscoveryMap
      results={[
        {
          ...listing,
          price: { value: { amount: 150, currency: "USD", period: "month" } },
        },
      ]}
      apiKey="synthetic"
      mapId="synthetic"
    />,
  );
  expect(tree.queryByText("Selected")).toBeNull();
  expect(fixture.setCenter).toHaveBeenCalled();
});
