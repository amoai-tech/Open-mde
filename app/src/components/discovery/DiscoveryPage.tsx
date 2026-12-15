import { useAgentContext } from "@copilotkit/react-core/v2";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Fragment, useCallback, useEffect } from "react";
import { IconSearch } from "@/components/icons";
import { DetailPanel } from "@/components/layout/detail-panel";
import { PageEmpty, PageRows, PageShell } from "@/components/layout/page-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { SearchInput } from "@/components/ui/search-input";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import type { DiscoveryResult, Price } from "@/lib/mde/discovery-contract";
import {
  type DiscoveryDomain,
  type DiscoverySearch,
  type DiscoverySort,
  formatSelected,
  parseSelected,
  sameRecord,
} from "@/lib/mde/discovery-domains";
import { useDiscoveryResults } from "./use-discovery-results";

const SORT_LABELS: Record<DiscoverySort, string> = {
  relevance: "Best match",
  "price-asc": "Price, low to high",
  "price-desc": "Price, high to low",
};

const PERIOD_WORDS: Record<Price["period"], string> = {
  month: "/month",
  night: "/night",
  ticket: " per ticket",
  event: " per event",
};

function priceText(result: DiscoveryResult): string {
  const price = result.price?.value;
  if (!price) return "Price unknown";
  try {
    const amount = new Intl.NumberFormat("en", {
      style: "currency",
      currency: price.currency,
      maximumFractionDigits: 0,
    }).format(price.amount);
    return `${amount}${PERIOD_WORDS[price.period]}`;
  } catch {
    // Formatting can fail even when the price passed schema validation.
    return "Price unknown";
  }
}

/** The record's known facts, in the order the source gave them; unknown ones are left out. */
function factRows(result: DiscoveryResult) {
  return Object.entries(result.facts).filter(([, fact]) => fact.value !== null);
}

/**
 * The one Records page every discovery domain uses: filters and results, with the chosen record's
 * details beside them (or in a sheet on a narrow window).
 *
 * Filters, sort and the chosen record live in the address, so a reload or a shared link opens the
 * same view and Back undoes a selection, without asking Ask MDE anything. The page tells Ask MDE
 * only what is on screen: the domain, the filters and the chosen record's identity.
 */
export function DiscoveryPage({ domain }: { domain: DiscoveryDomain }) {
  const state = useDiscoveryState(domain);
  return <DiscoveryView domain={domain} state={state} />;
}

type DiscoveryState = ReturnType<typeof useDiscoveryState>;

/** The page's state: URL-backed filters and selection, the query, and the two effects they need. */
function useDiscoveryState(domain: DiscoveryDomain) {
  const search: DiscoverySearch = useSearch({ strict: false });
  const navigate = useNavigate();
  const filters = { max: search.max, sort: search.sort };
  const selectedRef = parseSelected(search.selected);
  const query = useDiscoveryResults(domain, filters);
  const results = query.data?.results ?? [];
  const selected = selectedRef
    ? results.find((result) => sameRecord(result.ref, selectedRef))
    : undefined;

  const change = useCallback(
    (next: Partial<DiscoverySearch>, replace = true) => {
      void navigate({
        to: ".",
        replace,
        search: (previous: DiscoverySearch) => ({ ...previous, ...next }),
      });
    },
    [navigate],
  );
  const close = useCallback(() => {
    change({ selected: undefined });
  }, [change]);
  const open = useSelectionEffects(search, query, close, selected);
  useDiscoveryAgentContext(domain, filters, selected);

  return {
    change,
    close,
    filters,
    open,
    query,
    results,
    search,
    selected,
    selectedRef,
  };
}

/**
 * Drop a selected record the results do not hold, and let Escape close the pane.
 *
 * The address is the source of selection, so a record filtered out of the current
 * results is removed from it once results are in. Never while loading.
 */
function useSelectionEffects(
  search: DiscoverySearch,
  query: { isPlaceholderData: boolean; isSuccess: boolean },
  close: () => void,
  selected?: DiscoveryResult,
) {
  const stale =
    query.isSuccess &&
    !query.isPlaceholderData &&
    search.selected !== undefined &&
    selected === undefined;
  useEffect(() => {
    if (stale) close();
  }, [stale, close]);

  // The sheet closes itself on Escape; the pane beside the results does not, so this does.
  const open = selected !== undefined;
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) close();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return open;
}

/** What Ask MDE is told about this page. Only what is on screen, never the address's claim. */
function useDiscoveryAgentContext(
  domain: DiscoveryDomain,
  filters: { max?: number; sort?: DiscoverySort },
  selected?: DiscoveryResult,
) {
  useAgentContext({
    description:
      "The MDE discovery page the person has open: its domain, filters and the record they chose, if any.",
    value: {
      domain: domain.id,
      maxPrice: filters.max ?? null,
      sort: filters.sort ?? "relevance",
      selected: selected
        ? {
            provider: selected.ref.provider,
            kind: selected.ref.kind,
            recordId: selected.ref.recordId,
          }
        : null,
    },
  });
}

/** The native page around one domain's results: header, filters, list and details. */
function DiscoveryView({
  domain,
  state,
}: {
  domain: DiscoveryDomain;
  state: DiscoveryState;
}) {
  return (
    <DetailPanel
      open={state.open}
      onClose={state.close}
      title={
        <span className="truncate text-sm font-medium">
          {state.selected?.title}
        </span>
      }
      detail={state.selected ? <ResultDetail result={state.selected} /> : null}
    >
      <PageShell
        title={domain.label}
        backButton={{ linkProps: { to: "/" }, label: "Discover" }}
        description={domain.description}
        width="full"
        action={
          domain.sample ? (
            <Badge variant="secondary">Sample data, not real listings</Badge>
          ) : undefined
        }
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-6">
          <DiscoveryFilters domain={domain} state={state} />
          <DiscoveryList domain={domain} state={state} />
        </div>
      </PageShell>
    </DetailPanel>
  );
}

