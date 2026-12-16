import { afterAll, afterEach, beforeAll, expect, spyOn, test } from "bun:test";
import { CopilotKitContext } from "@copilotkit/react-core/v2/context";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from "@testing-library/react";
import type { ComponentProps } from "react";
import {
  SAMPLE_RESULTS,
  samplePage,
} from "@/components/discovery/discovery-fixture";
import { currentUserQueryOptions } from "@/lib/auth/queries";
import {
  DISCOVERY_DOMAINS,
  type DiscoveryDomain,
  discoverySearchSchema,
} from "@/lib/mde/discovery-domains";
import { discoveryRouteOptions } from "@/lib/mde/discovery-route";
import { navigationFor } from "@/lib/navigation";

beforeAll(() => {
  GlobalRegistrator.register();
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(cleanup);
afterAll(() => GlobalRegistrator.unregister());

type Context = { description: string; value: string };

function mount(
  href: string,
  fetchPage: DiscoveryDomain["fetchPage"] = async (filters) =>
    samplePage("rentals", filters),
  tenantId = "mde",
  enabled = true,
) {
  const domain: DiscoveryDomain = {
    ...DISCOVERY_DOMAINS.rentals,
    enabled,
    fetchPage,
  };
  const root = createRootRoute({ component: Outlet });
  const rentals = createRoute({
    getParentRoute: () => root,
    path: "/rentals",
    ...discoveryRouteOptions(domain, tenantId),
  });
  const router = createRouter({
    routeTree: root.addChildren([
      rentals,
      createRoute({
        getParentRoute: () => root,
        path: "/",
        component: () => <div>Home</div>,
      }),
    ]),
    history: createMemoryHistory({ initialEntries: [href] }),
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  queryClient.setQueryData(currentUserQueryOptions().queryKey, {
    id: "user-1",
  } as never);
  const contexts: Context[] = [];
  const copilotkit = {
    addContext: (context: Context) => {
      contexts.push(context);
      return String(contexts.length);
    },
    removeContext: () => {},
    subscribe: () => ({ unsubscribe() {} }),
  };
  render(
    <CopilotKitContext.Provider
      value={
        { copilotkit } as unknown as ComponentProps<
          typeof CopilotKitContext.Provider
        >["value"]
      }
    >
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router as never} />
      </QueryClientProvider>
    </CopilotKitContext.Provider>,
  );
  return { router, contexts, queryClient };
}

const screen = {
  get body() {
    return within(document.body);
  },
};
const openRecord = () =>
  document.querySelector("[data-record]")?.getAttribute("data-record");

test("filters, sort and the chosen record round-trip through the address", async () => {
  const href =
    "/rentals?max=3500000&selected=mde:rental:00000000-0000-4000-8000-000000000001";
  const { router, contexts } = mount(href);

  await waitFor(() =>
    expect(openRecord()).toBe(
      "mde:rental:00000000-0000-4000-8000-000000000001",
    ),
  );
  // 3.8M is over the limit; an unknown price stays, since it is not known to be over.
  const selectedRow = document.querySelector('button[aria-current="true"]');
  expect(selectedRow?.textContent).toContain("Sample loft in Laureles");
  expect(screen.body.getByText("Sample studio in El Poblado")).toBeTruthy();
  expect(screen.body.queryByText(/3,800,000/)).toBeNull();

  await act(() =>
    router.navigate({
      to: ".",
      search: (previous: object) => ({
        ...previous,
        sort: "price-desc" as const,
      }),
    }),
  );
  expect(router.state.location.search).toEqual({
    max: 3_500_000,
    sort: "price-desc",
    selected: "mde:rental:00000000-0000-4000-8000-000000000001",
  });

  // A reload of that address opens the same record, with the same safe page context.
  const reloaded = router.state.location.href;
  cleanup();
  const again = mount(reloaded);
  await waitFor(() =>
    expect(openRecord()).toBe(
      "mde:rental:00000000-0000-4000-8000-000000000001",
    ),
  );
  for (const seen of [contexts, again.contexts]) {
    expect(JSON.parse(seen.at(-1)?.value ?? "{}")).toEqual({
      domain: "rentals",
      maxPrice: 3_500_000,
      sort: "price-desc",
      selected: {
        provider: "mde",
        kind: "rental",
        recordId: "00000000-0000-4000-8000-000000000001",
      },
    });
  }
});

test("two records with the same title select by id, and Escape closes", async () => {
  const { router } = mount("/rentals");
  const rows = await screen.body.findAllByRole("button", {
    name: /Sample loft in Laureles/,
  });
  expect(rows).toHaveLength(2);

  fireEvent.click(rows[1] as HTMLElement);
  await waitFor(() =>
    expect(openRecord()).toBe(
      "mde:rental:00000000-0000-4000-8000-000000000002",
    ),
  );
  expect(router.state.location.search).toEqual({
    selected: "mde:rental:00000000-0000-4000-8000-000000000002",
  });
  expect(screen.body.getAllByText(/3,800,000/).length).toBeGreaterThan(0);

  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(router.state.location.search).toEqual({}));
});

test("a chosen record the results don't hold is dropped, and Ask MDE is not told about it", async () => {
  const lastSelected = (contexts: { value: string }[]) =>
    JSON.parse(contexts.at(-1)?.value ?? "{}").selected;

  // Open, then a lower max filters it out: the pane closes and the address forgets it.
  const { router, contexts } = mount(
    "/rentals?selected=mde:rental:00000000-0000-4000-8000-000000000002",
  );
  await waitFor(() =>
    expect(openRecord()).toBe(
      "mde:rental:00000000-0000-4000-8000-000000000002",
    ),
  );
  await act(() =>
    router.navigate({
      to: ".",
      search: (previous: object) => ({ ...previous, max: 3_500_000 }),
    }),
  );
  await waitFor(() =>
    expect(router.state.location.search).toEqual({ max: 3_500_000 }),
  );
  expect(lastSelected(contexts)).toBeNull();
  // Relaxing the filter does not bring it back.
  await act(() => router.navigate({ to: ".", search: {} }));
  await screen.body.findAllByRole("button", { name: /Sample loft/ });
  expect(openRecord()).toBeUndefined();

  // Another domain's record on /rentals: never opened, never sent, replaced not pushed.
  cleanup();
  const other = mount("/rentals?selected=mde:event:sample-event-1");
  await waitFor(() => expect(other.router.state.location.search).toEqual({}));
  expect(other.router.history.length).toBe(1);
  expect(openRecord()).toBeUndefined();
  // Not once, not even before the results loaded.
  for (const context of other.contexts) {
    expect(JSON.parse(context.value).selected).toBeNull();
  }
});

test("an empty page says so, and a malformed page is an error, not results", async () => {
  mount("/rentals", async (filters) => samplePage("rentals", filters, []));
  expect(await screen.body.findByText("No rentals match")).toBeTruthy();

  cleanup();
  mount("/rentals", async () => ({ results: "not a page" }));
  expect((await screen.body.findByRole("alert")).textContent).toContain(
    "Rentals could not load",
  );
  expect(screen.body.queryByRole("button", { name: /Sample/ })).toBeNull();
});

test("a disabled domain is hidden from the menu, and other tenants get none", () => {
  const domains = {
    rentals: { ...DISCOVERY_DOMAINS.rentals, enabled: true },
    events: { ...DISCOVERY_DOMAINS.events, enabled: false },
  };
  const ids = (tenant: string) =>
    navigationFor("member", "team", false, tenant, domains).map(
      (item) => item.id,
    );
  expect(ids("mde").slice(0, 1)).toEqual(["rentals"]);
  expect(ids("mde")).not.toContain("events");
  expect(ids("openbot")).not.toContain("rentals");
});

test("invalid URL filters are rejected rather than silently broadened", () => {
  for (const value of [{ max: "abc" }, { max: -5 }, { sort: "invalid" }]) {
    expect(discoverySearchSchema.safeParse(value).success).toBe(false);
  }
  expect(
    discoverySearchSchema.parse({ max: 3000000, sort: "price-asc" }),
  ).toEqual({
    max: 3000000,
    sort: "price-asc",
  });
  expect(discoverySearchSchema.parse({})).toEqual({});
  expect(
    discoverySearchSchema.parse({ selected: 123 }).selected,
  ).toBeUndefined();
});

test("failed refresh keeps the last results and reports their stale status", async () => {
  let fail = false;
  const { queryClient } = mount("/rentals", async (filters) => {
    if (fail) throw new Error("offline");
    return samplePage("rentals", filters);
  });
  await screen.body.findAllByRole("button", { name: /Sample loft/ });
  fail = true;
  await act(() => queryClient.refetchQueries({ queryKey: ["discovery"] }));
  expect((await screen.body.findByRole("status")).textContent).toContain(
    "Could not refresh",
  );
  expect(
    screen.body.getAllByRole("button", { name: /Sample loft/ }),
  ).toHaveLength(2);
});

test("failed refresh of an empty cached page still reports the failure", async () => {
  let fail = false;
  const { queryClient } = mount("/rentals", async (filters) => {
    if (fail) throw new Error("offline");
    return samplePage("rentals", filters, []);
  });
  await screen.body.findByText("No rentals match");
  fail = true;
  await act(() => queryClient.refetchQueries({ queryKey: ["discovery"] }));
  expect((await screen.body.findByRole("status")).textContent).toContain(
    "Could not refresh",
  );
  expect(screen.body.getByText("No rentals match")).toBeTruthy();
});

test("retry recovers from an initial fetch failure", async () => {
  let attempts = 0;
  mount("/rentals", async (filters) => {
    if (++attempts === 1) throw new Error("offline");
    return samplePage("rentals", filters);
  });
  await screen.body.findByRole("alert");
  fireEvent.click(screen.body.getByRole("button", { name: "Try again" }));
  expect(
    await screen.body.findAllByRole("button", { name: /Sample loft/ }),
  ).toHaveLength(2);
  expect(screen.body.queryByRole("alert")).toBeNull();
  expect(attempts).toBe(2);
});

test("currency formatter failure leaves the record visible with unknown price", async () => {
  const original = Intl.NumberFormat;
  const formatter = spyOn(Intl, "NumberFormat").mockImplementation(((
    locales,
    options,
  ) => {
    if (options?.currency === "ZZZ")
      throw new RangeError("unsupported currency");
    return new original(locales, options);
  }) as typeof Intl.NumberFormat);
  try {
    const result = {
      ...SAMPLE_RESULTS.rentals[0]!,
      price: {
        value: { amount: 3200000, currency: "ZZZ", period: "month" as const },
      },
    };
    mount("/rentals", async (filters) =>
      samplePage("rentals", filters, [result]),
    );
    const row = await screen.body.findByRole("button", { name: /Sample loft/ });
    expect(within(row).getByText("Price unknown")).toBeTruthy();
  } finally {
    formatter.mockRestore();
  }
});

test("invalid filters show recovery without fetching until the person clears them", async () => {
  for (const query of ["max=abc", "max=-5", "sort=invalid"]) {
    let calls = 0;
    const { router } = mount(`/rentals?${query}`, async (filters) => {
      calls++;
      return samplePage("rentals", filters);
    });
    expect((await screen.body.findByRole("alert")).textContent).toContain(
      "Invalid search filters",
    );
    expect(calls).toBe(0);
    fireEvent.click(screen.body.getByRole("button", { name: "Clear filters" }));
    await screen.body.findAllByRole("button", { name: /Sample loft/ });
    expect(router.state.location.search).toEqual({});
    expect(calls).toBe(1);
    cleanup();
  }
});

test("disabled discovery and other tenants redirect without fetching", async () => {
  for (const [tenant, enabled] of [
    ["openbot", true],
    ["mde", false],
  ] as const) {
    let calls = 0;
    const { router } = mount(
      "/rentals?max=abc",
      async (filters) => {
        calls++;
        return samplePage("rentals", filters);
      },
      tenant,
      enabled,
    );
    await screen.body.findByText("Home");
    expect(router.state.location.pathname).toBe("/");
    expect(calls).toBe(0);
    cleanup();
  }
});

test("the max-price filter clears with its clear button and Escape, and Discover has a way back", async () => {
  const { router } = mount("/rentals?max=3500000");
  const filter = (await waitFor(() =>
    screen.body.getByRole("searchbox", { name: "Max price" }),
  )) as HTMLInputElement;
  expect(filter.value).toBe("3500000");
  fireEvent.click(screen.body.getByRole("button", { name: "Clear search" }));
  await waitFor(() => expect(router.state.location.search).toEqual({}));
  await act(() => router.navigate({ to: ".", search: { max: 3500000 } }));
  await waitFor(() => expect(filter.value).toBe("3500000"));
  fireEvent.keyDown(filter, { key: "Escape" });
  await waitFor(() => expect(router.state.location.search).toEqual({}));
  expect(
    screen.body.getByRole("button", { name: "Discover" }).getAttribute("href"),
  ).toBe("/");
});
