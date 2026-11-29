// Server-only, read-only MDE Data API adapter. No service-role or database URL.
// The verified actor's Supabase token remains the authorization boundary.
// SAN-1719 supplies that token; SAN-1742 consumes this interface in Mastra.
export type DataConfig = { url: string; publishableKey: string };
export type SearchInput = {
  text?: string;
  neighborhood?: string;
  limit?: number;
  // Produced by the trusted server embedding provider, never by the model.
  embedding?: readonly number[];
};
type Row = Record<string, unknown> & { id: string };
export type Rental = {
  id: string;
  title: string | null;
  neighborhood: string | null;
  price_monthly: number | null;
  price_daily: number | null;
  currency: string | null;
  bedrooms: number | null;
  furnished: boolean | null;
  latitude: number | null;
  longitude: number | null;
  source_url: string | null;
};
export type Event = {
  id: string;
  name: string | null;
  city: string | null;
  event_start_time: string | null;
  ticket_price_min: number | null;
  currency: string | null;
  latitude: number | null;
  longitude: number | null;
};
export type SearchResult<T> = {
  source: "supabase";
  strategy: "hybrid" | "structured";
  rows: T[];
};
export class MdeDataError extends Error {
  constructor(
    readonly code:
      | "configuration"
      | "unauthorized"
      | "invalid_input"
      | "unavailable",
  ) {
    super(`MDE data: ${code}`);
  }
}
const fail = (code: MdeDataError["code"]): never => {
  throw new MdeDataError(code);
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function claims(jwt: string): Record<string, unknown> {
  try {
    const parts = jwt.split(".");
    if (parts.length !== 3) return {};
    const value: unknown = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8"),
    );
    return typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}
function base(config: DataConfig): URL {
  try {
    const url = new URL(config.url);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      fail("configuration");
    const key = config.publishableKey;
    if (!key.startsWith("sb_publishable_") && claims(key).role !== "anon")
      fail("configuration");
    return url;
  } catch {
    return fail("configuration");
  }
}
const string = (value: unknown): string | null =>
  typeof value === "string" ? value : null;
const number = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
function rows(value: unknown): Row[] {
  if (
    !Array.isArray(value) ||
    !value.every(
      (row) =>
        row &&
        typeof row === "object" &&
        typeof row.id === "string" &&
        uuid.test(row.id),
    )
  )
    return fail("unavailable");
  return value as Row[];
}
function rental(r: Row): Rental {
  return {
    id: r.id,
    title: string(r.title),
    neighborhood: string(r.neighborhood),
    price_monthly: number(r.price_monthly),
    price_daily: number(r.price_daily),
    currency: string(r.currency),
    bedrooms: number(r.bedrooms),
    furnished: typeof r.furnished === "boolean" ? r.furnished : null,
    latitude: number(r.latitude),
    longitude: number(r.longitude),
    source_url: string(r.source_url),
  };
}
function event(r: Row): Event {
  return {
    id: r.id,
    name: string(r.name),
    city: string(r.city),
    event_start_time: string(r.event_start_time),
    ticket_price_min: number(r.ticket_price_min),
    currency: string(r.currency),
    latitude: number(r.latitude),
    longitude: number(r.longitude),
  };
}
const columns = {
  apartments:
    "id,title,neighborhood,price_monthly,price_daily,currency,bedrooms,furnished,latitude,longitude,source_url",
  events:
    "id,name,city,event_start_time,ticket_price_min,currency,latitude,longitude",
} as const;
type Table = keyof typeof columns;
function input(table: Table, q: SearchInput) {
  if (!q || typeof q !== "object" || Array.isArray(q))
    return fail("invalid_input");
  if (
    (q.text !== undefined && typeof q.text !== "string") ||
    (q.neighborhood !== undefined && typeof q.neighborhood !== "string") ||
    (q.limit !== undefined && typeof q.limit !== "number")
  )
    return fail("invalid_input");
  const text = q.text?.trim() ?? "";
  const neighborhood = q.neighborhood?.trim() ?? "";
  const limit = q.limit ?? 8;
  const vector = q.embedding;
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    text.length > 300 ||
    neighborhood.length > 100 ||
    (table === "events" && neighborhood) ||
    (vector !== undefined &&
      (!text ||
        !Array.isArray(vector) ||
        vector.length !== 768 ||
        !Array.from(vector).every(Number.isFinite) ||
        !vector.some((value) => value !== 0)))
  )
    return fail("invalid_input");
  // Exact neighborhood predicate; never interpolate into PostgREST OR syntax.
  return { text, neighborhood, limit, vector };
}
/**
 * Validate through Supabase Auth before constructing a scoped reader. Decoding a
 * JWT below is only a rejection check; it never establishes identity.
 * No generic table, RPC or URL is exposed to the caller.
 */
