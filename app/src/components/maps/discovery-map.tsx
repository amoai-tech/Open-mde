import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  Map as GoogleMap,
  useApiLoadingStatus,
  useMap,
} from "@vis.gl/react-google-maps";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import type { DiscoveryResult, GeoPoint } from "@/lib/mde/discovery-contract";
import { formatSelected } from "@/lib/mde/discovery-domains";

type MapRecord = { result: DiscoveryResult; point: GeoPoint; key: string };

function mapRecords(results: readonly DiscoveryResult[]): MapRecord[] {
  return results.flatMap((result) =>
    result.location?.value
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
  const longitudes = pins.map(({ point }) => point.lng);
  map.fitBounds(
    {
      north: Math.max(...latitudes),
      south: Math.min(...latitudes),
      east: Math.max(...longitudes),
      west: Math.min(...longitudes),
    },
    40,
  );
}

function Camera({
  pins,
  selected,
}: {
  pins: readonly MapRecord[];
  selected?: string;
}) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    const pin = pins.find((item) => item.key === selected);
    if (pin) map.panTo({ lat: pin.point.lat, lng: pin.point.lng });
    else fitPins(map, pins);
  }, [map, pins, selected]);
  return null;
}

function MapCanvas({
  pins,
  mapId,
  selected,
  onSelect,
}: {
  pins: readonly MapRecord[];
  mapId: string;
  selected?: string;
  onSelect: (key: string | undefined) => void;
}) {
  const status = useApiLoadingStatus();
  const [tilesLoaded, setTilesLoaded] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const map = useMap();
  useEffect(() => {
    if (tilesLoaded) return;
    const timer = window.setTimeout(() => setTimedOut(true), 15_000);
    return () => window.clearTimeout(timer);
  }, [tilesLoaded]);
  if (
    timedOut ||
    status === APILoadingStatus.AUTH_FAILURE ||
    status === APILoadingStatus.FAILED
  )
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Map unavailable. Use the location list below.
      </p>
    );
  const first = pins[0].point;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span role="status" className="text-xs text-muted-foreground">
          {tilesLoaded ? "Google Maps" : "Loading Google Maps…"}
        </span>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            onSelect(undefined);
            if (map) fitPins(map, pins);
          }}
        >
          Fit all pins
        </Button>
      </div>
      <section
        className="h-[320px] w-full overflow-hidden rounded-md border"
        aria-label="Interactive Google map"
      >
        <GoogleMap
          mapId={mapId}
          defaultCenter={{ lat: first.lat, lng: first.lng }}
          defaultZoom={14}
          gestureHandling="cooperative"
          onTilesLoaded={() => setTilesLoaded(true)}
          className="h-full w-full"
        >
          <Camera pins={pins} selected={selected} />
          {pins.map(({ result, point, key }) => (
            <AdvancedMarker
              key={key}
              position={{ lat: point.lat, lng: point.lng }}
              title={result.title}
              onClick={() => onSelect(key)}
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
  onSelect: (key: string) => void;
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
              disabled={!point}
              aria-pressed={selected === key}
              className="w-full rounded-md border px-3 py-2 text-left text-sm aria-pressed:border-ring disabled:cursor-default"
              onClick={() => onSelect(key)}
            >
              <span className="block font-medium">{result.title}</span>
              {area ? (
                <span className="block text-xs text-muted-foreground">
                  {area}
                </span>
              ) : null}
              <span className="block text-xs text-muted-foreground">
                {price
                  ? `${price.currency} ${price.amount.toLocaleString("en")} / month · `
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

/** Map only records returned by the caller's validated, accepted search. No fetch or geocoding. */
export function DiscoveryMap({
  results,
  apiKey = import.meta.env?.VITE_GOOGLE_MAPS_API_KEY,
  mapId = import.meta.env?.VITE_GOOGLE_MAPS_MAP_ID,
}: {
  results: readonly DiscoveryResult[];
  apiKey?: string;
  mapId?: string;
}) {
  const pins = useMemo(() => mapRecords(results), [results]);
  const [selected, setSelected] = useState<string>();
  const [expanded, setExpanded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const available = Boolean(apiKey?.trim() && mapId?.trim());
  return (
    <section
      className="space-y-3 rounded-lg border bg-card p-3"
      aria-label="Rental search map"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">Rental locations</p>
          <p className="text-xs text-muted-foreground">
            {pins.length} of {results.length} listings have coordinates.
          </p>
        </div>
        {available && pins.length > 0 ? (
          <Button
            size="sm"
            variant="outline"
            aria-expanded={expanded}
            onClick={() => {
              if (!expanded) setLoadFailed(false);
              setExpanded(!expanded);
            }}
          >
            {expanded ? "Hide map" : "Show map"}
          </Button>
        ) : null}
      </div>
      {pins.length === 0 ? (
        <p role="status" className="text-sm text-muted-foreground">
          No listings have usable coordinates.
        </p>
      ) : !available || loadFailed ? (
        <p role="status" className="text-sm text-muted-foreground">
          Map unavailable. Use the location list below.
        </p>
      ) : expanded && apiKey && mapId ? (
        <APIProvider apiKey={apiKey} onError={() => setLoadFailed(true)}>
          <MapCanvas
            pins={pins}
            mapId={mapId}
            selected={selected}
            onSelect={setSelected}
          />
        </APIProvider>
      ) : null}
      {pins.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          Reported locations may be approximate; accuracy is not verified.
        </p>
      ) : null}
      {expanded || !available || loadFailed || pins.length === 0 ? (
        <LocationList
          results={results}
          selected={selected}
          onSelect={setSelected}
        />
      ) : null}
    </section>
  );
}
