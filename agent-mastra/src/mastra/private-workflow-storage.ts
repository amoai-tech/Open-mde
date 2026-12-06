import { MastraCompositeStore } from "@mastra/core/storage";
import { WorkflowsPG } from "@mastra/pg";
import { Pool } from "pg";

// Operational storage is deliberately separate from both Supabase projects and
// OpenBot's native database. Never fall back to DATABASE_URL or memory.
export const WORKFLOW_SCHEMA = "mastra_private";
export const WORKFLOW_TABLES = [
  "mastra_workflow_run_entries",
  "mastra_workflow_run_owners",
  "mastra_workflow_runs",
  "mastra_workflow_snapshot",
] as const;

type Mode = "owner" | "runtime";
type Environment = Record<string, string | undefined>;

export function privateWorkflowPool(env: Environment, mode: Mode): Pool {
  const role = mode === "owner" ? "mde_mastra_owner" : "mde_mastra_runtime";
  const value =
    env[
      mode === "owner"
        ? "MDE_MASTRA_STORAGE_OWNER_URL"
        : "MDE_MASTRA_STORAGE_URL"
    ];
  let url: URL;
  try {
    url = new URL(value ?? "");
    if (
      !["postgres:", "postgresql:"].includes(url.protocol) ||
      url.pathname !== "/mde_mastra" ||
      decodeURIComponent(url.username) !== role ||
      !url.password ||
      !url.hostname ||
      url.search ||
      url.hash
    )
      throw new Error();
  } catch {
    // Do not include the input, URL or database error in a startup message.
    throw new Error("Invalid private Mastra storage connection configuration");
  }
  const pool = new Pool({
    connectionString: value,
    ssl: {
      rejectUnauthorized: true,
      ...(env.MDE_MASTRA_STORAGE_CA ? { ca: env.MDE_MASTRA_STORAGE_CA } : {}),
    },
    max: 4,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
    statement_timeout: 15000,
  });
  // pg emits error for disconnected idle clients; never log connection details.
  pool.on("error", () => {
    console.warn("Private Mastra storage idle connection lost", {
      pool: mode,
      at: new Date().toISOString(),
    });
  });
  return pool;
}

// The pinned server explicitly calls init() on startup in addition to lazy
// initialization. disableInit alone does not stop explicit calls. Keep that
// lifecycle hook validation-only for runtime; only the owner may perform DDL.
class RuntimeWorkflowStore extends MastraCompositeStore {
  constructor(private readonly pool: Pool) {
    super({
      id: "mde-private-workflows",
      disableInit: true,
      domains: {
        workflows: new WorkflowsPG({ pool, schemaName: WORKFLOW_SCHEMA }),
      },
    });
  }
  override async init() {
    await verifyPrivateWorkflowRuntime(this.pool);
  }
  override async close() {
    await this.pool.end();
  }
}

export function composePrivateWorkflowStorage(pool: Pool, mode: Mode) {
  if (mode === "runtime") return new RuntimeWorkflowStore(pool);
  return new MastraCompositeStore({
    id: "mde-private-workflows",
    domains: {
      workflows: new WorkflowsPG({ pool, schemaName: WORKFLOW_SCHEMA }),
    },
  });
}

