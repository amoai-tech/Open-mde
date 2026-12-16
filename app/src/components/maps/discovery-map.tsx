import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  Map as GoogleMap,
  useApiLoadingStatus,
  useMap,
} from "@vis.gl/react-google-maps";
import {
  type Dispatch,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { DiscoveryResult, GeoPoint } from "@/lib/mde/discovery-contract";
import { formatSelected } from "@/lib/mde/discovery-domains";

export const MAP_LOAD_TIMEOUT_MS = 15_000;

type MapRecord = { result: DiscoveryResult; point: GeoPoint; key: string };
type Selection = { pageKey: string; key: string; request: number };
type CameraIntent = {
  pageKey: string;
  selection?: Selection;
  fitRequest: number;
};

/** Equivalent validated result pages keep their selection and camera. A changed
 * ordering, record version, visible listing data or coordinate resets it. */
function mapPageKey(results: readonly DiscoveryResult[]): string {
  return JSON.stringify(
    results.map(({ ref, title, location, price, facts }) => [
      formatSelected(ref),
      ref.recordVersion,
      title,
      location?.value?.lat,
      location?.value?.lng,
      location?.value?.precision,
      price?.value?.amount,
      price?.value?.currency,
      price?.value?.period,
      facts.neighborhood?.value,
      facts.city?.value,
    ]),
  );
}

/** Complement of the largest circular gap, including the wrap at 180 degrees. */
function longitudeBounds(pins: readonly MapRecord[]) {
  const [first, ...rest] = pins
    .map(({ point }) => point.lng)
    .sort((a, b) => a - b);
  const last = rest.at(-1) ?? first;
  let west = first;
  let east = last;
  let largestGap = first + 360 - last;
  let previous = first;
  for (const longitude of rest) {
    const gap = longitude - previous;
    if (gap > largestGap) {
      largestGap = gap;
      west = longitude;
      east = previous;
    }
    previous = longitude;
  }
  if (west === east) {
    // Keep a nonzero longitude span, including at the antimeridian.
    west = ((west - 0.0001 + 540) % 360) - 180;
    east = ((east + 0.0001 + 540) % 360) - 180;
  }
  return { west, east };
}

function mapRecords(results: readonly DiscoveryResult[]): MapRecord[] {
  return results.flatMap((result) =>
    result.location?.value && result.location.value.precision !== "neighborhood"
      ? [
          {
            result,
            point: result.location.value,
            key: formatSelected(result.ref),
          },
        ]
      : [],
  );
}

function fitPins(
  map: NonNullable<ReturnType<typeof useMap>>,
  pins: readonly MapRecord[],
) {
  if (pins.length === 0) return;
  if (
    pins.length === 1 ||
    pins.every(
      ({ point }) =>
        point.lat === pins[0].point.lat && point.lng === pins[0].point.lng,
    )
  ) {
    map.setCenter({ lat: pins[0].point.lat, lng: pins[0].point.lng });
    map.setZoom(15);
    return;
  }
  const latitudes = pins.map(({ point }) => point.lat);
  map.fitBounds(
    {
      north: Math.max(...latitudes),
      south: Math.min(...latitudes),
      ...longitudeBounds(pins),
    },
    40,
  );
}

function Camera({
  pins,
  intent,
}: {
  pins: readonly MapRecord[];
  intent: CameraIntent;
}) {
  const map = useMap();
  const applied = useRef<
    { map: NonNullable<typeof map>; intent: CameraIntent } | undefined
  >(undefined);
  useEffect(() => {
    const last = applied.current;
    if (
      !map ||
      (last &&
        last.map === map &&
        last.intent.pageKey === intent.pageKey &&
        last.intent.fitRequest === intent.fitRequest &&
        last.intent.selection?.key === intent.selection?.key &&
        last.intent.selection?.request === intent.selection?.request)
    )
      return;
    applied.current = { map, intent };
    const pin = pins.find((item) => item.key === intent.selection?.key);
    if (pin) map.panTo({ lat: pin.point.lat, lng: pin.point.lng });
    else fitPins(map, pins);
  }, [map, pins, intent]);
  return null;
}

function useTileStatus() {
  const [tilesLoaded, setTilesLoaded] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    if (tilesLoaded) return;
    const timer = window.setTimeout(() => {
      setTimedOut(true);
    }, MAP_LOAD_TIMEOUT_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [tilesLoaded]);
  let message = "Loading Google Maps…";
  if (tilesLoaded) message = "Google Maps";
  else if (timedOut)
    message = "Map unavailable for now. Use the location list below.";
  const tilesReady = useCallback(() => {
    setTilesLoaded(true);
    setTimedOut(false);
  }, []);
  return { message, tilesReady };
}

function MapCanvas({
  pins,
  mapId,
  pageKey,
  selection,
  onSelect,
  onFailure,
}: {
  pins: readonly MapRecord[];
  mapId: string;
  pageKey: string;
  selection?: Selection;
  onSelect: Dispatch<string | undefined>;
  onFailure: () => void;
}) {
  const status = useApiLoadingStatus();
  const failed =
    status === APILoadingStatus.AUTH_FAILURE ||
    status === APILoadingStatus.FAILED;
  useEffect(() => {
    if (failed) onFailure();
  }, [failed, onFailure]);
  const { message, tilesReady } = useTileStatus();
  const [fitRequest, setFitRequest] = useState(0);
  const selected = selection?.key;
  const intent = useMemo(
    () => ({ pageKey, selection, fitRequest }),
    [pageKey, selection, fitRequest],
  );
  const first = pins[0]?.point;
  if (failed || !first) return null;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span role="status" className="text-xs text-muted-foreground">
          {message}
        </span>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            onSelect(undefined);
            setFitRequest((value) => value + 1);
          }}
        >
          Fit all pins
        </Button>
      </div>
      <section
        className="h-80 w-full overflow-hidden rounded-md border"
        aria-label="Interactive Google map"
      >
        <GoogleMap
          mapId={mapId}
          defaultCenter={{ lat: first.lat, lng: first.lng }}
          defaultZoom={14}
          gestureHandling="cooperative"
          onTilesLoaded={tilesReady}
          className="h-full w-full"
        >
          <Camera pins={pins} intent={intent} />
          {pins.map(({ result, point, key }) => (
            <AdvancedMarker
              key={key}
              position={{ lat: point.lat, lng: point.lng }}
              title={result.title}
              onClick={() => {
                onSelect(key);
              }}
              zIndex={key === selected ? 2 : 1}
            />
          ))}
        </GoogleMap>
      </section>
    </div>
  );
}

