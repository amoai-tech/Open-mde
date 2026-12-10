/**
 * The one server-side connection to the MDE business database.
 *
 * This adapter speaks only the reviewed rental RPCs. It owns no transaction logic: the viewing
 * transaction is `mde_private.request_viewing`, which verifies the actor token and writes the lead,
 * showing and idempotency receipt in one statement. Nothing here composes SQL from caller input,
 * and no method accepts a role, actor UUID or connection string from a model or the browser.
 *
 * The login is `mde_business_login`: a password login whose only capability is SET
 * `mde_rental_reader` plus EXECUTE on the two token-verified viewing functions. It cannot read the
 * business tables, the signing key or the writer role. This module refuses a login that does not
 * look like that one, and verifies the role's flags and memberships on every transaction so a
 * misconfigured deployment fails closed instead of quietly writing with owner credentials.
 *
 * Verified TLS means the Supabase root CA is supplied and `rejectUnauthorized` is on. The URL, the
 * CA and every raw driver error stay inside this module: callers receive a `RentalError` with a
 * fixed code and a fixed sentence, never the DSN, a SQL statement or a PostgreSQL message.
 */
import { SQL } from "bun";

export const BUSINESS_DATABASE_URL_VARIABLE = "MDE_BUSINESS_DATABASE_URL";
export const BUSINESS_DATABASE_CA_VARIABLE = "MDE_BUSINESS_CA_PEM";
/** A small pool: the pooler already multiplexes, and four is enough for one Ask MDE replica. */
export const BUSINESS_DATABASE_POOL_SIZE = 4;

/**
 * The one project this adapter may reach. Pinning the ref is what stops a copied environment from
 * sending the business login's password to a different Supabase project: the domain suffix alone
 * accepts every project on the platform.
 */
const BUSINESS_PROJECT_REF = "gczueoawsjyockieqqqg";
/** The verified session-pooler host and the project's own direct host. Nothing else. */
const BUSINESS_DIRECT_HOST = `db.${BUSINESS_PROJECT_REF}.supabase.co`;
const BUSINESS_HOSTS = new Set([
  "aws-2-us-east-1.pooler.supabase.com",
  BUSINESS_DIRECT_HOST,
]);

export type BusinessDatabaseConfig = Readonly<{ url: URL; ca: string }>;

function invalidConfiguration(): never {
  // `new URL` errors can quote the input, and the input carries the password.
  throw new RentalError("CONFIGURATION");
}

/**
 * Read and pin the connection configuration.
 *
 * Query parameters are refused rather than merged: this adapter decides `sslmode`, and a DSN
 * carrying `sslmode=require` (no certificate check) must not be able to weaken TLS. The role name
 * is checked here as well as in the database, so a DSN pointing at `postgres` cannot start.
 */
export function businessDatabaseConfig(
  env: Record<string, string | undefined>,
): BusinessDatabaseConfig {
  return restrictedDatabaseConfig(
    env,
    BUSINESS_DATABASE_URL_VARIABLE,
    "mde_business_login",
  );
}

/** Dedicated resolver only, for the native development issuer.
 * Use only with connectActorResolver; never pass this to connectBusinessDatabase
 * or createRentalDatabase, which verify the distinct business login.
 */
export function actorResolverDatabaseConfig(
  env: Record<string, string | undefined>,
): BusinessDatabaseConfig {
  if (env.MDE_IDENTITY_ISSUER !== "mde-native-development")
    invalidConfiguration();
  return restrictedDatabaseConfig(
    env,
    "MDE_ACTOR_RESOLVER_DATABASE_URL",
    "mde_actor_resolver_login",
  );
}

