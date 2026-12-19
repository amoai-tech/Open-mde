/**
 * Restricted, server-only MDE rental reads plus the verified-actor viewing calls.
 *
 * Viewing calls take a short-lived signed actor token that SQL verifies; this module never signs,
 * never accepts a bare customer id and never reads a viewing table directly.
 */
import { SQL } from "bun";

export const BUSINESS_DATABASE_URL_VARIABLE = "MDE_BUSINESS_DATABASE_URL";
export const BUSINESS_DATABASE_CA_VARIABLE = "MDE_BUSINESS_CA_PEM";
/** The separate resolver login: it can only look up a profile id, never request or read viewings. */
export const ACTOR_RESOLVER_DATABASE_URL_VARIABLE =
  "MDE_ACTOR_RESOLVER_DATABASE_URL";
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

export function actorResolverDatabaseConfig(
  env: Record<string, string | undefined>,
): BusinessDatabaseConfig {
  return restrictedDatabaseConfig(
    env,
    ACTOR_RESOLVER_DATABASE_URL_VARIABLE,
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
    database: "postgres",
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
  | "INVALID_RESPONSE"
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
  INVALID_RESPONSE:
    "The viewing receipt could not be verified. Check your viewing history.",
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
  "57P02",
  "ECONNREFUSED",
  "ECONNRESET",
  "ENETUNREACH",
  "EHOSTUNREACH",
  "ETIMEDOUT",
  "EPIPE",
  "ENOTFOUND",
]);

/** Distinguish connection loss from a query failure. Admission errors (08001,
 * 08004, 57P03, 53300) do not prove an existing pool is dead. Keep its bound
 * rather than opening replacement pools during database saturation. */
function isConnectionLoss(state: string): boolean {
  return (
    CONNECTION_STATES.has(state) || state.startsWith("ERR_POSTGRES_CONNECTION_")
  );
}

/** A fixed diagnostic. It names the category and never the SQL, DSN, password or row. */
function reportFailure(code: RentalErrorCode): void {
  console.error("MDE rental operation failed", code);
}