function LocationList({
  results,
  selected,
  onSelect,
}: {
  results: readonly DiscoveryResult[];
  selected?: string;
  onSelect: Dispatch<string>;
}) {
  return (
    <ul
      className="max-h-48 space-y-1 overflow-y-auto"
      aria-label="Listing locations"
    >
      {results.map((result) => {
        const key = formatSelected(result.ref);
        const point = result.location?.value;
        const price = result.price?.value;
        const area = [
          result.facts.neighborhood?.value,
          result.facts.city?.value,
        ]
          .filter(
            (value): value is string =>
              typeof value === "string" && Boolean(value.trim()),
          )
          .join(", ");
        return (
          <li key={key}>
            <button
              type="button"
              disabled={!point || point.precision === "neighborhood"}
              aria-pressed={selected === key}
              className="w-full rounded-md border px-3 py-2 text-left text-sm aria-pressed:border-ring disabled:cursor-default"
              onClick={() => {
                onSelect(key);
              }}
            >
              <span className="block font-medium">{result.title}</span>
              {selected === key ? (
                <span className="block text-xs font-medium">Selected</span>
              ) : null}
              {area ? (
                <span className="block text-xs text-muted-foreground">
                  {area}
                </span>
              ) : null}
              <span className="block text-xs text-muted-foreground">
                {price
                  ? `${price.currency} ${price.amount.toLocaleString("en")} / ${price.period} · `
                  : ""}
                {point
                  ? `Location precision: ${point.precision}`
                  : "Coordinates unavailable"}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

type MapConfig = { apiKey?: string; mapId?: string };
type MapViewState = {
  expanded: boolean;
  loadFailed: boolean;
  toggle: () => void;
  fail: () => void;
};
function useMapView(): MapViewState {
  const [expanded, setExpanded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const fail = useCallback(() => {
    setLoadFailed(true);
  }, []);
  const toggle = () => {
    setExpanded(!expanded);
  };
  return { expanded, loadFailed, toggle, fail };
}

function MapHeading({
  pins,
  total,
  coordinateCount,
  available,
  view,
}: {
  pins: number;
  total: number;
  coordinateCount: number;
  available: boolean;
  view: MapViewState;
}) {
  const mapAction = view.expanded ? "Hide map" : "Show map";
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <p className="text-sm font-medium">Rental locations</p>
        <p className="text-xs text-muted-foreground">
          {coordinateCount} of {total} listings have coordinates.
        </p>
      </div>
      {available && pins > 0 && !view.loadFailed ? (
        <Button
          size="sm"
          variant="outline"
          aria-expanded={view.expanded}
          onClick={view.toggle}
        >
          {mapAction}
        </Button>
      ) : null}
    </div>
  );
}

/** The SDK can retain a terminal failure for the lifetime of the app. Let the person restart it explicitly, as in the native route recovery screen. */
function MapUnavailable({ loadFailed }: { loadFailed: boolean }) {
  return (
    <div className="space-y-2 text-sm text-muted-foreground">
      <p role="status">Map unavailable. Use the location list below.</p>
      {loadFailed && (
        <div className="space-y-1">
          <p>Save any unsent work before trying again.</p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              window.location.reload();
            }}
          >
            Reload to retry maps
          </Button>
        </div>
      )}
    </div>
  );
}

function useMapSelection(results: readonly DiscoveryResult[]) {
  const pageKey = mapPageKey(results);
  const [selection, setSelection] = useState<Selection>();
  // React permits guarded adjustment of this component’s own state during render.
  // Reset once when a page changes, including A -> B -> A. Equivalent arrays
  // are not a new page; every actual click still creates a fresh camera intent.
  if (selection && selection.pageKey !== pageKey) setSelection(undefined);
  const activeSelection =
    selection?.pageKey === pageKey ? selection : undefined;
  const setSelected = (key: string | undefined) => {
    setSelection((previous) =>
      key === undefined
        ? undefined
        : { pageKey, key, request: (previous?.request ?? 0) + 1 },
    );
  };
  return { pageKey, activeSelection, setSelected };
}

/** Map only records returned by the caller's validated, accepted search. No fetch or geocoding. */
export function DiscoveryMap({
  results,
  // Native Bun browser harness has no Vite env object; retain an explicit optional boundary.
  apiKey = (import.meta.env as ImportMetaEnv | undefined)
    ?.VITE_GOOGLE_MAPS_API_KEY ?? "",
  mapId = (import.meta.env as ImportMetaEnv | undefined)
    ?.VITE_GOOGLE_MAPS_MAP_ID ?? "",
}: MapConfig & { results: readonly DiscoveryResult[] }) {
  const pins = useMemo(() => mapRecords(results), [results]);
  const { pageKey, activeSelection, setSelected } = useMapSelection(results);
  const view = useMapView();
  const available = Boolean(apiKey.trim() && mapId.trim());
  const hasPins = pins.length > 0;
  const coordinateCount = results.filter(
    (result) => result.location?.value,
  ).length;
  const unavailable = !available || view.loadFailed;
  return (
    <Card
      role="region"
      className="space-y-3 p-3"
      aria-label="Rental search map"
    >
      <MapHeading
        pins={pins.length}
        total={results.length}
        coordinateCount={coordinateCount}
        available={available}
        view={view}
      />
      {!hasPins && (
        <p role="status" className="text-sm text-muted-foreground">
          {coordinateCount > 0
            ? "Only neighborhood locations are available; see the list below."
            : "No listings have usable coordinates."}
        </p>
      )}
      {hasPins && unavailable && (
        <MapUnavailable loadFailed={view.loadFailed} />
      )}
      {hasPins && !unavailable && view.expanded && apiKey && mapId && (
        <APIProvider apiKey={apiKey} onError={view.fail}>
          <MapCanvas
            pins={pins}
            mapId={mapId}
            pageKey={pageKey}
            selection={activeSelection}
            onFailure={view.fail}
            onSelect={setSelected}
          />
        </APIProvider>
      )}
      {pins.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          Reported locations may be approximate; accuracy is not verified.
        </p>
      ) : null}
      <LocationList
        results={results}
        selected={activeSelection?.key}
        onSelect={setSelected}
      />
    </Card>
  );
}