function restrictedDatabaseConfig(
  env: Record<string, string | undefined>,
  variable: string,
  login: "mde_business_login" | "mde_actor_resolver_login",
): BusinessDatabaseConfig {
  const raw = (env[variable] ?? "").trim();
  const ca = (env[BUSINESS_DATABASE_CA_VARIABLE] ?? "").trim();
  if (!raw || !ca.includes("-----BEGIN CERTIFICATE-----"))
    invalidConfiguration();

  let url: URL;
  let username: string;
  try {
    url = new URL(raw);
    username = decodeURIComponent(url.username);
  } catch {
    invalidConfiguration();
  }
  const hostname = url.hostname.toLowerCase();
  // Supavisor routes using the project suffix; direct PostgreSQL uses the role itself.
  const expectedUsername =
    hostname === BUSINESS_DIRECT_HOST
      ? login
      : `${login}.${BUSINESS_PROJECT_REF}`;
  if (
    (url.protocol !== "postgresql:" && url.protocol !== "postgres:") ||
    url.port !== "5432" ||
    url.pathname !== "/postgres" ||
    url.hash !== "" ||
    url.search !== "" ||
    !url.password ||
    !BUSINESS_HOSTS.has(hostname) ||
    username !== expectedUsername
  ) {
    invalidConfiguration();
  }
  return Object.freeze({ url, ca });
}

/**
 * The pool options, separate from the client so a test can assert the bound without opening a
 * socket. `max` is the value that keeps one replica from exhausting the pooler's connections.
 */
export function businessDatabaseOptions(config: BusinessDatabaseConfig) {
  const url = new URL(config.url.href);
  // Forced, not inherited: verified TLS with the supplied CA.
  url.searchParams.set("sslmode", "verify-full");
  return {
    url: url.toString(),
    tls: { ca: config.ca, rejectUnauthorized: true },
    max: BUSINESS_DATABASE_POOL_SIZE,
    connectionTimeout: 5,
    idleTimeout: 30,
    maxLifetime: 60,
  } as const;
}

/** Create the bounded pool. The caller owns `close()`. */
export function connectBusinessDatabase(config: BusinessDatabaseConfig): SQL {
  return new SQL(businessDatabaseOptions(config));
}

export type RentalErrorCode =
  | "INVALID_INPUT"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "NOT_BOOKABLE"
  | "CONFLICT"
  | "CONFIGURATION"
  | "UNAVAILABLE"
  | "OUTCOME_UNKNOWN";

const SAFE_MESSAGES: Record<RentalErrorCode, string> = {
  INVALID_INPUT: "The request was not valid.",
  UNAUTHENTICATED: "Sign in again to continue.",
  FORBIDDEN: "You are not allowed to do that.",
  NOT_FOUND: "The rental listing was not found.",
  NOT_BOOKABLE: "This listing cannot be requested for a viewing right now.",
  CONFLICT: "The request key was already used for a different viewing.",
  CONFIGURATION: "The rental service is not configured correctly.",
  UNAVAILABLE: "The rental service is temporarily unavailable. Try again.",
  OUTCOME_UNKNOWN:
    "The outcome is unknown. Retry with the same request key before assuming it failed.",
};

/** The only error shape a tool or caller may see. It holds no SQL, DSN or driver detail. */
export class RentalError extends Error {
  constructor(
    readonly code: RentalErrorCode,
    /** True only when the connection itself was lost; a timeout or a query error is not. */
    readonly connectionLost = false,
  ) {
    super(SAFE_MESSAGES[code]);
    this.name = "RentalError";
  }
}

function sqlState(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  for (const key of ["errno", "code"] as const) {
    const value = (error as Record<string, unknown>)[key];
    // Bun uses `errno` for a SQLSTATE and `code` for its own names such as
    // `ERR_POSTGRES_CONNECTION_CLOSED`; the old 12-character cap dropped every one of the latter.
    if (
      typeof value === "string" &&
      (/^[0-9A-Z]{5}$/.test(value) ||
        /^ERR_POSTGRES_[A-Z0-9_]{1,51}$/.test(value) ||
        CONNECTION_STATES.has(value))
    ) {
      return value;
    }
  }
  return undefined;
}

const CONNECTION_STATES = new Set([
  "08000",
  "08003",
  "08007",
  "08006",
  "40003",
  "57P01",
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EPIPE",
  "ENOTFOUND",
]);

