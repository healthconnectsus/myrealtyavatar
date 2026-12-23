// Makes a super admin and prints a one-time link for choosing the email and password.
// node --env-file=.env.local scripts/invite-super.mjs https://www.myrealtyavatar.com
import { createHash, randomBytes } from "node:crypto";
import pg from "pg";

const site = process.argv[2] ?? "http://localhost:3000";
const key = randomBytes(24).toString("base64url");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL });
await client.connect();
await client.query("insert into account (role, invite_hash, invite_until) values ('super', $1, now() + interval '7 days')", [createHash("sha256").update(key).digest("hex")]);
await client.end();
console.log(`${site.replace(/\/$/, "")}/welcome/${key}`);