/** Map driver errors to a fixed, safe read-only error. */
export function toRentalError(error: unknown): RentalError {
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
      return new RentalError("UNAVAILABLE", true);
    }
    switch (state) {
      case "28000":
        return new RentalError("UNAUTHENTICATED");
      case "22023":
        return new RentalError("INVALID_INPUT");
      case "P0002":
        return new RentalError("NOT_FOUND");
      // Neither read RPC performs a viewing write. P0001 is a generic
      // PL/pgSQL exception and 23505 a uniqueness violation; neither proves
      // a viewing-key conflict here. Leave both to the safe UNAVAILABLE fallback.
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
  // An unrecognised failure is not an empty result.
  const fallback = "UNAVAILABLE";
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

export type SearchRentalsQuery = {
  neighborhoodSlug: string | null;
  maxMonthly: number | null;
  currency: string;
  minBedrooms: number | null;
  furnished: boolean | null;
  limit: number;
};

export interface RentalDatabase {
  searchRentals(query: SearchRentalsQuery): Promise<SearchRentalRow[]>;
  getRentalDetails(listingId: string): Promise<SearchRentalRow | null>;
  close(): Promise<void>;
}

/** What `mde_private.request_viewing` takes. `scheduledAt` is already a normalized UTC instant. */
export type RequestViewingCall = {
  actorToken: string;
  listingId: string;
  scheduledAt: string;
  notes: string | null;
  requestKey: string;
};

/** The persisted receipt, as the one atomic RPC returns it. */
export type ViewingReceiptRow = {
  lead_id: string;
  showing_id: string;
  apartment_id: string;
  scheduled_at: string;
  status: string;
  idempotent_replay: boolean;
};

export type ListMyViewingsCall = {
  actorToken: string;
  limit: number;
  /** Keyset cursor from the previous page's last row; both fields or neither. */
  before: { at: string; id: string } | null;
};

/** One row of `mde_private.list_my_viewings`, timestamps as UTC text at microsecond precision. */
export type ViewingRow = {
  viewing_id: string;
  apartment_id: string;
  scheduled_at: string;
  showing_status: string;
  lead_status: string;
  requested_at: string;
};

export interface ViewingDatabase {
  requestViewing(call: RequestViewingCall): Promise<ViewingReceiptRow>;
  listMyViewings(call: ListMyViewingsCall): Promise<ViewingRow[]>;
  close(): Promise<void>;
}

/** Looks up the one stable profile id for a verified native identity. */
export interface ActorResolver {
  resolveProfileActor(actorId: string): Promise<string | null>;
  close(): Promise<void>;
}

function readerColumnAudit(tx: SQL) {
  return tx`
    not exists (
        select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
        join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
        where n.nspname in ('public','mde_private') and c.relkind in ('r','p','v','m','f')
          and (
            has_column_privilege(r.oid,c.oid,a.attnum,'INSERT,UPDATE,REFERENCES,SELECT WITH GRANT OPTION')
            or (has_column_privilege(r.oid,c.oid,a.attnum,'SELECT') and not (
              n.nspname = 'public' and (
                (c.relname = 'apartments' and a.attname in ('id','title','description','neighborhood_id','bedrooms','bathrooms','size_sqm','furnished','price_monthly','currency','amenities','pet_friendly','latitude','longitude','source_url','updated_at'))
                or (c.relname = 'neighborhoods' and a.attname in ('id','name','city','slug'))
                or (c.relname = 'rental_listing_images' and a.attname in ('id','listing_id','sort_order','storage_path'))
              )
            ))
          )
      )
  `;
}

// PostgreSQL 17 catalog contract (membership set/inherit/admin options and MAINTAIN).
// Keep this per transaction so a grant revoked or added after pool creation is detected.
// Hosted 17.12 named-role audit and disposable PG 17.11 restricted-login tests cover it.
// A lightweight current_user check alone cannot detect changed effective privileges.
function restrictedLoginAudit(tx: SQL) {
  return tx<{ allowed: boolean }[]>`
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
      and l.rolcanlogin and not (l.rolinherit or l.rolsuper or l.rolbypassrls or l.rolcreaterole or l.rolcreatedb or l.rolreplication) and not (r.rolcanlogin or r.rolinherit or r.rolsuper or r.rolbypassrls or r.rolcreaterole or r.rolcreatedb or r.rolreplication)
      and (select count(*) from pg_auth_members m where m.member = l.oid) = 1
      and exists (select 1 from pg_auth_members m where m.member = l.oid and m.roleid = r.oid and m.set_option and not m.inherit_option and not m.admin_option)
      and not exists (select 1 from pg_auth_members m where m.member = r.oid)
      and has_schema_privilege(l.oid, 'mde_private', 'USAGE')
      and has_schema_privilege(r.oid, 'mde_private', 'USAGE')
      and has_schema_privilege(r.oid, 'public', 'USAGE')
      and (select count(*) from permitted p where p.login_rpc
        and has_function_privilege(l.oid,p.oid,'EXECUTE')) = 2
      and (select count(*) from permitted p where p.reader_rpc
        and has_function_privilege(r.oid,p.oid,'EXECUTE')) = 2
      -- Effective privileges include PUBLIC. Reject unexpected executable functions
      -- deliberately; review grants at the canonical migration owner, never ignore them.
      and not exists (select 1 from permitted p where
        (has_function_privilege(l.oid,p.oid,'EXECUTE') and not p.login_rpc)
        or (has_function_privilege(r.oid,p.oid,'EXECUTE') and not p.reader_rpc) or has_function_privilege(l.oid,p.oid,'EXECUTE WITH GRANT OPTION') or has_function_privilege(r.oid,p.oid,'EXECUTE WITH GRANT OPTION'))
      and not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname in ('public','mde_private') and c.relkind in ('r','p','v','m','f')
        and (has_any_column_privilege(l.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES') or has_table_privilege(l.oid,c.oid,'DELETE,TRUNCATE,TRIGGER,MAINTAIN')))
      and ${readerColumnAudit(tx)}
      and not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname in ('public','mde_private') and c.relkind in ('r','p','v','m','f')
        and has_table_privilege(r.oid,c.oid,'DELETE,TRUNCATE,TRIGGER,MAINTAIN'))
      and not exists (select 1 from pg_namespace n where n.nspname in ('public','mde_private')
        and (has_schema_privilege(l.oid,n.oid,'CREATE') or has_schema_privilege(r.oid,n.oid,'CREATE')))
      as allowed
    from pg_roles l cross join pg_roles r
    where l.rolname=session_user and r.rolname='mde_rental_reader'
  `;
}

async function assertRestrictedLogin(tx: SQL): Promise<void> {
  const [login] = await restrictedLoginAudit(tx);
  if (!login?.allowed) {
    // Fail closed with a distinct category: a wrong login or role is a deployment fault, not an
    // outage, and the fixed diagnostic says so without naming the role or the memberships.
    reportFailure("CONFIGURATION");
    throw new RentalError("CONFIGURATION");
  }
}

type TransactionOptions = {
  readOnly: boolean;
  /** True: SET the reader capability. False: the login itself holds EXECUTE on the RPC. */
  reader: boolean;
  mapError: (error: unknown) => RentalError;
};
const READER: TransactionOptions = {
  readOnly: true,
  reader: true,
  mapError: toRentalError,
};

async function withTransaction<T>(
  sql: SQL,
  operation: (tx: SQL) => Promise<T>,
  options: TransactionOptions = READER,
): Promise<T> {
  let connection: Awaited<ReturnType<SQL["reserve"]>>;
  try {
    // Abort a queued reservation rather than waiting behind a saturated pool.
    connection = await sql.reserve({ signal: AbortSignal.timeout(5_000) });
  } catch (error) {
    // Nothing was sent yet, so this can never be an unknown write outcome.
    throw toRentalError(error);
  }
  try {
    return await connection.begin(async (tx) => {
      if (options.readOnly) await tx`set transaction read only`;
      await tx`set local statement_timeout = '5s'`;
      await tx`set local lock_timeout = '2s'`;
      await tx`set local transaction_timeout = '10s'`;
      await assertRestrictedLogin(tx);
      // The reader capability is SET; the viewing RPCs are executed by the login itself.
      if (options.reader) await tx`set local role mde_rental_reader`;
      return operation(tx);
    });
  } catch (error) {
    throw options.mapError(error);
  } finally {
    connection.release();
  }
}

/** Bun sends COMMIT only after the transaction callback returns a validated receipt. */
function toViewingWriteError(error: unknown, committing: boolean): RentalError {
  if (error instanceof RentalError) return error;
  const state = sqlState(error);
  const message =
    typeof error === "object" && error !== null && "message" in error
      ? String((error as { message: unknown }).message)
      : "";
  // P0001 is generic PL/pgSQL; only this exact function message is a key conflict.
  if (
    state === "P0001" &&
    message.includes("Request key reused for a different viewing")
  ) {
    return new RentalError("CONFLICT");
  }
  const mapped = toRentalError(error);
  if (!committing) return mapped;
  const rolledBack =
    state !== undefined &&
    /^[0-9A-Z]{5}$/.test(state) &&
    !isConnectionLoss(state);
  return rolledBack
    ? mapped
    : new RentalError("OUTCOME_UNKNOWN", mapped.connectionLost);
}

export function createRentalDatabase(sql: SQL): RentalDatabase {
  return {
    async searchRentals(query) {
      return await withTransaction(sql, async (tx) => {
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
      });
    },

    async getRentalDetails(listingId) {
      return await withTransaction(sql, async (tx) => {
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
      });
    },

    async close() {
      await sql.close({ timeout: 5 });
    },
  };
}

const VIEWING_COLUMNS = (tx: SQL) => tx`
  v.viewing_id, v.apartment_id,
  to_char(v.scheduled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as scheduled_at,
  v.showing_status, v.lead_status,
  to_char(v.requested_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as requested_at`;

const GUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
// PostgreSQL jsonb timestamps include an offset. Never silently truncate nonzero microseconds.
const RECEIPT_TIME =
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3}0{0,3})?(?:Z|[+-]\d\d:\d\d)$/;