/** A lost connection may have committed a write, so the caller must not read it as a clean no. */
function isConnectionLoss(state: string): boolean {
  return (
    CONNECTION_STATES.has(state) || state.startsWith("ERR_POSTGRES_CONNECTION_")
  );
}

/** A fixed diagnostic. It names the category and never the SQL, DSN, password or row. */
function reportFailure(code: RentalErrorCode): void {
  console.error("MDE rental operation failed", code);
}

/**
 * Map a driver error to the fixed envelope.
 *
 * `write: true` matters: losing the connection during a write may have committed, so the caller
 * must reconcile with the same idempotency key instead of reporting a clean failure. A statement
 * or transaction timeout inside our explicit transaction rolls back, so it stays UNAVAILABLE.
 */
export function toRentalError(
  error: unknown,
  options: { write?: boolean } = {},
): RentalError {
  if (error instanceof RentalError) return error;
  // A cancelled pool reservation is a DOMException, not a database error. Bun may report the
  // 5-second reservation abort as either `TimeoutError` or `AbortError`.
  if (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  ) {
    return new RentalError("UNAVAILABLE");
  }
  const state = sqlState(error);
  if (state !== undefined) {
    if (isConnectionLoss(state)) {
      return new RentalError(
        options.write ? "OUTCOME_UNKNOWN" : "UNAVAILABLE",
        true,
      );
    }
    switch (state) {
      case "28000":
        return new RentalError("UNAUTHENTICATED");
      case "22023":
        return new RentalError("INVALID_INPUT");
      case "P0002":
        return new RentalError("NOT_FOUND");
      case "P0001":
      case "23505":
        return new RentalError("CONFLICT");
      case "MDE05":
        // The listing exists; its broker has no active role, so it cannot be requested.
        return new RentalError("NOT_BOOKABLE");
      case "MDE06":
        reportFailure("UNAVAILABLE");
        return new RentalError("UNAVAILABLE");
      case "42501":
        return new RentalError("FORBIDDEN");
      case "55P03":
      case "57014":
      case "25P04":
        return new RentalError("UNAVAILABLE");
    }
  }
  // An unrecognised failure carries no proof that a write did not commit.
  const fallback = options.write ? "OUTCOME_UNKNOWN" : "UNAVAILABLE";
  reportFailure(fallback);
  return new RentalError(fallback);
}

/** Numeric columns arrive as text from PostgreSQL; `integer` columns may arrive as numbers. */
export type RawNumeric = string | number | null;

/** One row of `mde_private.search_rentals` or `mde_private.get_rental_details`, as returned. */
export type SearchRentalRow = {
  id: string;
  title: string;
  description: string | null;
  neighborhood: string | null;
  city: string | null;
  bedrooms: RawNumeric;
  bathrooms: RawNumeric;
  size_sqm: RawNumeric;
  furnished: boolean | null;
  price_monthly: RawNumeric;
  currency: string | null;
  amenities: string[] | null;
  pet_friendly: boolean | null;
  latitude: RawNumeric;
  longitude: RawNumeric;
  source_url: string | null;
  image_paths: string[] | null;
  updated_at: string | null;
};

export type MyViewingRow = {
  viewing_id: string;
  apartment_id: string;
  scheduled_at: string | null;
  showing_status: string;
  lead_status: string;
  requested_at: string | null;
};

export type SearchRentalsQuery = {
  neighborhoodSlug: string | null;
  maxMonthly: number | null;
  currency: string;
  minBedrooms: number | null;
  furnished: boolean | null;
  limit: number;
};

export type RequestViewingQuery = {
  actorToken: string;
  listingId: string;
  scheduledAt: string;
  renterNotes: string | null;
  requestKey: string;
};

export type ListMyViewingsQuery = {
  actorToken: string;
  limit: number;
  beforeAt: string | null;
  beforeId: string | null;
};