function DiscoveryFilters({
  domain,
  state,
}: {
  domain: DiscoveryDomain;
  state: DiscoveryState;
}) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Field className="w-48">
        <FieldLabel htmlFor={`${domain.id}-max`}>Max price</FieldLabel>
        <SearchInput
          id={`${domain.id}-max`}
          inputMode="numeric"
          placeholder="Any"
          value={state.search.max ?? ""}
          onInput={(event) => {
            const value = Number(event.currentTarget.value.replace(/\D/g, ""));
            state.change({ max: value > 0 ? value : undefined });
          }}
        />
      </Field>
      <DiscoverySortField domain={domain} state={state} />
    </div>
  );
}

function DiscoverySortField({
  domain,
  state,
}: {
  domain: DiscoveryDomain;
  state: DiscoveryState;
}) {
  return (
    <Field className="w-56">
      <FieldLabel htmlFor={`${domain.id}-sort`}>Sort</FieldLabel>
      <Select
        items={SORT_LABELS}
        value={state.search.sort ?? "relevance"}
        onValueChange={(next) => {
          state.change({
            sort:
              next === "relevance" || next === null
                ? undefined
                : (next as DiscoverySort),
          });
        }}
      >
        <SelectTrigger className="w-full" id={`${domain.id}-sort`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(SORT_LABELS).map(([value, label]) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function DiscoveryList({
  domain,
  state,
}: {
  domain: DiscoveryDomain;
  state: DiscoveryState;
}) {
  const { query, results, selectedRef } = state;
  if (query.isError && query.data === undefined) {
    return (
      <DiscoveryError
        domain={domain}
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  }
  if (query.isPending) return <DiscoveryLoading />;
  return (
    <>
      {query.isError ? (
        <DiscoveryNotice>
          Could not refresh. Showing the last results.
        </DiscoveryNotice>
      ) : query.isFetching ? (
        <DiscoveryNotice>Updating…</DiscoveryNotice>
      ) : null}
      {results.length === 0 ? (
        <DiscoveryEmpty domain={domain} />
      ) : (
        <PageRows className="mt-4">
          {results.map((result, index) => (
            <Fragment key={formatSelected(result.ref)}>
              {index > 0 ? <Separator /> : null}
              <DiscoveryRow
                current={
                  selectedRef !== undefined &&
                  sameRecord(result.ref, selectedRef)
                }
                onSelect={() => {
                  state.change({ selected: formatSelected(result.ref) }, false);
                }}
                result={result}
              />
            </Fragment>
          ))}
        </PageRows>
      )}
    </>
  );
}

function DiscoveryRow({
  current,
  onSelect,
  result,
}: {
  current: boolean;
  onSelect: () => void;
  result: DiscoveryResult;
}) {
  return (
    <Item
      aria-current={current ? "true" : undefined}
      className="w-full text-left aria-[current=true]:bg-muted"
      render={<button type="button" onClick={onSelect} />}
      size="sm"
    >
      <ItemContent>
        <ItemTitle>{result.title}</ItemTitle>
        <ItemDescription>{priceText(result)}</ItemDescription>
      </ItemContent>
    </Item>
  );
}

function DiscoveryError({
  domain,
  onRetry,
}: {
  domain: DiscoveryDomain;
  onRetry: () => void;
}) {
  return (
    <div role="alert">
      <PageEmpty
        action={
          <Button onClick={onRetry} size="sm" variant="outline">
            Try again
          </Button>
        }
        title={`${domain.label} could not load`}
      >
        Nothing is shown rather than results that may be wrong.
      </PageEmpty>
    </div>
  );
}

function DiscoveryLoading() {
  return (
    <div aria-busy className="mt-4 flex flex-col gap-3">
      <Skeleton className="h-12" />
      <Skeleton className="h-12" />
      <Skeleton className="h-12" />
    </div>
  );
}

function DiscoveryEmpty({ domain }: { domain: DiscoveryDomain }) {
  return (
    <PageEmpty
      icon={IconSearch}
      title={`No ${domain.label.toLowerCase()} match`}
    >
      Try a higher max price or clear the filters.
    </PageEmpty>
  );
}

function DiscoveryNotice({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-4 text-muted-foreground text-sm" role="status">
      {children}
    </p>
  );
}

function ResultDetail({ result }: { result: DiscoveryResult }) {
  return (
    <div
      className="flex flex-col gap-4 p-4"
      data-record={formatSelected(result.ref)}
    >
      <p className="text-sm font-medium">{priceText(result)}</p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        {factRows(result).map(([key, fact]) => (
          <div key={key} className="contents">
            <dt className="text-muted-foreground">{key}</dt>
            <dd>
              {typeof fact.value === "boolean"
                ? fact.value
                  ? "Yes"
                  : "No"
                : String(fact.value)}
            </dd>
          </div>
        ))}
      </dl>
      {result.sourceUrl ? (
        <a
          className="text-sm underline"
          href={result.sourceUrl}
          rel="noreferrer noopener"
          target="_blank"
        >
          View source listing
        </a>
      ) : null}
    </div>
  );
}