function decodeReceipt(
  value: unknown,
  call: RequestViewingCall,
): ViewingReceiptRow {
  let receipt = value;
  if (typeof receipt === "string") {
    try {
      receipt = JSON.parse(receipt);
    } catch {
      throw new RentalError("INVALID_RESPONSE");
    }
  }
  if (!receipt || typeof receipt !== "object" || Array.isArray(receipt)) {
    throw new RentalError("INVALID_RESPONSE");
  }
  const {
    lead_id,
    showing_id,
    apartment_id,
    scheduled_at,
    status,
    idempotent_replay,
  } = receipt as Record<string, unknown>;
  if (
    typeof lead_id !== "string" ||
    !GUID.test(lead_id) ||
    typeof showing_id !== "string" ||
    !GUID.test(showing_id) ||
    typeof apartment_id !== "string" ||
    !GUID.test(apartment_id) ||
    apartment_id !== call.listingId.toLowerCase() ||
    typeof scheduled_at !== "string" ||
    !RECEIPT_TIME.test(scheduled_at) ||
    Date.parse(scheduled_at) !== Date.parse(call.scheduledAt) ||
    status !== "requested" ||
    typeof idempotent_replay !== "boolean"
  ) {
    throw new RentalError("INVALID_RESPONSE");
  }
  return {
    lead_id,
    showing_id,
    apartment_id,
    scheduled_at,
    status,
    idempotent_replay,
  };
}

