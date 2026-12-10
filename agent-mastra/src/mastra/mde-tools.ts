/**
 * Mastra registration for the four MDE rental tools.
 *
 * The tool bodies live in `examples/mde/rentals` as validated service operations. This file only
 * names them for the model, gives each one its Zod input/output schema, and connects them to the
 * one business database pool. There is no second runtime, no second SQL path and no AG-UI route:
 * the agent's existing native transport carries these calls like any other Mastra tool.
 *
 * Only inventory tools are registered. The private tool definitions are retained for tests
 * and the next milestone; their authority returns null until SAN-1780 proves trusted native
 * actor transport and a consent-bound viewing request. Do not expose them to the model yet.
 * No model-supplied identity, no profile-writer connection, and no fabricated receipts.
 */
import { createTool } from "@mastra/core/tools";
import {
  businessDatabaseConfig,
  connectBusinessDatabase,
  createRentalDatabase,
  type RentalDatabase,
  RentalError,
} from "../../../examples/mde/rentals/db";
import { unavailableActorAuthority } from "../../../examples/mde/rentals/token";
import {
  createRentalTools,
  GetRentalDetailsInputSchema,
  GetRentalDetailsOutputSchema,
  ListMyViewingsInputSchema,
  ListMyViewingsOutputSchema,
  RequestViewingInputSchema,
  SearchRentalsInputSchema,
  SearchRentalsOutputSchema,
  ViewingReceiptSchema,
} from "../../../examples/mde/rentals/tools";

/**
 * Keep one bounded pool per runtime. An actual connection-loss error retires
 * that pool; the next request waits for the bounded close before opening another.
 * A query timeout is not connection loss. Never retry an ambiguous write here.
 */
export function createRentalDatabaseAccess(
  open: () => RentalDatabase,
): RentalDatabase {
  let connected: RentalDatabase | null = null;
  let closing: Promise<void> | null = null;
  let retired: RentalDatabase | null = null;
  async function getDatabase(): Promise<RentalDatabase> {
    while (closing !== null) await closing;
    if (retired !== null) {
      // Retry the same bounded close. Do not abandon an uncertain pool and open a second.
      await closeRetired(retired);
      if (retired !== null) throw new RentalError("UNAVAILABLE");
    }
    if (connected === null) connected = open();
    return connected;
  }
  function closeRetired(database: RentalDatabase): Promise<void> {
    if (closing !== null) return closing;
    const completion = Promise.resolve()
      .then(() => database.close())
      .then(() => {
        if (retired === database) retired = null;
      })
      .catch(() => {
        // Keep the retired pool until a subsequent bounded close succeeds.
        console.error("MDE rental pool close failed; retry pending");
      })
      .finally(() => {
        if (closing === completion) closing = null;
      });
    closing = completion;
    return completion;
  }
  function retire(database: RentalDatabase): Promise<void> {
    if (connected !== database) return closing ?? Promise.resolve();
    connected = null;
    retired = database;
    return closeRetired(database);
  }
  async function withDatabase<T>(
    operation: (_db: RentalDatabase) => Promise<T>,
  ): Promise<T> {
    let database: RentalDatabase | undefined;
    try {
      database = await getDatabase();
      return await operation(database);
    } catch (error) {
      if (database && error instanceof RentalError && error.connectionLost) {
        await retire(database);
      }
      throw error;
    }
  }
  return {
    searchRentals: (query) => withDatabase((db) => db.searchRentals(query)),
    getRentalDetails: (listingId) =>
      withDatabase((db) => db.getRentalDetails(listingId)),
    requestViewing: (query) => withDatabase((db) => db.requestViewing(query)),
    listMyViewings: (query) => withDatabase((db) => db.listMyViewings(query)),
    close: async () => {
      if (connected !== null) await retire(connected);
      else if (closing !== null) await closing;
      else if (retired !== null) await closeRetired(retired);
      if (retired !== null) throw new RentalError("UNAVAILABLE");
    },
  };
}

const database = createRentalDatabaseAccess(() => {
  const config = businessDatabaseConfig(process.env);
  return createRentalDatabase(connectBusinessDatabase(config));
});

/** Build definitions with an explicitly supplied database; private authority stays fail-closed. */
export function createMdeRentalToolDefinitions(database: RentalDatabase) {
  const service = createRentalTools({
    database,
    actorAuthority: unavailableActorAuthority(),
  });

  const searchRentalsTool = createTool({
    id: "searchRentals",
    description:
      "Search MDE's own rental inventory by neighborhood, monthly budget, currency, bedrooms and " +
      "furnishing. Returns real listings with a stable listing id, monthly price and currency, " +
      "bedrooms, size, amenities and a location only when the listing has both coordinates. " +
      "`returned` counts this page, not a total. An empty list is a real empty result, not an error. " +
      "A requested budget filters only listings priced in that currency; it does not convert prices. " +
      "When the person states a monthly budget, always pass maxMonthly with the currency they stated " +
      "(COP for pesos, USD for dollars; never convert between them); omitting maxMonthly returns " +
      "listings above their budget. " +
      "Availability is never implied.",
    inputSchema: SearchRentalsInputSchema,
    outputSchema: SearchRentalsOutputSchema,
    execute: async (input) => service.searchRentals(input),
  });

  const getRentalDetailsTool = createTool({
    id: "getRentalDetails",
    description:
      "Read one MDE rental listing by the stable listing id returned by searchRentals. " +
      "Deterministic: it never scans a search page and never substitutes another listing. " +
      "`found: false` means this id is not an MDE listing; do not present it as one.",
    inputSchema: GetRentalDetailsInputSchema,
    outputSchema: GetRentalDetailsOutputSchema,
    execute: async (input) => service.getRentalDetails(input),
  });

  const requestViewingTool = createTool({
    id: "requestViewing",
    requireApproval: true,
    description:
      "Request a viewing for one MDE listing at a specific future time. The signed-in customer is " +
      "identified by the server; never pass an identity and never ask for one. Returns the persisted " +
      "receipt with the lead id, showing id and stored status. The status `requested` is not a " +
      "confirmation and the time is not verified availability. Reuse the same requestKey when " +
      "retrying the same request; use a new requestKey for a new intent. If the result is unknown, " +
      "retry with the same key before saying it failed.",
    inputSchema: RequestViewingInputSchema,
    outputSchema: ViewingReceiptSchema,
    execute: async (input) => service.requestViewing(input),
  });

  const listMyViewingsTool = createTool({
    id: "listMyViewings",
    description:
      "List the signed-in customer's own viewing requests, newest first, with their persisted " +
      "showing and lead status. Scoped by the server to that customer. Pass the returned " +
      "nextCursor's beforeAt and beforeId to read the next older page.",
    inputSchema: ListMyViewingsInputSchema,
    outputSchema: ListMyViewingsOutputSchema,
    execute: async (input) => service.listMyViewings(input),
  });

  return {
    searchRentalsTool,
    getRentalDetailsTool,
    requestViewingTool,
    listMyViewingsTool,
  };
}

const { searchRentalsTool, getRentalDetailsTool } =
  createMdeRentalToolDefinitions(database);

/** The tool map the Ask MDE agent receives. Stable keys, one per reviewed operation. */
export const mdeRentalTools = {
  searchRentals: searchRentalsTool,
  getRentalDetails: getRentalDetailsTool,
  // Private tools remain unregistered until verified actor and consent transport are proven.
};
