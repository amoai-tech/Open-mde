import { MastraCompositeStore } from "@mastra/core/storage";
import { WorkflowsPG } from "@mastra/pg";
import { Pool } from "pg";

// Keep the dedicated database default. The explicitly selected new MDE
// Supabase target shares a database, not privileges or the Data API.
export const WORKFLOW_SCHEMA = "mastra_private";
export const WORKFLOW_TABLES = [
  "mastra_workflow_run_entries",
  "mastra_workflow_run_owners",
  "mastra_workflow_runs",
  "mastra_workflow_snapshot",
] as const;

class StorageUpgradeRequired extends Error {
  constructor() {
    super("Private Mastra storage requires owner initialization");
  }
}

// Review this adapter-specific contract whenever @mastra/pg changes.
export const WORKFLOW_SCHEMA_ADAPTER_VERSION = "1.40.1";

type Mode = "owner" | "runtime";
type Environment = Record<string, string | undefined>;
export type StorageTarget = "dedicated" | "supabase";

// The one reviewed Supabase project this runtime may ever connect to. This is
// an allowlist, not deployment configuration: switching projects (including a
// staging copy) needs the same security and migration review that approved this
// one. Do not turn it into an environment variable.
export const APPROVED_SUPABASE_PROJECT = "gczueoawsjyockieqqqg";

export function privateWorkflowTarget(env: Environment): StorageTarget {
  const target = env.MDE_MASTRA_STORAGE_TARGET ?? "dedicated";
  if (target !== "dedicated" && target !== "supabase") {
    throw new Error("Invalid private Mastra storage target");
  }
  return target;
}

// A postgres URL with no explicit port means 5432. Only the direct writer and
// session pooler port is approved; transaction mode (6543) must be rejected.
function isApprovedSupabasePort(port: string): boolean {
  return port === "" || port === "5432";
}

function validTarget(url: URL, role: string, target: StorageTarget): boolean {
  const username = decodeURIComponent(url.username);
  if (target === "dedicated") {
    return url.pathname === "/mde_mastra" && username === role;
  }
  // Only the explicitly approved new MDE project. Do not accept legacy hosts,
  // a different pooler tenant, transaction mode, or the platform admin role.
  if (url.pathname !== "/postgres" || !isApprovedSupabasePort(url.port)) {
    return false;
  }
  return (
    (url.hostname === `db.${APPROVED_SUPABASE_PROJECT}.supabase.co` &&
      username === role) ||
    (/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname) &&
      username === `${role}.${APPROVED_SUPABASE_PROJECT}`)
  );
}

