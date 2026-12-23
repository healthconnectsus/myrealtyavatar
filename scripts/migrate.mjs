import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is not set. Connect a Neon database before building.");
  process.exit(1);
}

const folder = new URL("../migrations/", import.meta.url);
const client = new pg.Client({ connectionString });
await client.connect();
try {
  await client.query("begin");
  // Two builds can run at once. The lock lasts until this transaction ends.
  await client.query("select pg_advisory_xact_lock(724612)");
  await client.query(
    "create table if not exists schema_migration (name text primary key, applied_at timestamptz not null default now())",
  );
  const applied = new Set((await client.query("select name from schema_migration")).rows.map((row) => row.name));
  for (const name of (await readdir(folder)).filter((file) => file.endsWith(".sql")).sort()) {
    if (applied.has(name)) continue;
    await client.query(await readFile(new URL(name, folder), "utf8"));
    await client.query("insert into schema_migration (name) values ($1)", [name]);
    console.log(`Applied ${name}`);
  }
  // Every build closes new tables to other database roles. The site's own role owns them and is not affected.
  const open = await client.query("select format('%I.%I', schemaname, tablename) as name from pg_tables where schemaname = 'public' and tableowner = current_user and not rowsecurity");
  for (const { name } of open.rows) await client.query(`alter table ${name} enable row level security`);
  await client.query("commit");
} catch (error) {
  await client.query("rollback");
  throw error;
} finally {
  await client.end();
}