export interface RentalDatabase {
  searchRentals(query: SearchRentalsQuery): Promise<SearchRentalRow[]>;
  getRentalDetails(listingId: string): Promise<SearchRentalRow | null>;
  /** The raw `jsonb` receipt; the tool layer validates it before anything is returned. */
  requestViewing(query: RequestViewingQuery): Promise<unknown>;
  listMyViewings(query: ListMyViewingsQuery): Promise<MyViewingRow[]>;
  close(): Promise<void>;
}

type TransactionMode = { readerRole: boolean; write: boolean };

// PostgreSQL 17 catalog contract (membership set/inherit/admin options and MAINTAIN).
// Keep this per transaction so a grant revoked or added after pool creation is detected.
// Hosted 17.12 named-role audit and disposable PG 17.11 restricted-login tests cover it.
// A lightweight current_user check alone cannot detect changed effective privileges.
async function assertRestrictedLogin(tx: SQL): Promise<void> {
  const [login] = await tx<{ allowed: boolean }[]>`
    with rpc as (
      select p.oid, n.nspname, p.proname, oidvectortypes(p.proargtypes) as args
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public','mde_private')
    ), permitted as (
      select *,
        nspname = 'mde_private' and (
          (proname = 'request_viewing' and args = 'text, uuid, timestamp with time zone, text, text')
          or (proname = 'list_my_viewings' and args = 'text, integer, timestamp with time zone, uuid')
        ) as login_rpc,
        nspname = 'mde_private' and (
          (proname = 'search_rentals' and args = 'text, numeric, text, integer, boolean, integer')
          or (proname = 'get_rental_details' and args = 'uuid')
        ) as reader_rpc
      from rpc
    )
    select session_user = 'mde_business_login'
      and current_user = session_user
      and l.rolcanlogin and not (l.rolinherit or l.rolsuper or l.rolbypassrls
        or l.rolcreaterole or l.rolcreatedb or l.rolreplication)
      and not (r.rolcanlogin or r.rolinherit or r.rolsuper or r.rolbypassrls
        or r.rolcreaterole or r.rolcreatedb or r.rolreplication)
      and (select count(*) from pg_auth_members m where m.member = l.oid) = 1
      and exists (select 1 from pg_auth_members m where m.member = l.oid
        and m.roleid = r.oid and m.set_option and not m.inherit_option and not m.admin_option)
      and not exists (select 1 from pg_auth_members m where m.member = r.oid)
      and has_schema_privilege(l.oid, 'mde_private', 'USAGE')
      and has_schema_privilege(r.oid, 'mde_private', 'USAGE')
      and (select count(*) from permitted p where p.login_rpc
        and has_function_privilege(l.oid,p.oid,'EXECUTE')) = 2
      and (select count(*) from permitted p where p.reader_rpc
        and has_function_privilege(r.oid,p.oid,'EXECUTE')) = 2
      -- Effective privileges include PUBLIC. Reject unexpected executable functions
      -- deliberately; review grants at the canonical migration owner, never ignore them.
      and not exists (select 1 from permitted p where
        (has_function_privilege(l.oid,p.oid,'EXECUTE') and not p.login_rpc)
        or (has_function_privilege(r.oid,p.oid,'EXECUTE') and not p.reader_rpc)
        or has_function_privilege(l.oid,p.oid,'EXECUTE WITH GRANT OPTION')
        or has_function_privilege(r.oid,p.oid,'EXECUTE WITH GRANT OPTION'))
      and not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname in ('public','mde_private') and c.relkind in ('r','p','v','m','f')
        and (has_any_column_privilege(l.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
          or has_table_privilege(l.oid,c.oid,'DELETE,TRUNCATE,TRIGGER,MAINTAIN')))
      and not exists (select 1 from pg_namespace n where n.nspname in ('public','mde_private')
        and has_schema_privilege(l.oid,n.oid,'CREATE'))
      as allowed
    from pg_roles l cross join pg_roles r
    where l.rolname=session_user and r.rolname='mde_rental_reader'
  `;
  if (!login?.allowed) {
    // Fail closed with a distinct category: a wrong login or role is a deployment fault, not an
    // outage, and the fixed diagnostic says so without naming the role or the memberships.
    reportFailure("CONFIGURATION");
    throw new RentalError("CONFIGURATION");
  }
}