export function privateWorkflowPool(env: Environment, mode: Mode): Pool {
  const target = privateWorkflowTarget(env);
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
      !validTarget(url, role, target) ||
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
  // PGPORT is a process-wide default. Pin the port in the connection string so
  // an omitted port cannot be redirected to the transaction pooler (6543).
  if (!url.port) url.port = "5432";
  const pool = new Pool({
    connectionString: url.toString(),
    ssl: {
      rejectUnauthorized: true,
      ...(env.MDE_MASTRA_STORAGE_CA ? { ca: env.MDE_MASTRA_STORAGE_CA } : {}),
    },
    max: 4,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
    statement_timeout: 15000,
    // A silently dead socket must not hold one of the claim pool's four clients past its deadline.
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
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
export class RuntimeWorkflowStore extends MastraCompositeStore {
  private readonly pool: Pool;
  private readonly target: StorageTarget;
  private closing: Promise<void> | undefined;
  private readonly closeHooks: Array<() => void | Promise<void>> = [];

  constructor(pool: Pool, target: StorageTarget) {
    super({
      id: "mde-private-workflows",
      disableInit: true,
      domains: {
        workflows: new WorkflowsPG({ pool, schemaName: WORKFLOW_SCHEMA }),
      },
    });
    this.pool = pool;
    this.target = target;
  }
  override async init() {
    await verifyPrivateWorkflowRuntime(this.pool, this.target);
  }
  /** Register one owner cleanup step, run in order by Mastra's shutdown before the pool closes. */
  onClose(hook: () => void | Promise<void>): void {
    if (this.closing)
      throw new Error("Private Mastra storage is already closing");
    this.closeHooks.push(hook);
  }
  override async close() {
    if (!this.closing) {
      this.closing = (async () => {
        for (const hook of this.closeHooks.splice(0)) {
          try {
            await hook();
          } catch {
            console.warn("Private Mastra storage shutdown hook failed");
          }
        }
        await this.pool.end();
      })();
    }
    await this.closing;
  }
}

/* eslint-disable no-unused-vars -- overload signatures name their public parameters but have no body to reference them */
export function composePrivateWorkflowStorage(
  pool: Pool,
  mode: "runtime",
  target?: StorageTarget,
): RuntimeWorkflowStore;
export function composePrivateWorkflowStorage(
  pool: Pool,
  mode: "owner",
  target?: StorageTarget,
): MastraCompositeStore;
/* eslint-enable no-unused-vars */
export function composePrivateWorkflowStorage(
  pool: Pool,
  mode: Mode,
  target: StorageTarget = "dedicated",
) {
  if (mode === "runtime") return new RuntimeWorkflowStore(pool, target);
  return new MastraCompositeStore({
    id: "mde-private-workflows",
    domains: {
      workflows: new WorkflowsPG({ pool, schemaName: WORKFLOW_SCHEMA }),
    },
  });
}

// A shared Supabase database inherits PUBLIC USAGE on public and TEMP on the
// database. They cannot be revoked for only one role. Allow these two defaults
// only in the explicit Supabase profile and check the effective object ACLs.
async function verifySharedBoundary(pool: Pool) {
  const {
    rows: [boundary],
  } = await pool.query(`
    select not has_database_privilege(current_user,current_database(),'CREATE') as no_database_create,
      current_setting('search_path') = 'pg_catalog, mastra_private, pg_temp' as safe_search_path,
      exists(select 1 from pg_namespace where nspname='mastra_private'
        and pg_get_userbyid(nspowner)='mde_mastra_owner') as correct_schema_owner,
      exists(select 1 from pg_roles where rolname=current_user and not rolinherit) as no_role_inheritance,
      not exists(select 1 from pg_namespace n
        where n.nspname not in ('information_schema','mastra_private')
          and left(n.nspname,3) <> 'pg_'
          and (has_schema_privilege(current_user,n.oid,'CREATE')
            or (n.nspname <> 'public' and has_schema_privilege(current_user,n.oid,'USAGE')))) as no_other_schema_access,
      not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname not in ('information_schema','mastra_private') and left(n.nspname,3) <> 'pg_'
          and has_schema_privilege(current_user,n.oid,'USAGE')
          and case when c.relkind='S' then has_sequence_privilege(current_user,c.oid,'USAGE,SELECT,UPDATE')
            when c.relkind in ('r','p','v','m','f') then
              has_table_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
              or has_any_column_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
              or case when current_setting('server_version_num')::int >= 170000
                then has_table_privilege(current_user,c.oid,'MAINTAIN') else false end
            else false end) as no_other_relation_access,
      not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        where n.nspname not in ('information_schema','mastra_private') and left(n.nspname,3) <> 'pg_'
          and has_schema_privilege(current_user,n.oid,'USAGE')
          and has_function_privilege(current_user,p.oid,'EXECUTE')) as no_other_routine_access,
      not exists(select 1 from pg_auth_members m
        join pg_roles granted on granted.oid=m.roleid join pg_roles member on member.oid=m.member
        where granted.rolname in ('mde_mastra_owner','mde_mastra_runtime')
          and member.rolname not in ('postgres','supabase_admin')) as no_untrusted_members,
      not exists(select 1 from pg_roles r where r.rolname in ('anon','authenticated','service_role')
        and (has_schema_privilege(r.oid,'mastra_private','USAGE,CREATE')
          or pg_has_role(r.oid,'mde_mastra_owner','MEMBER')
          or pg_has_role(r.oid,'mde_mastra_runtime','MEMBER'))) as no_api_role_access
  `);
  if (!boundary || Object.values(boundary).some((value) => value !== true)) {
    throw new Error("Private Mastra shared database boundary rejected");
  }
}

async function verifyRuntimeRole(pool: Pool, database: string) {
  const {
    rows: [boundary],
  } = await pool.query(
    `
    select current_database() = $1 as correct_db,
           current_user = 'mde_mastra_runtime' as correct_role,
           not (rolsuper or rolcreatedb or rolcreaterole or rolbypassrls or rolreplication) as restricted_role,
           not has_database_privilege(current_user, current_database(), 'CREATE') as no_database_create,
           not exists(select 1 from pg_auth_members where member=(select oid from pg_roles where rolname=current_user)) as no_role_memberships,
           has_schema_privilege(current_user, 'mastra_private', 'USAGE') as schema_usage,
           not has_schema_privilege(current_user, 'mastra_private', 'CREATE') as no_schema_create,
           not has_schema_privilege(current_user, 'public', 'CREATE') as no_public_create,
           coalesce((select ssl from pg_stat_ssl where pid=pg_backend_pid()), false) as tls
    from pg_roles where rolname=current_user
  `,
    [database],
  );
  if (!boundary || Object.values(boundary).some((value) => value !== true)) {
    throw new Error("Private Mastra storage runtime boundary rejected");
  }
}

// The dedicated database is ours alone, so PUBLIC must not resolve `public` or
// create temporary tables. Shared Supabase cannot revoke those two PUBLIC
// defaults for one role; verifySharedBoundary checks the effective ACLs there.
async function verifyDedicatedBoundary(pool: Pool) {
  const {
    rows: [boundary],
  } = await pool.query(`
    select not has_database_privilege(current_user, current_database(), 'TEMP') as no_database_temp,
           not has_schema_privilege(current_user, 'public', 'USAGE') as no_public_usage,
           not exists(select 1 from pg_namespace
             where nspname not in ('information_schema','mastra_private')
               and left(nspname,3) <> 'pg_'
               and has_schema_privilege(current_user, oid, 'USAGE')) as no_other_schema_usage
  `);
  if (!boundary || Object.values(boundary).some((value) => value !== true)) {
    throw new Error("Private Mastra storage dedicated boundary rejected");
  }
}

const WORKFLOW_TABLE_SET: ReadonlySet<string> = new Set(WORKFLOW_TABLES);

async function verifyWorkflowTables(pool: Pool, target: StorageTarget) {
  const { rows } = await pool.query(`select c.relname as name,
    has_table_privilege(current_user,c.oid,'SELECT') and
    has_table_privilege(current_user,c.oid,'INSERT') and
    has_table_privilege(current_user,c.oid,'UPDATE') and
    has_table_privilege(current_user,c.oid,'DELETE') as writable,
    pg_has_role(current_user,c.relowner,'MEMBER') as owns_table,
    pg_get_userbyid(c.relowner)='mde_mastra_owner' as correct_owner,
    c.relrowsecurity and c.relforcerowsecurity as forced_rls,
    not (has_table_privilege(current_user,c.oid,'TRUNCATE,REFERENCES,TRIGGER')
      or case when current_setting('server_version_num')::int >= 170000
        then has_table_privilege(current_user,c.oid,'MAINTAIN') else false end) as no_extra_privileges,
    not (has_table_privilege(current_user,c.oid,'SELECT WITH GRANT OPTION,INSERT WITH GRANT OPTION,UPDATE WITH GRANT OPTION,DELETE WITH GRANT OPTION')
      or case when current_setting('server_version_num')::int >= 170000
        then has_table_privilege(current_user,c.oid,'MAINTAIN WITH GRANT OPTION') else false end) as no_grant_option
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='mastra_private' and c.relkind in ('r','p') order by c.relname`);
  if (
    rows.length !== WORKFLOW_TABLE_SET.size ||
    rows.some(
      (row) =>
        !WORKFLOW_TABLE_SET.has(row.name) ||
        !row.writable ||
        row.owns_table ||
        !row.correct_owner ||
        (target === "supabase" &&
          (!row.forced_rls ||
            !row.no_extra_privileges ||
            !row.no_grant_option)),
    )
  ) {
    throw new Error("Private Mastra storage schema or privileges rejected");
  }
}

const SHARED_POLICY_INVENTORY_SQL = `
  select count(*)=4 and count(distinct tablename)=4 and bool_and(
    policyname='mastra_private_server' and cmd='ALL' and permissive='PERMISSIVE'
    and roles @> array['mde_mastra_owner','mde_mastra_runtime']::name[]
    and roles <@ array['mde_mastra_owner','mde_mastra_runtime']::name[]
    and qual='true' and with_check='true'
  ) as correct from pg_policies where schemaname='mastra_private'
`;

function assertSharedWorkflowPolicies(
  policies: { correct?: boolean } | undefined,
) {
  if (!policies?.correct)
    throw new Error("Private Mastra workflow policies rejected");
}

async function verifySharedWorkflowPolicies(pool: Pool) {
  const {
    rows: [policies],
  } = await pool.query(SHARED_POLICY_INVENTORY_SQL);
  assertSharedWorkflowPolicies(policies);
}

async function verifySharedApiRoleAccess(pool: Pool) {
  const {
    rows: [acl],
  } = await pool.query(`
    select not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
      cross join pg_roles r
      where n.nspname='mastra_private' and c.relkind in ('r','p')
        and r.rolname in ('anon','authenticated','service_role')
        and (has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
          or case when current_setting('server_version_num')::int >= 170000
            then has_table_privilege(r.oid,c.oid,'MAINTAIN') else false end)) as correct
  `);
  if (!acl?.correct)
    throw new Error("Private Mastra workflow API role privileges rejected");
}

export async function verifyPrivateWorkflowRuntime(
  pool: Pool,
  target: StorageTarget = "dedicated",
) {
  await verifyRuntimeRole(
    pool,
    target === "supabase" ? "postgres" : "mde_mastra",
  );
  if (target === "supabase") {
    await verifySharedBoundary(pool);
    await verifySharedWorkflowPolicies(pool);
    await verifySharedApiRoleAccess(pool);
  } else {
    await verifyDedicatedBoundary(pool);
  }
  await verifyWorkflowTables(pool, target);
  // The pinned PostgreSQL adapter requires this additive upgrade column.
  // Runtime must never repair the schema using owner privileges.
  const {
    rows: [schema],
  } = await pool.query(`
    select exists (select 1 from information_schema.columns
      where table_schema='mastra_private' and table_name='mastra_workflow_runs'
        and column_name='step_graph' and data_type='jsonb') as compatible
  `);
  if (!schema?.compatible) throw new StorageUpgradeRequired();
}

// Called only by the explicit owner initializer after the pinned domain creates
// its actual tables. Never called during service startup.
export async function initializePrivateWorkflowStorage(
  pool: Pool,
  target: StorageTarget,
) {
  await verifyPrivateWorkflowOwner(pool, target);
  await composePrivateWorkflowStorage(pool, "owner", target).init();
  if (target !== "supabase") return;
  const client = await pool.connect();
  try {
    await client.query("begin");
    const { rows } = await client.query(`
      select c.relname as name, pg_get_userbyid(c.relowner)='mde_mastra_owner' as owned
      from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='mastra_private' and c.relkind in ('r','p') order by c.relname
  `);
    if (
      rows.length !== WORKFLOW_TABLE_SET.size ||
      rows.some((row) => !WORKFLOW_TABLE_SET.has(row.name) || !row.owned)
    ) {
      throw new Error("Unexpected Mastra workflow table inventory");
    }
    for (const table of WORKFLOW_TABLES) {
      // Identifiers come only from the fixed pinned adapter inventory.
      const name = `mastra_private."${table}"`;
      await client.query(`alter table ${name} enable row level security`);
      await client.query(`alter table ${name} force row level security`);
      await client.query(
        `drop policy if exists mastra_private_server on ${name}`,
      );
      // Both roles are trusted server infrastructure, not end users. RLS is
      // forced so API roles and accidental grants cannot read these tables;
      // per-actor authorization stays in the canonical business RPC.
      await client.query(`create policy mastra_private_server on ${name}
      for all to mde_mastra_owner, mde_mastra_runtime using (true) with check (true)`);
      await client.query(
        `revoke all on ${name} from public, anon, authenticated, service_role`,
      );
      await client.query(
        `grant select,insert,update,delete on ${name} to mde_mastra_runtime`,
      );
    }
    // An unexpected extra policy would make the runtime reject this schema
    // after a successful-looking initialization. Fail before committing instead.
    const {
      rows: [policies],
    } = await client.query(SHARED_POLICY_INVENTORY_SQL);
    assertSharedWorkflowPolicies(policies);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function verifyPrivateWorkflowOwner(
  pool: Pool,
  target: StorageTarget = "dedicated",
) {
  const {
    rows: [boundary],
  } = await pool.query(
    `
    select current_database()=$1 as correct_db,
           current_user='mde_mastra_owner' as correct_role,
           not (rolsuper or rolcreatedb or rolcreaterole or rolbypassrls or rolreplication) as restricted_role,
           exists(select 1 from pg_namespace where nspname='mastra_private' and nspowner=(select oid from pg_roles where rolname=current_user)) as owns_schema,
           coalesce((select ssl from pg_stat_ssl where pid=pg_backend_pid()), false) as tls
    from pg_roles where rolname=current_user
  `,
    [target === "supabase" ? "postgres" : "mde_mastra"],
  );
  if (!boundary || Object.values(boundary).some((value) => value !== true)) {
    throw new Error("Private Mastra storage initialization boundary rejected");
  }
  if (target === "supabase") {
    const {
      rows: [membership],
    } = await pool.query(`
      select not exists(select 1 from pg_auth_members
        where member=(select oid from pg_roles where rolname=current_user)) as restricted
    `);
    if (!membership?.restricted)
      throw new Error("Private Mastra owner membership rejected");
    await verifySharedBoundary(pool);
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
  const target = privateWorkflowTarget(env);
  const pool = privateWorkflowPool(env, "runtime");
  try {
    await verifyPrivateWorkflowRuntime(pool, target);
    return {
      storage: composePrivateWorkflowStorage(pool, "runtime", target),
      pool,
    };
  } catch (error) {
    await pool.end();
    if (error instanceof StorageUpgradeRequired) throw error;
    throw new Error("Private Mastra workflow storage is unavailable or unsafe");
  }
}
