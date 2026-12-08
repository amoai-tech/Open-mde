import { useAgentContext } from "@copilotkit/react-core/v2";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useEffect } from "react";
import { IconSearch } from "@/components/icons";
import { DetailPanel } from "@/components/layout/detail-panel";
import { PageEmpty, PageRows, PageShell } from "@/components/layout/page-shell";
import { Badge } from "@/components/ui/badge";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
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
  const amount = new Intl.NumberFormat("en", {
    style: "currency",
    currency: price.currency,
    maximumFractionDigits: 0,
  }).format(price.amount);
  return `${amount}${PERIOD_WORDS[price.period]}`;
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
  const search: DiscoverySearch = useSearch({ strict: false });
  const navigate = useNavigate();
  const filters = { max: search.max, sort: search.sort };
  const selectedRef = parseSelected(search.selected);
  const query = useDiscoveryResults(domain, filters);
  const results = query.data?.results ?? [];
  const selected = selectedRef
    ? results.find((result) => sameRecord(result.ref, selectedRef))
    : undefined;

  const change = (next: Partial<DiscoverySearch>, replace = true) => {
    void navigate({
      to: ".",
      replace,
      search: (previous: DiscoverySearch) => ({ ...previous, ...next }),
    });
  };
  const close = useCallback(() => {
    void navigate({
      to: ".",
      replace: true,
      search: (previous: DiscoverySearch) => ({
        ...previous,
        selected: undefined,
      }),
    });
  }, [navigate]);

  // A chosen record the loaded results don't hold (filtered out, or another domain's) is dropped
  // from the address, so it can't reopen later. Only once results are in, never while loading.
  const stale =
    query.isSuccess &&
    !query.isPlaceholderData &&
    search.selected !== undefined &&
    selected === undefined;
  useEffect(() => {
    if (stale) close();
  }, [stale, close]);

  useAgentContext({
    description:
      "The MDE discovery page the person has open: its domain, filters and the record they chose, if any.",
    value: {
      domain: domain.id,
      maxPrice: filters.max ?? null,
      sort: filters.sort ?? "relevance",
      // What is on screen, not what the address claims.
      selected: selected
        ? {
            provider: selected.ref.provider,
            kind: selected.ref.kind,
            recordId: selected.ref.recordId,
          }
        : null,
    },
  });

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

  return (
    <DetailPanel
      open={open}
      onClose={close}
      title={
        <span className="truncate text-sm font-medium">{selected?.title}</span>
      }
      detail={selected ? <ResultDetail result={selected} /> : null}
    >
      <PageShell
        title={domain.label}
        description={domain.description}
        width="full"
        action={
          domain.sample ? (
            <Badge variant="secondary">Sample data, not real listings</Badge>
          ) : undefined
        }
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-6">
          <div className="flex flex-wrap items-end gap-3">
            <Field className="w-48">
              <FieldLabel htmlFor={`${domain.id}-max`}>Max price</FieldLabel>
              <Input
                id={`${domain.id}-max`}
                inputMode="numeric"
                placeholder="Any"
                value={search.max ?? ""}
                onChange={(event) => {
                  const value = Number(event.target.value.replace(/\D/g, ""));
                  change({ max: value > 0 ? value : undefined });
                }}
              />
            </Field>
            <Field className="w-56">
              <FieldLabel htmlFor={`${domain.id}-sort`}>Sort</FieldLabel>
              <Select
                items={SORT_LABELS}
                value={search.sort ?? "relevance"}
                onValueChange={(next) => {
                  change({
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
          </div>

          {query.isError ? (
            <div role="alert">
              <PageEmpty title={`${domain.label} could not load`}>
                Nothing is shown rather than results that may be wrong. Try
                again in a moment.
              </PageEmpty>
            </div>
          ) : query.isPending ? (
            <div aria-busy className="mt-4 flex flex-col gap-3">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : results.length === 0 ? (
            <PageEmpty
              icon={IconSearch}
              title={`No ${domain.label.toLowerCase()} match`}
            >
              Try a higher max price or clear the filters.
            </PageEmpty>
          ) : (
            <PageRows className="mt-4">
              {results.map((result) => {
                const current =
                  selectedRef !== undefined &&
                  sameRecord(result.ref, selectedRef);
                return (
                  <Item
                    key={formatSelected(result.ref)}
                    aria-current={current ? "true" : undefined}
                    className="w-full text-left aria-[current=true]:bg-muted"
                    render={
                      <button
                        type="button"
                        onClick={() => {
                          change(
                            { selected: formatSelected(result.ref) },
                            false,
                          );
                        }}
                      />
                    }
                  >
                    <ItemContent>
                      <ItemTitle>{result.title}</ItemTitle>
                      <ItemDescription>{priceText(result)}</ItemDescription>
                    </ItemContent>
                  </Item>
                );
              })}
            </PageRows>
          )}
        </div>
      </PageShell>
    </DetailPanel>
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