export async function verifyPrivateWorkflowRuntime(pool: Pool) {
  const {
    rows: [boundary],
  } = await pool.query(`
    select current_database() = 'mde_mastra' as correct_db,
           current_user = 'mde_mastra_runtime' as correct_role,
           not (rolsuper or rolcreatedb or rolcreaterole or rolbypassrls or rolreplication) as restricted_role,
           not has_database_privilege(current_user, current_database(), 'CREATE') as no_database_create,
           not has_database_privilege(current_user, current_database(), 'TEMP') as no_database_temp,
           not exists(select 1 from pg_auth_members where member=(select oid from pg_roles where rolname=current_user)) as no_role_memberships,
           has_schema_privilege(current_user, 'mastra_private', 'USAGE') as schema_usage,
           not has_schema_privilege(current_user, 'mastra_private', 'CREATE') as no_schema_create,
           not has_schema_privilege(current_user, 'public', 'CREATE') as no_public_create,
           not has_schema_privilege(current_user, 'public', 'USAGE') as no_public_usage,
           not exists(select 1 from pg_namespace where nspname not in ('information_schema','mastra_private') and nspname not like 'pg_%' and has_schema_privilege(current_user,oid,'USAGE')) as no_other_schema_usage,
           coalesce((select ssl from pg_stat_ssl where pid=pg_backend_pid()), false) as tls
    from pg_roles where rolname=current_user
  `);
  if (!boundary || Object.values(boundary).some((value) => value !== true)) {
    throw new Error("Private Mastra storage runtime boundary rejected");
  }
  const { rows } = await pool.query(`select c.relname as name,
    has_table_privilege(current_user,c.oid,'SELECT') and
    has_table_privilege(current_user,c.oid,'INSERT') and
    has_table_privilege(current_user,c.oid,'UPDATE') and
    has_table_privilege(current_user,c.oid,'DELETE') as writable,
    pg_has_role(current_user,c.relowner,'MEMBER') as owns_table,
    pg_get_userbyid(c.relowner)='mde_mastra_owner' as correct_owner
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='mastra_private' and c.relkind in ('r','p') order by c.relname`);
  if (
    rows.length !== WORKFLOW_TABLES.length ||
    rows.some(
      (row, index) =>
        row.name !== WORKFLOW_TABLES[index] ||
        !row.writable ||
        row.owns_table ||
        !row.correct_owner,
    )
  ) {
    throw new Error("Private Mastra storage schema or privileges rejected");
  }
}

export async function verifyPrivateWorkflowOwner(pool: Pool) {
  const {
    rows: [boundary],
  } = await pool.query(`
    select current_database()='mde_mastra' as correct_db,
           current_user='mde_mastra_owner' as correct_role,
           not (rolsuper or rolcreatedb or rolcreaterole or rolbypassrls or rolreplication) as restricted_role,
           exists(select 1 from pg_namespace where nspname='mastra_private' and nspowner=(select oid from pg_roles where rolname=current_user)) as owns_schema,
           coalesce((select ssl from pg_stat_ssl where pid=pg_backend_pid()), false) as tls
    from pg_roles where rolname=current_user
  `);
  if (!boundary || Object.values(boundary).some((value) => value !== true)) {
    throw new Error("Private Mastra storage initialization boundary rejected");
  }
}

// A shared service token is not a customer actor. Allow only the ordinary
// native agent contract; new or encoded paths and all checkpoint/resume routes
// fail closed until an actor-aware caller is available. URL.pathname preserves
// percent-encoded path characters; do not decode aliases into allowed routes.
// This is a private server-to-server API, not a browser CORS endpoint.
// Only GET and POST are needed by the native contract; all other methods deny.
export function isPrivateWorkflowRoute(
  pathname: string,
  method: string,
): boolean {
  if (method === "GET") {
    return !(
      pathname === "/health" ||
      pathname === "/api/agents" ||
      /^\/api\/agents\/(?:openbot|ask-mde)$/.test(pathname) ||
      /^\/(?:openbot|ask-mde)\/capabilities$/.test(pathname)
    );
  }
  if (method === "POST") {
    return !/^\/api\/agents\/(?:openbot|ask-mde)\/(?:stream|generate)$/.test(
      pathname,
    );
  }
  return true;
}

export async function openPrivateWorkflowStorage(
  env: Environment = process.env,
) {
  // Off by default. Never enable simply because a connection URL exists.
  if (env.MDE_MASTRA_STORAGE_ENABLED !== "true") return undefined;
  const pool = privateWorkflowPool(env, "runtime");
  try {
    await verifyPrivateWorkflowRuntime(pool);
    return { storage: composePrivateWorkflowStorage(pool, "runtime"), pool };
  } catch {
    await pool.end();
    throw new Error("Private Mastra workflow storage is unavailable or unsafe");
  }
}