export async function createMdeReader(
  config: DataConfig,
  accessToken: string,
  transport: typeof fetch = fetch,
) {
  const url = base(config);
  const token = claims(accessToken);
  if (
    token.role !== "authenticated" ||
    typeof token.sub !== "string" ||
    !uuid.test(token.sub)
  )
    fail("unauthorized");
  const headers = {
    apikey: config.publishableKey,
    Authorization: `Bearer ${accessToken}`,
  };
  async function request(
    path: string,
    params?: URLSearchParams,
    body?: Record<string, unknown>,
  ): Promise<unknown> {
    const target = new URL(path, url);
    if (params) target.search = params.toString();
    try {
      const response = await transport(target, {
        method: body ? "POST" : "GET",
        headers: {
          ...headers,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      if (response.status === 401 || response.status === 403)
        fail("unauthorized");
      if (!response.ok) fail("unavailable");
      return await response.json();
    } catch (error) {
      if (error instanceof MdeDataError) throw error;
      return fail("unavailable");
    }
  }
  const user = await request("/auth/v1/user");
  if (
    !user ||
    typeof user !== "object" ||
    !("id" in user) ||
    user.id !== token.sub
  )
    fail("unauthorized");
  async function search(
    table: Table,
    q: SearchInput,
  ): Promise<SearchResult<Row>> {
    const { text, neighborhood, limit, vector } = input(table, q);
    const params = new URLSearchParams({
      select: columns[table],
      limit: String(limit),
      // Stable first-page fallback, not relevance-ranked.
      order: "id.asc",
    });
    if (table === "apartments" && neighborhood)
      params.set("neighborhood", `eq.${neighborhood}`);
    const structured = async (): Promise<SearchResult<Row>> => {
      if (text) params.set("fts_content", `wfts(spanish).${text}`);
      return {
        source: "supabase",
        strategy: "structured",
        rows: rows(await request(`/rest/v1/${table}`, params)),
      };
    };
    if (vector === undefined) return structured();
    let reason: "no_hits" | "unavailable" = "no_hits";
    try {
      const rpc =
        table === "apartments"
          ? "mde_hybrid_search_listings"
          : "mde_hybrid_search_events";
      // The canonical business DB ranks and projects in one STABLE statement.
      // PostgREST ordering is explicit even when the RPC is wrapped by the API.
      const ranked = rows(
        await request(
          `/rest/v1/rpc/${rpc}`,
          new URLSearchParams({ order: "similarity.desc,id.asc" }),
          {
            query_text: text,
            query_embedding: JSON.stringify(vector),
            match_count: limit,
            ...(table === "apartments"
              ? { query_neighborhood: neighborhood || null }
              : {}),
          },
        ),
      );
      if (ranked.length)
        return {
          source: "supabase",
          strategy: "hybrid",
          rows: ranked.slice(0, limit),
        };
    } catch (error) {
      // Permission denial is not an embedding failure and must never be bypassed.
      if (!(error instanceof MdeDataError) || error.code !== "unavailable")
        throw error;
      reason = "unavailable";
    }
    // Bounded low-cardinality signal only: never log query text, token, IDs,
    // embedding values or raw provider errors.
    console.warn("MDE data: hybrid fallback", { table, reason });
    return structured();
  }
  return {
    actorId: token.sub,
    async rentals(q: SearchInput = {}): Promise<SearchResult<Rental>> {
      const result = await search("apartments", q);
      return { ...result, rows: result.rows.map(rental) };
    },
    async events(
      q: Omit<SearchInput, "neighborhood"> = {},
    ): Promise<SearchResult<Event>> {
      const result = await search("events", q);
      return { ...result, rows: result.rows.map(event) };
    },
  };
}