async function withTransaction<T>(
  sql: SQL,
  mode: TransactionMode,
  operation: (tx: SQL) => Promise<T>,
): Promise<T> {
  let connection: Awaited<ReturnType<SQL["reserve"]>>;
  try {
    // Abort a queued reservation rather than waiting behind a saturated pool.
    connection = await sql.reserve({ signal: AbortSignal.timeout(5_000) });
  } catch (error) {
    throw toRentalError(error);
  }
  try {
    return await connection.begin(async (tx) => {
      await tx`set local statement_timeout = '5s'`;
      await tx`set local lock_timeout = '2s'`;
      await tx`set local transaction_timeout = '10s'`;
      await assertRestrictedLogin(tx);
      // The login has no direct EXECUTE on the public rental RPC; it SETs the reader capability.
      if (mode.readerRole) await tx`set local role mde_rental_reader`;
      return operation(tx);
    });
  } catch (error) {
    throw toRentalError(error, { write: mode.write });
  } finally {
    connection.release();
  }
}

export function createRentalDatabase(sql: SQL): RentalDatabase {
  return {
    async searchRentals(query) {
      return await withTransaction(
        sql,
        { readerRole: true, write: false },
        async (tx) => {
          return await tx<SearchRentalRow[]>`
            select s.id, s.title, s.description, s.neighborhood, s.city, s.bedrooms,
              s.bathrooms::text as bathrooms,
              s.size_sqm::text as size_sqm,
              s.furnished,
              s.price_monthly::text as price_monthly,
              s.currency, s.amenities, s.pet_friendly,
              s.latitude::text as latitude,
              s.longitude::text as longitude,
              s.source_url, s.image_paths,
              to_char(s.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as updated_at
            from mde_private.search_rentals(
              ${query.neighborhoodSlug}::text,
              ${query.maxMonthly}::numeric,
              ${query.currency}::text,
              ${query.minBedrooms}::integer,
              ${query.furnished}::boolean,
              ${query.limit}::integer
            ) s
          `;
        },
      );
    },

    async getRentalDetails(listingId) {
      return await withTransaction(
        sql,
        { readerRole: true, write: false },
        async (tx) => {
          const rows = await tx<SearchRentalRow[]>`
            select s.id, s.title, s.description, s.neighborhood, s.city, s.bedrooms,
              s.bathrooms::text as bathrooms,
              s.size_sqm::text as size_sqm,
              s.furnished,
              s.price_monthly::text as price_monthly,
              s.currency, s.amenities, s.pet_friendly,
              s.latitude::text as latitude,
              s.longitude::text as longitude,
              s.source_url, s.image_paths,
              to_char(s.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as updated_at
            from mde_private.get_rental_details(${listingId}::uuid) s
          `;
          return rows[0] ?? null;
        },
      );
    },

    async requestViewing(query) {
      return await withTransaction(
        sql,
        { readerRole: false, write: true },
        async (tx) => {
          const rows = await tx<{ receipt: unknown }[]>`
            select mde_private.request_viewing(
              ${query.actorToken}::text,
              ${query.listingId}::uuid,
              ${query.scheduledAt}::timestamptz,
              ${query.renterNotes}::text,
              ${query.requestKey}::text
            ) as receipt
          `;
          return rows[0]?.receipt ?? null;
        },
      );
    },

    async listMyViewings(query) {
      return await withTransaction(
        sql,
        { readerRole: false, write: false },
        async (tx) => {
          return await tx<MyViewingRow[]>`
            select v.viewing_id, v.apartment_id,
              to_char(v.scheduled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as scheduled_at,
              v.showing_status, v.lead_status,
              to_char(v.requested_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as requested_at
            from mde_private.list_my_viewings(
              ${query.actorToken}::text,
              ${query.limit}::integer,
              ${query.beforeAt}::timestamptz,
              ${query.beforeId}::uuid
            ) v
          `;
        },
      );
    },

    async close() {
      await sql.close({ timeout: 5 });
    },
  };
}