/** The verified-actor viewing calls. Parameterized RPC only; the token is the only identity. */
export function createViewingDatabase(sql: SQL): ViewingDatabase {
  return {
    async requestViewing(call) {
      let committing = false;
      return await withTransaction(
        sql,
        async (tx) => {
          const [row] = await tx<{ receipt: unknown }[]>`
            select mde_private.request_viewing(
              ${call.actorToken}::text,
              ${call.listingId}::uuid,
              ${call.scheduledAt}::timestamptz,
              ${call.notes}::text,
              ${call.requestKey}::text
            ) as receipt`;
          const receipt = decodeReceipt(row?.receipt, call);
          committing = true;
          return receipt;
        },
        {
          readOnly: false,
          reader: false,
          mapError: (error) => toViewingWriteError(error, committing),
        },
      );
    },

    async listMyViewings(call) {
      const { before } = call;
      const at = before?.at;
      const id = before?.id;
      if (
        before !== null &&
        (typeof at !== "string" ||
          !Number.isFinite(Date.parse(at)) ||
          typeof id !== "string" ||
          !GUID.test(id))
      ) {
        throw new RentalError("INVALID_INPUT");
      }
      return await withTransaction(
        sql,
        (tx) => tx<ViewingRow[]>`
          select ${VIEWING_COLUMNS(tx)}
          from mde_private.list_my_viewings(
            ${call.actorToken}::text,
            ${call.limit}::integer,
            ${at ?? null}::timestamptz,
            ${id ?? null}::uuid
          ) v`,
        { readOnly: true, reader: false, mapError: toRentalError },
      );
    },

    async close() {
      await sql.close({ timeout: 5 });
    },
  };
}

/** The resolver login SETs the resolver capability, the only role that may execute the lookup. */
export function createActorResolver(sql: SQL): ActorResolver {
  return {
    async resolveProfileActor(actorId) {
      let connection: Awaited<ReturnType<SQL["reserve"]>>;
      try {
        connection = await sql.reserve({ signal: AbortSignal.timeout(5_000) });
      } catch (error) {
        throw toRentalError(error);
      }
      try {
        return await connection.begin(async (tx) => {
          await tx`set transaction read only`;
          await tx`set local statement_timeout = '5s'`;
          await tx`set local lock_timeout = '2s'`;
          await tx`set local transaction_timeout = '10s'`;
          // The login is the only member, with SET only; the capability may look up one profile
          // and nothing else. Drift fails closed as CONFIGURATION, not as a denial.
          // Functions are found by catalog OID: a qualified name needs schema USAGE the login lacks.
          const [login] = await tx<{ ok: boolean }[]>`
            with fn as (
              select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'mde_private'
                and p.proname in ('resolve_profile_actor', 'request_viewing', 'list_my_viewings')
            )
            select session_user = 'mde_actor_resolver_login' and current_user = session_user
              and l.rolcanlogin and not (l.rolinherit or l.rolsuper or l.rolbypassrls or l.rolcreaterole or l.rolcreatedb or l.rolreplication)
              and not (r.rolcanlogin or r.rolinherit or r.rolsuper or r.rolbypassrls or r.rolcreaterole or r.rolcreatedb or r.rolreplication)
              and exists (select 1 from pg_auth_members m where m.member = l.oid and m.roleid = r.oid and m.set_option and not m.inherit_option and not m.admin_option)
              and (select count(*) from pg_auth_members m where m.member = l.oid) = 1
              and has_schema_privilege(r.oid, 'mde_private', 'USAGE')
              and (select count(*) from fn where fn.proname = 'resolve_profile_actor' and has_function_privilege(r.oid, fn.oid, 'EXECUTE')) = 1
              and not exists (select 1 from fn where fn.proname <> 'resolve_profile_actor' and has_function_privilege(r.oid, fn.oid, 'EXECUTE'))
              and not exists (select 1 from fn where has_function_privilege(l.oid, fn.oid, 'EXECUTE'))
              and not has_schema_privilege(l.oid, 'mde_private', 'CREATE')
              and not has_schema_privilege(r.oid, 'mde_private', 'CREATE') as ok
            from pg_roles l cross join pg_roles r
            where l.rolname = session_user and r.rolname = 'mde_actor_resolver'`;
          if (!login?.ok) {
            reportFailure("CONFIGURATION");
            throw new RentalError("CONFIGURATION");
          }
          await tx`set local role mde_actor_resolver`;
          const [row] = await tx<{ id: string | null }[]>`
            select mde_private.resolve_profile_actor(${actorId}::text) as id`;
          return row?.id ?? null;
        });
      } catch (error) {
        throw toRentalError(error);
      } finally {
        connection.release();
      }
    },

    async close() {
      await sql.close({ timeout: 5 });
    },
  };
}
