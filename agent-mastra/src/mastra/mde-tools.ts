/**
 * Mastra registration for the four MDE rental tools.
 *
 * The tool bodies live in `examples/mde/rentals` as validated service operations. This file only
 * names them for the model, gives each one its Zod input/output schema, and connects them to the
 * one business database pool. There is no second runtime, no second SQL path and no AG-UI route:
 * the agent's existing native transport carries these calls like any other Mastra tool.
 *
 * Identity: `requestViewing` and `listMyViewings` need an MDE actor token, which is minted only
 * from a verified native session (`examples/mde/rentals/token.ts`). This process cannot verify a
 * native session today — OpenBot authenticates itself to the harness with a machine token and does
 * not forward a trusted per-run actor assertion — so it uses `unavailableActorAuthority()` and the
 * two tools answer UNAUTHENTICATED instead of inventing a customer. The tool inputs deliberately
 * have no actor field; do not add one as a shortcut. The supported per-run transport is the work
 * SAN-1720/SAN-1780 own, and the signing key is `MDE_ACTOR_TOKEN_KEY` on whichever trusted server
 * mints, matched to `mde_private.actor_token_keys.primary`.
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
 * One pool, opened on first use.
 *
 * A missing or malformed `MDE_BUSINESS_DATABASE_URL`/`MDE_BUSINESS_CA_PEM` must not stop the
 * harness from starting: the tools answer UNAVAILABLE, which is the truth, and every other Ask MDE
 * capability keeps working. The configuration error itself is never logged because a URL parse
 * error can quote the password.
 */
let connected: RentalDatabase | null = null;
function rentalDatabase(): RentalDatabase {
  if (connected === null) {
    const config = businessDatabaseConfig(process.env);
    connected = createRentalDatabase(connectBusinessDatabase(config));
  }
  return connected;
}

/**
 * Drop exactly the pool whose connection was lost, and only if it is still the current one.
 *
 * A newer pool, or one another request is using, is never closed: that would turn a healthy
 * in-flight write into `OUTCOME_UNKNOWN` and cascade closes under load. A timeout or a statement
 * error leaves the pool in place, because those do not prove the connection is gone.
 */
function markConnectionStale(database: RentalDatabase) {
  if (connected !== database) return;
  connected = null;
  void database.close().catch(() => undefined);
}

type DatabaseOperation<T> = (connection: RentalDatabase) => Promise<T>;

async function withDatabase<T>(
  operation: DatabaseOperation<T>,
): Promise<T> {
  const database = rentalDatabase();
  try {
    return await operation(database);
  } catch (error) {
    if (error instanceof RentalError && error.connectionLost) {
      markConnectionStale(database);
    }
    throw error;
  }
}

const database: RentalDatabase = {
  searchRentals: (query) => withDatabase((db) => db.searchRentals(query)),
  getRentalDetails: (listingId) =>
    withDatabase((db) => db.getRentalDetails(listingId)),
  requestViewing: (query) => withDatabase((db) => db.requestViewing(query)),
  listMyViewings: (query) => withDatabase((db) => db.listMyViewings(query)),
  close: async () => {
    const current = connected;
    connected = null;
    if (current !== null) await current.close();
  },
};

const service = createRentalTools({
  database,
  actorAuthority: unavailableActorAuthority(),
});

export const searchRentalsTool = createTool({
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

export const getRentalDetailsTool = createTool({
  id: "getRentalDetails",
  description:
    "Read one MDE rental listing by the stable listing id returned by searchRentals. " +
    "Deterministic: it never scans a search page and never substitutes another listing. " +
    "`found: false` means this id is not an MDE listing; do not present it as one.",
  inputSchema: GetRentalDetailsInputSchema,
  outputSchema: GetRentalDetailsOutputSchema,
  execute: async (input) => service.getRentalDetails(input),
});

export const requestViewingTool = createTool({
  id: "requestViewing",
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

export const listMyViewingsTool = createTool({
  id: "listMyViewings",
  description:
    "List the signed-in customer's own viewing requests, newest first, with their persisted " +
    "showing and lead status. Scoped by the server to that customer. Pass the returned " +
    "nextCursor's beforeAt and beforeId to read the next older page.",
  inputSchema: ListMyViewingsInputSchema,
  outputSchema: ListMyViewingsOutputSchema,
  execute: async (input) => service.listMyViewings(input),
});

/** The tool map the Ask MDE agent receives. Stable keys, one per reviewed operation. */
export const mdeRentalTools = {
  searchRentals: searchRentalsTool,
  getRentalDetails: getRentalDetailsTool,
  requestViewing: requestViewingTool,
  listMyViewings: listMyViewingsTool,
};
